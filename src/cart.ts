// Steam's shopping cart, read (and an item taken out) through Steam's own services, as its store pages do: what's in it,
// what it comes to, and what's in the wallet. Paying for it is checkout.ts's.
// Prices are as Steam charges them. (Names confirmed on device 2026-12.)
import { CDN } from "./library";
import { signal } from "./signal";
import { callService, codeOf, findExport, lookup, steamService } from "./webpack";

export interface CartItem {
  id: string; // its line in the cart
  buys: string; // the package or bundle it is (buysKey)
  pack: Buys | null; // the same, to buy it by
  name: string;
  by: string; // its publisher
  price: string;
  discount: number; // percent off
  art: string[];
  page: string; // its store page
  rating: { image: string; warns: string[] } | null; // its age rating, and what for
}

export interface Cart {
  items: CartItem[];
  total: string;
  wallet: string | null; // what's in it (null: there's none)
  left: { amount: string; short: boolean } | null; // what would be left of it; short: what it falls short by (null: not known)
}

const cartService = steamService("AccountCart.GetCart#1", (v) => typeof v?.GetCart === "function" && typeof v.RemoveItemFromCart === "function");
const accountService = steamService("UserAccount.GetClientWalletDetails#1", (v) => typeof v?.GetClientWalletDetails === "function");
export const storeService = lookup<any>(() =>
  findExport(
    "StoreBrowse.GetItems#1",
    (v) => typeof v?.GetItems === "function",
    (v) => codeOf(v?.GetItems).includes("StoreBrowse.GetItems#1"),
  ),
);

export const STORE = "https://store.steampowered.com";

let cart: Cart | null = null;
let state: "loading" | "ready" | "failed" = "loading";
let country = "";
let at = 0;
const changed = signal();

/** The cart as last read, and whether it could be; re-rendering as it's read. */
export function useCart() {
  changed.use();
  return { cart, state };
}
/** "1 item" (undefined: empty, or not read). */
export const cartSummary = () => (cart?.items.length ? `${cart.items.length} item${cart.items.length === 1 ? "" : "s"}` : undefined);

/** An amount (in hundredths) written as `like` is, an amount of the same currency as Steam writes it: "207,00₴", "£3.73". */
export function moneyLike(like: string, hundredths: number): string {
  const digits = /\d(?:[\d.,\s\u00a0\u202f']*\d)?/.exec(like)?.[0];
  if (!digits) return "";
  const decimal = /[.,](?=\d{2}$)/.exec(digits)?.[0] ?? "";
  const whole = decimal ? digits.slice(0, -3) : digits;
  const group = /[^\d]/.exec(whole)?.[0] ?? (decimal === "," ? "." : ",");
  const n = decimal ? Math.round(hundredths) : Math.round(hundredths / 100) * 100;
  const units = String(Math.floor(n / 100)).replace(/\B(?=(\d{3})+$)/g, group);
  return like.replace(digits, () => units + (decimal && decimal + String(n % 100).padStart(2, "0")));
}

export const PACKAGE = 1; // Steam's types of store item
export const BUNDLE = 2;

const ask = (service: any, method: string, body: Record<string, unknown>) => callService(service, method, body);

export const ratingOf = (r: any): CartItem["rating"] => (r?.image_url ? { image: `${STORE}/${r.image_url}`, warns: (r.descriptors ?? []).map(String) } : null);

export const ART = "https://shared.fastly.steamstatic.com/store_item_assets";
/** A store item's pictures, those of `names` it has. */
export const artOf = (s: any, ...names: string[]): string[] =>
  names.filter((n) => !!s?.assets?.[n]).map((n) => `${ART}/${String(s.assets.asset_url_format).replace("${FILENAME}", s.assets[n])}`);

async function readItems(lines: any[]): Promise<CartItem[]> {
  const idOf = (l: any): Buys | null => (l.packageid ? { packageid: l.packageid } : l.bundleid ? { bundleid: l.bundleid } : null);
  const ids = lines.map(idOf).filter((id) => !!id);
  // (without its details an item's still listed, with its price)
  const store: any[] = ids.length
    ? ((
        await ask(storeService(), "GetItems", {
          ids,
          context: { language: "english", country_code: country },
          data_request: { include_basic_info: true, include_assets: true },
        }).catch(() => null)
      )?.store_items ?? [])
    : [];
  // (its age rating is the game's, not the package's that's bought)
  const apps = [...new Set(store.map((s) => s.appid ?? s.included_appids?.[0]).filter((id) => !!id))];
  const rated: any[] = apps.length
    ? ((
        await ask(storeService(), "GetItems", {
          ids: apps.map((appid) => ({ appid })),
          context: { language: "english", country_code: country },
          data_request: { include_ratings: true },
        }).catch(() => null)
      )?.store_items ?? [])
    : [];
  return lines.map((l) => {
    const buys = idOf(l);
    const same = store.filter((x) => x.id === (l.packageid || l.bundleid));
    const s = (same.length > 1 && same.find((x) => x.item_type === (l.packageid ? PACKAGE : BUNDLE))) || same[0] || {};
    const app = s.appid ?? s.included_appids?.[0];
    return {
      id: String(l.line_item_id),
      buys: buys ? buysKey(buys) : "",
      pack: buys,
      name: String(s.name ?? "Item"),
      by: String(s.basic_info?.publishers?.[0]?.name ?? ""),
      price: String(l.price_when_added?.formatted_amount ?? ""),
      discount: Number(s.best_purchase_option?.combined_discount_pct ?? s.best_purchase_option?.discount_pct) || 0,
      art: l.packageid && app ? [`${CDN}/${app}/library_600x900.jpg`, `${CDN}/${app}/header.jpg`] : artOf(s, "hero_capsule", "header"),
      rating: ratingOf(rated.find((x) => x.appid === app)?.game_rating),
      page: s.store_url_path ? `${STORE}/${s.store_url_path}` : "",
    };
  });
}

/** The account's country, as its prices are for (Steam works it out itself if it isn't known). */
export async function accountCountry(): Promise<string> {
  if (!country) country = (await ask(accountService(), "GetClientWalletDetails", {}).catch(() => null))?.user_country_code ?? "";
  return country;
}

let reading = 0;
/** Reads the cart again; `within`: not if it was read less than this long ago. */
export async function refreshCart(within = 0) {
  if (Date.now() - at < within) return;
  at = Date.now();
  const mine = ++reading;
  try {
    const wallet = await ask(accountService(), "GetClientWalletDetails", { include_formatted_balance: true });
    country = wallet?.user_country_code ?? country;
    const r = await ask(cartService(), "GetCart", { user_country: country });
    if (!r) throw new Error("no answer");
    const items = await readItems(r.cart?.line_items ?? []);
    if (mine !== reading) return;
    const sum = r.cart?.subtotal;
    const has = !!wallet?.has_wallet && !!wallet.formatted_balance;
    const rest = Number(wallet?.balance ?? 0) - Number(sum?.amount_in_cents ?? 0);
    const same = has && (!sum || sum.currency_code === wallet.currency_code);
    cart = {
      items,
      total: String(sum?.formatted_amount ?? (has ? moneyLike(wallet.formatted_balance, 0) : "")),
      wallet: has ? wallet.formatted_balance : null,
      left: same ? { amount: moneyLike(wallet.formatted_balance, Math.abs(rest)), short: rest < 0 } : null,
    };
    state = "ready";
  } catch (e) {
    if (mine !== reading) return;
    console.warn("[DeckyXMB] cart not read", e);
    state = cart ? "ready" : "failed";
  }
  changed.notify();
}

/** What's bought to have a game: one of Steam's packages, or a bundle of them. */
export type Buys = { packageid: number } | { bundleid: number };
/** Which it is (packages and bundles are numbered apart: the same number can be one of each). */
export const buysKey = (b: Buys) => ("packageid" in b ? `package ${b.packageid}` : `bundle ${b.bundleid}`);
export const inCart = (b: Buys | null) => !!b && !!cart?.items.some((i) => i.buys === buysKey(b));

/** Puts a game in the cart, or several; false if they couldn't be. (Nothing's paid for by this.) */
export async function addToCart(b: Buys | Buys[]): Promise<boolean> {
  const items = [b].flat().filter((i) => !inCart(i));
  if (!items.length) return true;
  let added = false;
  try {
    added = !!(await ask(cartService(), "AddItemsToCart", { user_country: await accountCountry(), items }));
  } catch (e) {
    console.warn("[DeckyXMB] item not put in the cart", e);
  }
  await refreshCart();
  return added;
}

/** Takes an item out of the cart. */
export async function removeFromCart(id: string) {
  try {
    await ask(cartService(), "RemoveItemFromCart", { line_item_id: id, user_country: country });
  } catch (e) {
    console.warn("[DeckyXMB] item not taken out of the cart", e);
  }
  await refreshCart();
}
