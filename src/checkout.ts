// Buying what's in the cart without leaving the XMB. Steam has no service of its own to pay by: it's all done by its checkout
// page. So that page is opened where it isn't seen, a browser of Steam's own signed in as you are, and what it says is read
// from it and its own buttons pressed. Nothing to do with a card is ever read or typed in here: only what Steam has already
// (your wallet, a payment method it's saved for you) is paid with, and anything else is left to the page itself, seen. So is
// anything out of the ordinary: a gift, something posted, a subscription, a security code asked for, a page that isn't as it
// was when this was written. (Its names confirmed on device 2026-12; it's of Steam's older pages, with its own functions global.)
import { executeInTab } from "@decky/api";
import { sleep, timeout } from "./async";
import { Cart, CartItem, refreshCart } from "./cart";
import { signal } from "./signal";
import { addFunds, checkout, openFromStore } from "./store";

const CHECKOUT = "https://checkout.steampowered.com";
const PAGE = `${CHECKOUT}/checkout/?accountcart=1`;
export const WALLET = "steamaccount"; // Steam's name for paying with it

export interface Method {
  id: string; // Steam's name for it
  name: string;
}
interface Line {
  id: string;
  name: string;
  price: string;
  item?: CartItem; // the same in the cart
}
interface Review {
  lines: Line[];
  total: string;
  tax: string; // of that ("": none, or it isn't told apart)
  left: string; // what'll be left in the wallet ("": it isn't what's paid with)
  agree: string[]; // what's agreed to by buying it
  notes: string[]; // what else Steam has to say of it
  points: string; // Steam Points it earns
}
export type Order =
  | { step: "opening" }
  | { step: "method"; methods: Method[]; short: boolean } // short: the wallet doesn't cover it
  | { step: "pricing"; methods: Method[]; short: boolean; method: Method }
  | { step: "review"; method: Method; review: Review }
  | { step: "buying"; method: Method; review: Review; bank: string } // bank: your bank asks you to approve it, on this page ("": it doesn't)
  | { step: "done"; review: Review; total: string; pending: boolean } // pending: Steam's yet to complete it
  | { step: "failed"; text: string; unsure: boolean; review?: Review }; // unsure: it may have been paid for all the same

let order: Order | null = null;
let page: Page | null = null;
const changed = signal();
const set = (o: Order | null) => {
  order = o;
  changed.notify();
};
export function useOrder(): Order | null {
  changed.use();
  return order;
}

// What's run in Steam's page (each by itself, as text: nothing outside it can be used). `x` is what's kept there between them.

/** Makes sure it's the page opened here, and has it note what it says as it goes. */
async function prepare(mark: string): Promise<string> {
  const w = window as any;
  if (location.hash !== `#${mark}`) {
    document.title += "​"; // (another tab with the same name: told apart from now on)
    return "other";
  }
  if (location.origin !== "https://checkout.steampowered.com") return "away"; // (asked to sign in, say)
  document.title = mark;
  if (w.__xmb) return "ready";
  const until = async (test: () => unknown, ms: number) => {
    for (const end = Date.now() + ms; Date.now() < end; ) {
      if (test()) return true;
      await new Promise((r) => setTimeout(r, 100));
    }
    return !!test();
  };
  const $ = (id: string) => document.getElementById(id) as any;
  const used = ["SelectPaymentMethod", "SubmitPaymentInfoForm", "FinalizeTransaction", "OnGetFinalPriceSuccess", "OnPurchaseSuccess", "DisplayErrorMessage"];
  used.push("DisplayPendingReceiptPage", "HandlePollForTransactionStatusFailure", "HandleFinalizeTransactionFailure", "OpenUrlInNewBlankWindow");
  if (!(await until(() => document.readyState === "complete" && used.every((n) => typeof w[n] === "function") && $("payment_method")?.value, 10000))) return "unknown";
  const plain = (html: string) => {
    const t = document.createElement("template");
    t.innerHTML = String(html ?? "").replace(/<br\s*\/?>/gi, "\n");
    return (t.content.textContent ?? "").replace(/[^\S\n]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
  };
  const x = (w.__xmb = { until, $, plain, price: null as any, bought: null as any, error: "", pending: false, unsure: false, bank: "" });
  const before = (name: string, note: (...args: any[]) => void) => {
    const own = w[name];
    w[name] = function (...args: any[]) {
      note(...args);
      return own.apply(this, args);
    };
  };
  before("OnGetFinalPriceSuccess", (r) => (x.price = r));
  before("OnPurchaseSuccess", (r) => (x.bought = r));
  before("DisplayErrorMessage", (html) => (x.error = plain(html)));
  before("DisplayPendingReceiptPage", () => (x.pending = true));
  before("HandlePollForTransactionStatusFailure", () => (x.unsure = true));
  before("HandleFinalizeTransactionFailure", (_method, why) => why === 3 && (x.unsure = true)); // (Steam didn't answer, or not so it could be read)
  // (your bank's to approve it, and what for isn't known: if that's then said to be an error, it isn't known how it ended)
  if (typeof w.DisplayCreditCardAuthentication === "function") before("DisplayCreditCardAuthentication", (what) => !what && (x.unsure = true));
  w.OpenUrlInNewBlankWindow = (url: string) => void (x.bank = String(url)); // (shown to you by the XMB)
  return "ready";
}

/** The payment methods it has saved, or "steam" if it's an order for its own page. */
function readMethods(): { methods: { id: string; name: string }[]; short: boolean } | "steam" {
  const w = window as any;
  const x = w.__xmb;
  const gift = w.g_bIsGift || w.g_bIsGiftForm || w.g_bIsPurchaseRequest || w.g_nItemsForGifts > 0;
  if (gift || w.g_bRequiresShipping || w.g_bHardwareOnly || w.g_bPurchaseContainsSubscription || w.g_bIsUpdateBillingInfoForm || w.g_bMicroTxn || !w.g_bUseAccountCart) return "steam";
  // (what has to be ticked: nothing but what's known here)
  if (!x.$("accept_ssa") || [...document.querySelectorAll("#review_tab input[type=checkbox]")].some((c) => c.id !== "accept_ssa" && c.id !== "accept_right_withdrawal")) return "steam";
  const methods = [...document.querySelectorAll("#payment_method_droplist li.cachedPaymentMethodOption a")].map((a) => ({ id: a.id, name: x.plain(a.innerHTML) }));
  return { methods: methods.filter((m) => m.id && m.name), short: Number(w.g_nPurchaseTotal) > Number(w.g_nSteamAccountBalance) };
}

/** Goes on to its review with a saved method: what it comes to, as Steam works it out. */
async function readPrice(id: string): Promise<any> {
  const w = window as any;
  const x = w.__xmb;
  await x.until(() => !w.g_bInitTransactionCallRunning && !w.g_bGetFinalPriceRunning, 10000);
  w.SelectPaymentMethod(id);
  if (x.$("payment_method").value !== id) return "steam";
  x.price = null;
  x.error = "";
  w.SubmitPaymentInfoForm();
  await x.until(() => x.price || x.error, 25000);
  if (x.error) return { error: x.error };
  const p = x.price;
  if (!p) return { error: "" };
  await new Promise((r) => setTimeout(r, 50)); // (it's drawn from that)
  if (x.error) return { error: x.error };
  const transaction = x.$("transaction_id").value;
  if (w.g_nPaymentMethodStep !== 1 || p.requirecvv || p.externalurl || p.requiressignature || x.$("is_external_finalize_transaction").value === "1" || !transaction || transaction === "-1") return "steam";
  if (!p.formattedTotal) return "steam";
  const list = document.createElement("template");
  list.innerHTML = String(p.lineItemsHTML ?? "");
  const lines = [...list.content.querySelectorAll(".checkout_review_cart_item")].map((e) => ({
    name: x.plain(e.querySelector(".checkout_review_item_desc")?.innerHTML).split("\n")[0],
    price: x.plain((e.querySelector(".checkout_review_item_price .price") ?? e.querySelector(".checkout_review_item_price"))?.innerHTML).split("\n").pop(),
  }));
  const said = (e: string) => (x.$(e) && w.getComputedStyle(x.$(e)).display !== "none" ? x.plain(x.$(e).innerHTML) : "");
  const label = (box: string) => x.plain((x.$(box)?.closest("label") ?? document.querySelector(`label[for="${box}"]`))?.innerHTML);
  return {
    lines,
    total: x.plain(p.formattedTotal),
    cents: Number(p.total),
    tax: x.plain(p.formattedTax),
    wallet: Number(p.steamAccountBalance || w.g_nSteamAccountBalance) || 0,
    besides: x.plain(p.formattedProviderTotal), // (what the wallet doesn't pay of it)
    agree: ["accept_ssa", "accept_right_withdrawal"].filter((b) => x.$(b)).map(label),
    notes: [x.plain(p.purchaseNotice), said("checkout_review_cart_message"), said("checkout_review_cart_loyalty_points_wallet"), x.plain(p.taxNotice)].filter((n) => !!n),
    points: Number(p.totalloyaltypoints) > 0 ? x.plain(p.formattedTotalLoyaltyPoints || p.totalloyaltypoints) : "",
  };
}

/** Buys it, if it's still what was shown: `total`. Only on Confirm Purchase, and once. */
function buy(total: string): { started: boolean; error: string } {
  const w = window as any;
  const x = w.__xmb;
  if (!x.price || x.plain(x.price.formattedTotal) !== total || x.bought || w.g_bPurchaseComplete) return { started: false, error: "" };
  x.error = "";
  for (const box of ["accept_ssa", "accept_right_withdrawal"]) if (x.$(box)) x.$(box).checked = true;
  w.FinalizeTransaction();
  return { started: !!w.g_bFinalizeTransactionInProgress || !!x.bought, error: x.error };
}

/** How the buying of it's getting on: once there's something to say, or in a few seconds. */
async function progress(bank: string): Promise<any> {
  const x = (window as any).__xmb;
  await x.until(() => x.bought || x.pending || x.error || x.bank !== bank, 8000);
  const r = x.bought;
  if (r) return { done: true, total: x.plain(r.purchasereceipt?.formattedTotal), pending: r.purchaseresultdetail === 29 };
  return { done: x.pending, total: "", pending: x.pending, error: x.error, unsure: x.unsure, bank: x.bank };
}

/** Lets go of an order that isn't to be bought, as the page does with one before it starts another. */
function abandon() {
  const w = window as any;
  const id = w.__xmb?.$("transaction_id");
  if (!id?.value || id.value === "-1" || w.g_bFinalizeTransactionInProgress || w.g_timeoutPoll || w.g_bPurchaseComplete) return;
  const transid = id.value;
  id.value = -1;
  new w.Ajax.Request("https://checkout.steampowered.com/checkout/canceltransaction/", { method: "post", parameters: { transid } });
}

const CLOSE_AFTER_MS = 4000; // (time for what it's sending)
const SHOWN_MS = 100;

/** Steam's checkout page, unseen. */
class Page {
  private mark = `xmb-checkout-${Math.random().toString(36).slice(2)}`;
  private view: any;
  private title = "";
  private loaded = false;
  private broken = false;
  private last: Promise<unknown> = Promise.resolve();

  constructor() {
    const g = globalThis as any;
    const main = g.SteamUIStore.WindowStore.GamepadUIMainWindowInstance;
    this.view = g.SteamClient.BrowserView.Create({
      parentPopupBrowserID: main.BrowserWindow.SteamClient.Browser.GetBrowserID(),
      strName: this.mark,
      strUserAgentIdentifier: "Valve Steam Gamepad",
      bOnlyAllowTrustedPopups: true,
      bPreventCloseFromJavascript: true,
      bSuppressLoadErrorPage: true,
    });
    this.view.SetVisible(false);
    this.view.on("set-title", (title: string) => (this.title = title));
    this.view.on("finished-request", (url: string, title: string) => {
      if (!String(url).startsWith("http")) return;
      this.title = title || this.title;
      this.loaded = true;
    });
    this.view.on("load-error", () => (this.broken = true));
    this.view.LoadURL(`${PAGE}#${this.mark}`);
  }

  private async in(tab: string, f: (...args: any[]) => unknown, args: unknown[], ms: number): Promise<any> {
    const code = `Promise.resolve((${f})(...${JSON.stringify(args)})).then((r) => JSON.stringify(r ?? null))`;
    const r = await timeout(executeInTab(tab, true, code), ms, "checkout page");
    if (!r?.success || typeof r.result !== "string") throw new Error("checkout page didn't answer");
    return JSON.parse(r.result);
  }
  /** Runs one of the above in it. */
  run<A extends any[], R>(f: (...args: A) => R, args: A, ms = 15000): Promise<Awaited<R>> {
    const p = this.in(this.mark, f as any, args, ms);
    this.last = p.catch(() => {});
    return p;
  }

  /** Waits for it to be there and as expected. */
  async ready() {
    for (const end = Date.now() + 20000; !this.loaded; await sleep(SHOWN_MS)) if (this.broken || Date.now() > end) throw new Error("checkout page not loaded");
    // (it's found by its title: once it's been found, by one of its own)
    let r = "";
    for (let tries = 0; tries < 8; tries++) {
      r = await this.in(this.title, prepare, [this.mark], 15000).catch(() => "");
      if (r === "ready") break;
      if (r === "away" || r === "unknown") throw new Error(`checkout page: ${r}`);
      await sleep(400);
    }
    if (r !== "ready") throw new Error("checkout page not found");
    for (let tries = 0; ; tries++) {
      await sleep(SHOWN_MS);
      const there = await this.in(this.mark, () => true, [], 5000).catch(() => false);
      if (there) return;
      if (tries > 15) throw new Error("checkout page not found by its name");
    }
  }

  /** Closes it, letting go of the order first if it wasn't bought. */
  async close(bought: boolean) {
    await this.last;
    if (!bought) await this.run(abandon, [], 5000).catch(() => {});
    await sleep(CLOSE_AFTER_MS);
    try {
      (globalThis as any).SteamClient.BrowserView.Destroy(this.view);
    } catch (e) {
      console.warn("[DeckyXMB] checkout page not closed", e);
    }
  }
}

function closePage(bought = false) {
  const p = page;
  page = null;
  void p?.close(bought);
}

/** Whether it can't be let go of: it's being bought. */
export const isBuying = () => order?.step === "buying";

/** Lets go of the order (unless it's being bought: that's seen through), or of how it ended. */
export function dropOrder() {
  if (isBuying()) return;
  closePage(order?.step === "done");
  if (order) set(null);
}

/** Goes on with it on Steam's own checkout page, seen. */
export function buyOnSteam() {
  dropOrder();
  checkout();
}

/** Starts buying what's in the cart: with how to pay for it. */
export async function startOrder() {
  if (isBuying()) return;
  dropOrder();
  set({ step: "opening" });
  let mine: Page | null = null;
  try {
    mine = page = new Page();
    await mine.ready();
    if (page !== mine) return;
    const r = await mine.run(readMethods, []);
    if (page !== mine) return;
    if (r === "steam" || !r.methods.length) return buyOnSteam();
    set({ step: "method", ...r });
  } catch (e) {
    if (mine !== page) return;
    console.warn("[DeckyXMB] checkout left to Steam's page", e);
    buyOnSteam();
  }
}

const MOST_SAID = 480; // letters there's room for: longer terms are read on Steam's page
const same = (a: string, b: string) => a.replace(/[\s™®]+/g, "").toLowerCase() === b.replace(/[\s™®]+/g, "").toLowerCase();

/** Pays with this one: on to what it comes to. */
export async function choosePayment(method: Method, cart: Cart, money: (hundredths: number) => string) {
  if (order?.step !== "method" || !page) return;
  const mine = page;
  set({ ...order, step: "pricing", method });
  try {
    const r = await mine.run(readPrice, [method.id], 45000);
    if (page !== mine) return;
    if (r === "steam") return buyOnSteam();
    if ("error" in r) {
      closePage();
      return set({ step: "failed", text: r.error || "Steam didn't answer. Nothing has been bought.", unsure: false });
    }
    if (!r.agree.length || r.agree.some((a: string) => !a) || [...r.agree, ...r.notes].join(" ").length > MOST_SAID) return buyOnSteam();
    const rest = [...cart.items];
    const inOrder = r.lines.length === cart.items.length; // (one called something else there is told by its place)
    const lines: Line[] = r.lines.map((l: { name: string; price: string }, i: number) => {
      const named = rest.findIndex((c) => same(c.name, l.name));
      const at = named < 0 && inOrder ? rest.indexOf(cart.items[i]) : named;
      const item = at < 0 ? undefined : rest.splice(at, 1)[0];
      return { id: `${i}`, name: l.name, price: l.price || item?.price || "", item };
    });
    if (!lines.length) return buyOnSteam();
    const byWallet = method.id === WALLET;
    if (byWallet && (/[1-9]/.test(r.besides) || !(r.wallet >= r.cents))) return buyOnSteam(); // (not all of it by the wallet)
    set({
      step: "review",
      method,
      review: { lines, total: r.total, tax: /[1-9]/.test(r.tax) ? r.tax : "", left: byWallet ? money(r.wallet - r.cents) : "", agree: r.agree, notes: r.notes, points: r.points },
    });
  } catch (e) {
    if (page !== mine) return;
    console.warn("[DeckyXMB] checkout left to Steam's page", e);
    buyOnSteam();
  }
}

const BUYING_MOST_MS = 7 * 60000;
const BANK_MOST_MS = 25 * 60000;
/** Confirm Purchase. */
export async function confirmOrder() {
  if (order?.step !== "review" || !page) return;
  const { method, review } = order;
  const mine = page;
  set({ step: "buying", method, review, bank: "" });
  const failed = (text: string, unsure: boolean) => {
    set({ step: "failed", text: text || (unsure ? "Steam didn't say whether your purchase was completed." : "Your purchase has not been completed."), unsure, review });
    closePage(unsure);
    void refreshCart();
  };
  let r: Awaited<ReturnType<typeof buy>>;
  try {
    r = await mine.run(buy, [review.total]);
  } catch {
    return failed("", true); // (it may have been pressed)
  }
  if (!r.started) return failed(r.error, false);
  let bank = "";
  const since = Date.now();
  for (let missed = 0; ; ) {
    if (Date.now() - since > (bank ? BANK_MOST_MS : BUYING_MOST_MS)) return failed("", true); // (its page gives up before this: it's stopped)
    let p: any;
    try {
      p = await mine.run(progress, [bank]);
      missed = 0;
    } catch {
      if (++missed > 5) return failed("", true);
      await sleep(1000);
      continue;
    }
    if (p.done) {
      set({ step: "done", review, total: p.total || review.total, pending: p.pending });
      closePage(true);
      return void refreshCart();
    }
    if (p.error) return failed(p.error, p.unsure);
    if (p.bank && p.bank !== bank) {
      bank = p.bank;
      if (!bank.startsWith(`${CHECKOUT}/`)) return failed("", true);
      set({ step: "buying", method, review, bank });
      openFromStore(bank);
    }
  }
}

/** Your bank's page again. */
export const openBank = () => void (order?.step === "buying" && order.bank && openFromStore(order.bank));
/** Steam's list of what you've bought. */
export const openHistory = () => openFromStore("https://store.steampowered.com/account/history/");
/** Add Funds, from the order: it's priced again after. */
export function fundsForOrder() {
  dropOrder();
  addFunds();
}
