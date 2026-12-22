// Steam's store as the XMB's Store page shows it: its games by category, and the few featured on its front, read through
// Steam's own services as its store pages do. Buying is cart.ts's and checkout.ts's.
// (Names, sorts and filters confirmed on device 2026-12.)
import { useMemo } from "react";
import { sleep, timeout } from "./async";
import { accountCountry, ART, artOf, BUNDLE, Buys, buysKey, PACKAGE, ratingOf, refreshCart, STORE, storeService } from "./cart";
import { HOME_ROUTE, IN_GAME_ROUTE } from "./ingame";
import { signal } from "./signal";
import { Facts, factsOf } from "./storeFacts";
import { mainHistory, openStore, openWeb } from "./system";
import { callService, steamService } from "./webpack";

declare const appStore: any;
declare const appDetailsStore: any;

export interface StoreItem {
  id: string;
  name: string;
  by: string; // its publisher
  about: string; // what it is, in a few lines
  reviews: string; // what its players say of it, as Steam sums it up
  price: string; // ("" if it has none yet)
  cents: number; // the same, in hundredths
  discount: number; // percent off,
  full: string; // what it was before that,
  ends: number; // and when it's over, as a time (0: not known)
  deck: number; // how it plays on the Deck (storeFacts.ts's DECK)
  date: string; // when it's released (or was)
  out: number; // the same, as a time (0: not known)
  liked: number; // percent of its reviews that like it (0: none yet)
  rated: number; // how many there are
  buys: Buys | null; // what's bought to have it (null: it can't be, or needn't)
  square: string[]; // its art: for a row,
  wide: string[]; // as a wide picture,
  tall: string[]; // as a cover,
  hero: string[]; // as a banner, with no name on it,
  header: string[]; // and as the wide one its page on Steam has
  page: string; // its store page
  rating: { image: string; warns: string[] } | null;
  parent?: string; // the game it's an add-on for
  demo?: string; // the demo there is of it (itself, if it's one)
  edition?: Edition; // it's sold as this: an edition of the game `id`, or a bundle it's in
  was?: Was; // how its page was left, for coming back to it
}

export interface Was {
  at: unknown; // what was selected on it (GameScreen's)
  like: { sel: number; first: number };
  top: number; // how far its text was scrolled
  choosing?: Choosing; // its editions, if they were up
}
/** Where the selection is among a game's editions, or in what's inside the one selected. */
export interface Choosing {
  sel: number;
  first: number; // (the first shown)
  on: "editions" | "inside";
  inside: number;
  insideFirst: number;
}

export interface Edition {
  of: string; // the game's name
  named: boolean; // Steam calls it an edition
  inside: { id: string; name: string; game: boolean }[]; // what's in it (game: not an add-on)
  rest: boolean; // what you have of it isn't paid for again
}

/** A page listing a game's add-ons. */
export interface AddOns {
  addOnsOf: StoreItem;
  sel: number;
  first: number; // the first row shown
  sort: number;
  ticked: string[];
}
/** A page listing what a search found. */
export interface Found {
  search: Search;
  sel: number;
  first: number;
}
export interface Search {
  text: string;
  kind: number; // of SEARCH_KINDS
}
/** The page listing all you've got, to be downloaded. */
export interface DownloadList {
  downloadList: true;
  sel: number;
  first: number;
}
export type Shown = StoreItem | AddOns | Found | DownloadList;

type Listed = "new" | "top" | "offers" | "wishlist" | "verified" | "coming" | "free" | "addons" | "local" | "indie";
export type CategoryId = Listed | `genre-${number}`; // (a genre, by Steam's tag for it)
export const CATEGORIES: { id: CategoryId; label: string }[] = [
  { id: "new", label: "New Releases" },
  { id: "top", label: "Top Sellers" },
  { id: "offers", label: "Special Offers" },
  { id: "wishlist", label: "Your Wishlist" },
  { id: "verified", label: "Verified on Deck" },
  { id: "coming", label: "Coming Soon" },
  { id: "free", label: "Free to Play" },
  { id: "addons", label: "Add-Ons" },
  { id: "local", label: "Local Multiplayer" },
  { id: "indie", label: "Indie Games" },
];

// (Steam's tags, confirmed on device 2026-12)
export const GENRES: { tag: number; label: string }[] = [
  { tag: 19, label: "Action" },
  { tag: 21, label: "Adventure" },
  { tag: 122, label: "RPG" },
  { tag: 9, label: "Strategy" },
  { tag: 599, label: "Simulation" },
  { tag: 699, label: "Racing" },
  { tag: 701, label: "Sports" },
  { tag: 1667, label: "Horror" },
  { tag: 1774, label: "Shooter" },
  { tag: 1743, label: "Fighting" },
  { tag: 1625, label: "Platformer" },
  { tag: 1664, label: "Puzzle" },
  { tag: 1662, label: "Survival" },
  { tag: 1695, label: "Open World" },
  { tag: 1716, label: "Roguelike" },
  { tag: 29482, label: "Souls-like" },
  { tag: 1628, label: "Metroidvania" },
  { tag: 1687, label: "Stealth" },
  { tag: 1646, label: "Hack and Slash" },
  { tag: 1754, label: "MMORPG" },
  { tag: 3799, label: "Visual Novel" },
  { tag: 4085, label: "Anime" },
  { tag: 4328, label: "City Builder" },
  { tag: 1666, label: "Card Game" },
  { tag: 1752, label: "Rhythm" },
  { tag: 5350, label: "Family Friendly" },
  { tag: 597, label: "Casual" },
  { tag: 4004, label: "Retro" },
];
const tagOf = (id: CategoryId) => (id.startsWith("genre-") ? Number(id.slice(6)) : 0);
export const labelOf = (id: CategoryId) => GENRES.find((g) => g.tag === tagOf(id))?.label ?? CATEGORIES.find((c) => c.id === id)?.label ?? "";

/** What order a category's in. */
export type SortId = "usual" | "newest" | "soonest" | "price" | "discount" | "rated";
const SORT_LABELS: Record<SortId, string> = { usual: "Popularity", newest: "Newest", soonest: "Release Date", price: "Lowest Price", discount: "Biggest Discount", rated: "Top Rated" };
export const sortLabel = (id: CategoryId, sort: SortId) => (id === "wishlist" && sort === "usual" ? "Your Order" : SORT_LABELS[sort]);
/** Those there are for one, its own first. */
export const sortsOf = (id: CategoryId): SortId[] =>
  id === "coming" ? ["usual", "soonest"] : id === "free" ? ["usual", "newest", "rated"] : ["usual", "newest", "price", "discount", "rated"];

export interface Shelf {
  items: StoreItem[];
  total: number; // how many there are to scroll to
  state: "loading" | "ready" | "failed";
}

const query = steamService("StoreQuery.Query#1", (v) => typeof v?.Query === "function" && typeof v.SearchSuggestions === "function");
const wishlist = steamService("Wishlist.GetWishlistSortedFiltered#1", (v) => typeof v?.GetWishlistSortedFiltered === "function");

export const FREE = "Free"; // (as a price)
const TRAILERS = "https://video.fastly.steamstatic.com/store_trailers";
const PAGE = 40; // read at a time
const MOST = 200; // of a category (Steam has tens of thousands)
const NEW_DAYS = 60;
const FRESH_MS = 15 * 60000; // then it's read again
const RETURN_MS = 30 * 60000;
const SETTLED_MS = 10000;
const BACK_PRESS_MS = 600;
// Steam's sorts (told by what they give: confirmed on device 2026-12): by what's selling, when it came out, what its players say.
// It has none by price, or by what's off it: for those the ones selling most are read, and sorted here. (And for what's coming
// soonest: Steam's begins with thousands that never came.)
const STEAM_SORTS: Partial<Record<SortId, number>> = { usual: 12, newest: 40, rated: 21 };
const AT_ONCE = 100; // the most Steam gives of a list
const VERIFIED = { device: 1, categories: [3] }; // (the Deck; Verified)
const ADULT_ONLY = [3, 4]; // Steam's content descriptors
const LOCAL_MULTIPLAYER = 7368; // Steam's tags
const INDIE = 492;

const day = () => Math.floor(Date.now() / 86400000) * 86400;
/** What Steam's asked for, for each category (the wishlist's asked for its own way). */
const FILTERS: Record<Exclude<Listed, "wishlist">, () => Record<string, unknown>> = {
  new: () => ({ released_only: true, release_date_filter: { release_date_type: 1, start_date: day() - NEW_DAYS * 86400, end_date: day() + 86400 } }),
  top: () => ({ released_only: true }),
  offers: () => ({ released_only: true, price_filters: { min_discount_percent: 40 } }),
  verified: () => ({ released_only: true, compatibility_filter: VERIFIED }),
  coming: () => ({ coming_soon_only: true }),
  free: () => ({ released_only: true, price_filters: { only_free_items: true } }),
  addons: () => ({ released_only: true, type_filters: { include_dlc: true } }),
  local: () => ({ released_only: true, tagids_must_match: [{ tagids: [LOCAL_MULTIPLAYER] }] }),
  indie: () => ({ released_only: true, tagids_must_match: [{ tagids: [INDIE] }] }),
};
const WANTED = { include_assets: true, include_basic_info: true, include_release: true, include_ratings: true, include_reviews: true, include_platforms: true };

const filtersOf = (id: Exclude<CategoryId, "wishlist">): Record<string, any> =>
  tagOf(id) ? { released_only: true, tagids_must_match: [{ tagids: [tagOf(id)] }] } : FILTERS[id as Exclude<Listed, "wishlist">]();

const shelves = new Map<string, Shelf & { at: number; busy: boolean }>(); // (by shelfKey)
/** (The wishlist's read whole: its orders are all made from the one.) */
const shelfKey = (id: CategoryId, sort: SortId) => (sort === "usual" || id === "wishlist" ? id : `${id} ${sort}`);

/** How sure it is that it's liked: many reviews count for more than a few. */
const standing = (i: StoreItem) => (i.rated ? i.liked - 98 * Math.sqrt(((i.liked / 100) * (1 - i.liked / 100)) / i.rated) - 100 / i.rated : -1000);
/** When it's coming (after all of those that are, if it isn't known, or it should have by now). */
const due = (i: StoreItem) => (i.out >= day() ? i.out : 1e12);
const SORTED: Record<Exclude<SortId, "usual">, (a: StoreItem, b: StoreItem) => number> = {
  newest: (a, b) => b.out - a.out,
  soonest: (a, b) => due(a) - due(b),
  price: (a, b) => (a.price ? a.cents : Infinity) - (b.price ? b.cents : Infinity) || b.rated - a.rated,
  discount: (a, b) => b.discount - a.discount || b.rated - a.rated,
  rated: (a, b) => standing(b) - standing(a),
};
const changed = signal();

/** Puts something in one of the lists of what's been read, last, and drops those longest unused past `most`: a long look round would keep it all. */
function keep<K, V>(map: Map<K, V>, key: K, value: V, most: number, spare?: (key: K) => boolean) {
  map.delete(key);
  map.set(key, value);
  for (const k of map.keys()) {
    if (map.size <= most) return;
    if (k !== key && !spare?.(k)) map.delete(k);
  }
}
const KEPT = { shelves: 16, details: 60, games: 400, sold: 60, addOns: 8, found: 12 };

/** When it's out, as far as Steam says: the day, the month, the quarter, the year, or just that it's coming. */
function releaseDate(r: any): string {
  const how = String(r?.coming_soon_display ?? "date_full");
  if (!r?.steam_release_date || how === "text_tba" || how === "text_comingsoon") return r?.is_coming_soon ? "Coming Soon" : "";
  const d = new Date(r.steam_release_date * 1000);
  if (how === "date_year") return String(d.getFullYear());
  if (how === "date_quarter") return `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}`;
  return d.toLocaleDateString(undefined, how === "date_month" ? { month: "short", year: "numeric" } : { day: "numeric", month: "short", year: "numeric" });
}

/** Whether a game's in the library. */
export function owns(appid: number): boolean {
  try {
    return !!appStore?.GetAppOverviewByAppID?.(appid)?.visible_in_game_list;
  } catch {
    return false;
  }
}

// The add-ons you have (Steam's library lists games only): read from their game's details there.
const ownedAddOns = new Set<string>();
async function loadOwned(game: string) {
  if (!owns(Number(game))) return;
  try {
    const d: any = await timeout(Promise.resolve(appDetailsStore?.RequestAppDetails?.(Number(game))), 5000, "add-ons owned");
    for (const x of d?.vecDLC ?? []) if (x?.unAppID) ownedAddOns.add(String(x.unAppID));
  } catch (e) {
    console.warn("[DeckyXMB] add-ons owned not read", e);
  }
}
const hasApp = (id: string) => ownedAddOns.has(id) || owns(Number(id));
/** What of an item you have, by number: itself, or what's in it. */
export const haveOf = (item: StoreItem) => new Set((item.edition ? item.edition.inside.map((i) => i.id) : [item.id]).filter(hasApp));
/** Whether you have it (all of it). */
export const has = (item: StoreItem) => haveOf(item).size === (item.edition ? item.edition.inside.length || Infinity : 1);

/** A name without the game's it starts with: "Euro Truck Simulator 2 - Iberia" is "Iberia", among that game's. */
export function bareName(name: string, game: string): string {
  const plain = (s: string) => s.replace(/[™®]/g, "");
  const n = plain(name);
  const g = plain(game).trim();
  if (!n.toLowerCase().startsWith(g.toLowerCase())) return name;
  const rest = n.slice(g.length);
  return /^[\s:–—-]/.test(rest) ? rest.replace(/^[\s:–—-]+/, "") || name : name; // (not from the middle of a word)
}

/** What's told of a price that's been cut: what it was, and till when. `buy`: how it's sold. */
function offerOf(buy: any): Pick<StoreItem, "full" | "ends"> {
  if (!(Number(buy?.combined_discount_pct ?? buy?.discount_pct) > 0)) return { full: "", ends: 0 };
  const ends = (buy.active_discounts ?? []).map((d: any) => Number(d.discount_end_date) || 0).filter((t: number) => t > 0);
  return { full: buy.price_cannot_be_displayed_as_discount ? "" : String(buy.formatted_original_price ?? ""), ends: ends.length ? Math.min(...ends) : 0 };
}
/** When an offer ends: "Ends in 5 hours", "Ends 4 Jan 2027" ("": it has, or isn't known to). */
export function endsIn(at: number): string {
  const hours = (at * 1000 - Date.now()) / 3600000;
  if (!at || hours <= 0) return "";
  if (hours < 1) return "Ends in less than an hour";
  if (hours < 48) return `Ends in ${Math.floor(hours)} hour${hours < 2 ? "" : "s"}`;
  return `Ends ${new Date(at * 1000).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })}`;
}

const DEMO = 1; // Steam's type of app

function toItem(s: any): StoreItem {
  const art = (...names: string[]) => artOf(s, ...names);
  const buy = s.is_free ? null : s.best_purchase_option; // (what's sold for a free game isn't the game)
  const reviews = s.reviews?.summary_filtered;
  return {
    id: String(s.appid ?? s.id),
    name: String(s.name ?? ""),
    by: String((s.basic_info?.publishers ?? s.basic_info?.developers)?.[0]?.name ?? ""),
    price: String(buy?.formatted_final_price ?? (s.is_free ? FREE : "")),
    cents: Number(buy?.final_price_in_cents) || 0,
    discount: Number(buy?.discount_pct) || 0,
    ...offerOf(buy),
    deck: Number(s.platforms?.steam_deck_compat_category) || 0,
    date: releaseDate(s.release),
    out: Number(s.release?.steam_release_date) || 0,
    liked: reviews?.review_count ? Number(reviews.percent_positive) || 0 : 0,
    rated: Number(reviews?.review_count) || 0,
    buys: buy?.packageid ? { packageid: Number(buy.packageid) } : buy?.bundleid ? { bundleid: Number(buy.bundleid) } : null,
    about: String(s.basic_info?.short_description ?? "").replace(/\s+/g, " ").trim(),
    reviews: reviews?.review_count ? `${reviews.review_score_label} (${reviews.percent_positive}% of ${Number(reviews.review_count).toLocaleString()} reviews)` : "",
    square: art("library_capsule", "header"),
    wide: art("main_capsule", "header"),
    tall: art("library_capsule_2x", "library_capsule", "hero_capsule", "header"),
    hero: art("library_hero", "main_capsule", "header"),
    header: art("header", "main_capsule"),
    parent: s.related_items?.parent_appid && s.type !== DEMO ? String(s.related_items.parent_appid) : undefined,
    demo: s.type === DEMO ? String(s.appid) : s.related_items?.demos?.[0]?.appid ? String(s.related_items.demos[0].appid) : undefined,
    page: s.store_url_path ? `${STORE}/${s.store_url_path}` : "",
    rating: ratingOf(s.game_rating),
  };
}

const freeService = steamService("Checkout.AddFreeLicense#1", (v) => typeof v?.AddFreeLicense === "function");
const GIVEN_MS = 10000; // Steam has this long to put it in the library

/** Has Steam give you something that's free, as its own pages do; false if it wouldn't. (An add-on's game has to be yours: that's asked first.) */
export async function getFree(item: StoreItem): Promise<boolean> {
  try {
    const r = await callService(freeService(), "AddFreeLicense", { item_id: { appid: Number(item.id) } });
    if (item.parent) {
      if (r) ownedAddOns.add(item.id);
      else await loadOwned(item.parent); // (had already, maybe)
    } else for (const end = Date.now() + GIVEN_MS; r && !owns(Number(item.id)) && Date.now() < end; ) await sleep(300);
    changed.notify();
    return !!r || hasApp(item.id);
  } catch (e) {
    console.warn("[DeckyXMB] free item not added", e);
    return false;
  }
}

const KNOWN_MS = 4000;
/** Has a demo put in the library, to be downloaded. (Steam's own way to install one can do it itself: whether it's there is all that's waited for.) */
export async function getDemo(id: string) {
  const known = () => !!appStore?.GetAppOverviewByAppID?.(Number(id));
  if (known()) return;
  await callService(freeService(), "AddFreeLicense", { item_id: { appid: Number(id) } }).catch((e) => console.warn("[DeckyXMB] demo not added", e));
  for (const end = Date.now() + KNOWN_MS; !known() && Date.now() < end; ) await sleep(200);
}

async function read(id: CategoryId, start: number, sort: SortId): Promise<{ items: any[]; total: number }> {
  const asked = await context();
  if (id === "wishlist") {
    const steamid = (globalThis as any).App?.m_CurrentUser?.strSteamID;
    const r = await callService(wishlist(), "GetWishlistSortedFiltered", { steamid, context: asked, data_request: WANTED, start_index: 0, page_size: MOST, sort_order: 1 });
    if (!r) throw new Error("no answer");
    const items = (r.items ?? []).map((i: any) => i.store_item);
    return { items, total: items.length };
  }
  const filters: Record<string, any> = { type_filters: { include_games: true }, content_descriptors_excluded: ADULT_ONLY, ...filtersOf(id) };
  const ask = async (from: number, count: number, by: number) => {
    const r = await callService(query(), "Query", { query_name: "DeckyXMB", query: { start: from, count, sort: by, filters }, context: asked, data_request: WANTED });
    if (!r) throw new Error("no answer");
    return { items: (r.store_items ?? []) as any[], total: Math.min(MOST, Number(r.metadata?.total_matching_records) || 0) };
  };
  const steams = STEAM_SORTS[sort];
  if (steams !== undefined) return ask(start, PAGE, steams);
  if (sort === "price") filters.price_filters = { ...filters.price_filters, exclude_free_items: true };
  if (sort === "discount") filters.price_filters = { min_discount_percent: 1, ...filters.price_filters };
  const all = await Promise.all(Array.from({ length: MOST / AT_ONCE }, (_, i) => ask(i * AT_ONCE, AT_ONCE, STEAM_SORTS.usual!)));
  const items = all.flatMap((a) => a.items);
  return { items, total: items.length };
}

const onFront = (key: string) => (FROM as string[]).includes(key); // (always kept)
const asked = new Map<string, number>(); // how many of each Steam's been asked for (some may not be shown)

/** Reads a category's first games, unless they've been read lately; `more`: the next ones after those it has. */
export async function loadShelf(id: CategoryId, more = false, sort: SortId = "usual") {
  const key = shelfKey(id, sort);
  let shelf = shelves.get(key);
  if (shelf) keep(shelves, key, shelf, KEPT.shelves, onFront); // (the last looked at)
  if (shelf?.busy) return;
  const old = !shelf || shelf.state === "failed" || Date.now() - shelf.at > FRESH_MS;
  if (more ? !shelf || (asked.get(key) ?? 0) >= shelf.total : !old) return;
  if (!shelf) keep(shelves, key, (shelf = { items: [], total: 0, state: "loading", at: 0, busy: false }), KEPT.shelves, onFront);
  if (shelf.state === "failed") shelf.state = "loading";
  shelf.busy = true;
  changed.notify();
  try {
    const start = more ? (asked.get(key) ?? 0) : 0;
    const got = await read(id, start, sort);
    const whole = id === "wishlist" || STEAM_SORTS[sort] === undefined;
    const before = more ? shelf.items : [];
    const have = new Set(before.map((i) => i.id)); // (the order can shift between the two: not one twice)
    shelf.items = [...before, ...got.items.filter((s) => s?.name && s.visible !== false).map(toItem).filter((i) => !have.has(i.id) && have.add(i.id))];
    if (whole && id !== "wishlist") shelf.items.sort(SORTED[sort as "price"]);
    asked.set(key, whole || !got.items.length ? Infinity : start + PAGE);
    shelf.total = asked.get(key)! >= got.total ? shelf.items.length : got.total;
    shelf.state = "ready";
    if (!more) shelf.at = Date.now();
  } catch (e) {
    console.warn(`[DeckyXMB] store's ${id} not read`, e);
    if (!shelf.items.length) shelf.state = "failed";
  }
  shelf.busy = false;
  changed.notify();
}

/** One of a game's trailers or screenshots: its picture as each size it's shown at. */
export interface Media {
  thumb: string[];
  shot: string[];
  full: string[];
  trailer?: string; // where it's streamed from (trailer.ts), if it's one
}

/** What the game's page has besides: all that's said of it, its trailers and screenshots, and the games Steam recommends to who likes it. */
export interface Details {
  text: string;
  facts?: Facts; // (not read yet)
  media: Media[] | null; // (null: not read)
  more: StoreItem[];
  options: StoreItem[]; // the ways it's sold, if there's more than the one
  addOns: string[]; // what's made for it, by number
  loading: boolean;
  settled: boolean; // whether how it's sold and what's made for it are known (its page's buttons)
  failed?: true; // some of it couldn't be read: tried again the next time
}
const details = new Map<string, Details & { at: number }>();
const MORE = 12; // recommended
const SETTLE_MOST_MS = 2500; // then its page has the buttons it can

const TAGS = "b|i|u|s|strike|h[1-6]|p|list|olist|url|img|video|table|tr|td|th|quote|code|hr|spoiler|noparse|previewyoutube|dynamiclink|expand|section|c|color|carousel|\\*";
/** The words of a store page's description (it's BBCode, with pictures and videos). */
export function plainText(bbcode: string): string {
  return bbcode
    .replace(/\r/g, "")
    .replace(/\[(img|video|previewyoutube)\b[^\]]*\][^[]*\[\/\1\]/gi, "")
    .replace(/\[\*\]\s*(\[p\])?/gi, "\n•  ")
    .replace(/\[h[1-6]\b[^\]]*\]/gi, "\n\n")
    .replace(/\[\/(h[1-6]|p|list|olist|tr)\]|\[hr[^\]]*\]/gi, "\n")
    .replace(new RegExp(`\\[/?(${TAGS})(?:[ =][^\\]]*)?\\]`, "gi"), "")
    .replace(/\\([[\]])/g, "$1")
    .replace(/&(amp|lt|gt|quot|nbsp|#39);/g, (_, e) => ({ amp: "&", lt: "<", gt: ">", quot: '"', nbsp: " " })[e as string] ?? "'")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l !== "•")
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/\n\n(?=•)/g, "\n")
    .trim();
}

/** Its trailers, then its screenshots, as its page on Steam has them. */
function mediaOf(s: any): Media[] {
  const shots: any[] = [
    ...(s.screenshots?.all_ages_screenshots ?? []),
    // (those not for all ages are of violence, say: but not an adult-only game's, on your wishlist perhaps)
    ...((s.content_descriptorids ?? []).some((d: number) => ADULT_ONLY.includes(d)) ? [] : (s.screenshots?.mature_content_screenshots ?? [])),
  ];
  const pictures = shots
    .filter((x) => !!x?.filename)
    .sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0))
    .map((x): Media => {
      const whole = `${ART}/${x.filename}`;
      const at = (size: string) => [whole.replace(/\.(\w+)(?=\?|$)/, `.${size}.$1`), whole];
      return { thumb: at("116x65"), shot: at("600x338"), full: at("1920x1080") };
    });
  const trailers: any[] = s.trailers?.highlights?.length ? s.trailers.highlights : (s.trailers?.other_trailers ?? []);
  return [
    ...trailers.flatMap((t): Media[] => {
      const stream = t.adaptive_trailers?.find((a: any) => a.encoding === "dash_h264")?.cdn_path;
      if (!stream) return [];
      const still = (name: string | undefined) => (name && t.trailer_url_format ? [`${ART}/${String(t.trailer_url_format).replace("${FILENAME}", name)}`] : []);
      const thumb = [...still(t.screenshot_medium), ...still(t.screenshot_full), ...(pictures[0]?.thumb ?? [])];
      const full = [...still(t.screenshot_full), ...still(t.screenshot_medium), ...(pictures[0]?.full ?? [])];
      return [{ thumb, shot: full, full, trailer: `${TRAILERS}/${stream}` }];
    }),
    ...pictures,
  ];
}

// What's looked for: all of it that's here to be seen, or one kind. (Steam's filters by these; it has none for bundles.)
export const SEARCH_KINDS: { label: string; types: string[] }[] = [
  { label: "All", types: ["games", "dlc", "music", "software", "demos"] },
  { label: "Games", types: ["games"] },
  { label: "Add-Ons", types: ["dlc"] },
  { label: "Demos", types: ["demos"] },
  { label: "Soundtracks", types: ["music"] },
  { label: "Software", types: ["software"] },
];
const found = new Map<string, Pick<Shelf, "items" | "state"> & { at: number }>();
const searchKey = (s: Search) => `${s.kind}:${s.text.toLowerCase()}`;
/** Looks for something in Steam's store, unless it has lately. */
export async function loadFound(s: Search) {
  const key = searchKey(s);
  const had = found.get(key);
  if (had && had.state !== "failed" && (had.state === "loading" || Date.now() - had.at < FRESH_MS)) return;
  const shelf = { items: [] as StoreItem[], state: "loading" as Shelf["state"], at: Date.now() };
  keep(found, key, shelf, KEPT.found);
  changed.notify();
  try {
    const r = await callService(query(), "SearchSuggestions", {
      query_name: "DeckyXMB",
      context: await context(),
      search_term: s.text,
      max_results: MOST, // (all it gives, a page at a time isn't one of the ways it's asked)
      filters: { type_filters: Object.fromEntries(SEARCH_KINDS[s.kind].types.map((t) => [`include_${t}`, true])), content_descriptors_excluded: ADULT_ONLY },
      data_request: WANTED,
    });
    if (!r) throw new Error("no answer");
    const seen = new Set<string>();
    shelf.items = (r.store_items ?? []).filter((i: any) => i?.name && i.visible !== false).map(toItem).filter((i: StoreItem) => !seen.has(i.id) && seen.add(i.id));
    shelf.state = "ready";
  } catch (e) {
    console.warn("[DeckyXMB] store not searched", e);
    shelf.state = "failed";
  }
  changed.notify();
}
export function useFound(s: Search): Pick<Shelf, "items" | "state"> {
  changed.use();
  return found.get(searchKey(s)) ?? NONE;
}

const context = async () => ({ language: "english", country_code: await accountCountry() });
const INSIDE = { ...WANTED, include_included_items: true };

/** The ways a game's sold (Steam's `sold`, each with what's in it), the game by itself as `item` is. */
async function readOptions(item: StoreItem, sold: any[]): Promise<StoreItem[]> {
  const packs = sold.filter((o) => o.packageid || o.bundleid).map((o) => ({ o, buys: (o.packageid ? { packageid: Number(o.packageid) } : { bundleid: Number(o.bundleid) }) as Buys }));
  const itself = (b: Buys) => !!item.buys && buysKey(b) === buysKey(item.buys);
  if (!packs.some((p) => !itself(p.buys))) return [];
  const r = await callService(storeService(), "GetItems", { ids: packs.map((p) => p.buys), context: await context(), data_request: INSIDE });
  if (!r) throw new Error("no answer");
  return packs.flatMap(({ o, buys }) => {
    if (itself(buys)) return [item];
    const s = (r.store_items ?? []).find((x: any) => x.id === (o.packageid ?? o.bundleid) && x.item_type === (o.packageid ? PACKAGE : BUNDLE));
    return s ? [toEdition(s, buys, item, o)] : [];
  });
}

/** An edition of a game, or a bundle it's in: a page of its own, about the game but for what it's sold as. `o`: how it's sold. */
function toEdition(s: any, buys: Buys, game: StoreItem, o: any): StoreItem {
  const own = toItem(s);
  return {
    ...game,
    name: String(o?.purchase_option_name || own.name),
    price: String(o?.formatted_final_price ?? ""),
    cents: Number(o?.final_price_in_cents) || 0,
    discount: Number(o?.combined_discount_pct ?? o?.discount_pct) || 0,
    ...offerOf(o),
    buys,
    square: [...artOf(s, "hero_capsule", "header"), ...game.square],
    page: own.page || game.page,
    was: undefined,
    edition: {
      of: game.name,
      named: !!o?.is_edition,
      inside: (s.included_items?.included_apps ?? [{ appid: game.id, name: game.name }]).map((a: any) => ({ id: String(a.appid), name: String(a.name ?? ""), game: (a.type ?? 0) === 0 })),
      rest: "bundleid" in buys && !o?.must_purchase_as_set,
    },
  };
}

/** What's bought as `buys`, for its page: the game, if it's that by itself, or else the edition or the bundle it is (null: it couldn't be read). */
export function readSold(buys: Buys): Promise<StoreItem | null> {
  const key = buysKey(buys);
  const had = sold.get(key);
  if (had && Date.now() - had.at < FRESH_MS) return had.item;
  const item = askSold(buys);
  keep(sold, key, { item, at: Date.now() }, KEPT.sold);
  void item.then((i) => !i && sold.delete(key)); // (asked again the next time)
  return item;
}
const sold = new Map<string, { item: Promise<StoreItem | null>; at: number }>();
async function askSold(buys: Buys): Promise<StoreItem | null> {
  try {
    const r = await callService(storeService(), "GetItems", { ids: [buys], context: await context(), data_request: INSIDE });
    const s = r?.store_items?.[0];
    const apps: any[] = s?.included_items?.included_apps ?? [];
    const app = (apps.find((a) => (a.type ?? 0) === 0) ?? apps[0])?.appid ?? s?.appid ?? s?.included_appids?.[0];
    const game = app && (await readGame(String(app)));
    if (!s?.name || !game) return null;
    if (game.buys && buysKey(game.buys) === buysKey(buys)) return game;
    await loadOwned(game.parent ?? game.id);
    return toEdition(s, buys, game, { ...s.best_purchase_option, purchase_option_name: s.name });
  } catch (e) {
    console.warn("[DeckyXMB] item sold not read", e);
    return null;
  }
}

// A game's add-ons, all of them.
const addOns = new Map<string, Pick<Shelf, "items" | "state"> & { at: number }>();
const ASKED_AT_ONCE = 50;
const MOST_ADD_ONS = 600; // (a few games have thousands)
export async function loadAddOns(game: StoreItem) {
  const had = addOns.get(game.id);
  if (had && had.state !== "failed" && (had.state === "loading" || Date.now() - had.at < FRESH_MS)) return;
  const shelf = { items: had?.items ?? [], state: "loading" as Shelf["state"], at: Date.now() };
  keep(addOns, game.id, shelf, KEPT.addOns);
  changed.notify();
  try {
    await loadDetails(game); // (which they are)
    const ids = (details.get(game.id)?.addOns ?? []).slice(0, MOST_ADD_ONS);
    const asked = await context();
    const groups = Array.from({ length: Math.ceil(ids.length / ASKED_AT_ONCE) }, (_, i) => ids.slice(i * ASKED_AT_ONCE, (i + 1) * ASKED_AT_ONCE));
    const [read] = await Promise.all([
      Promise.all(groups.map((g) => callService(storeService(), "GetItems", { ids: g.map((id) => ({ appid: Number(id) })), context: asked, data_request: WANTED }))),
      loadOwned(game.id),
    ]);
    if (read.some((r) => !r)) throw new Error("no answer");
    const seen = new Set<string>();
    shelf.items = read
      .flatMap((r) => r.store_items ?? [])
      .filter((s) => s?.name && s.visible !== false)
      .map(toItem)
      .filter((i) => !seen.has(i.id) && seen.add(i.id));
    shelf.state = "ready";
  } catch (e) {
    console.warn("[DeckyXMB] add-ons not read", e);
    shelf.state = "failed";
  }
  changed.notify();
}
export function useAddOns(id: string): Pick<Shelf, "items" | "state"> {
  changed.use();
  return addOns.get(id) ?? NONE;
}

/** Reads what a game's page has besides, unless it has been lately (again if some of it couldn't be: prices change, too). */
export async function loadDetails(item: StoreItem) {
  const { id } = item;
  const had = details.get(id);
  if (had && !had.failed && Date.now() - had.at < FRESH_MS) {
    keep(details, id, had, KEPT.details);
    await loadOwned(item.parent ?? id); // (some may have been bought since)
    return changed.notify();
  }
  // (read again: what there was stays meanwhile)
  const d: Details & { at: number } = had ? { ...had, at: Date.now(), failed: undefined, loading: !had.media } : { at: Date.now(), text: "", media: null, more: [], options: [], addOns: [], loading: true, settled: false };
  keep(details, id, d, KEPT.details);
  const appid = Number(id);
  const asked = await context();
  // (an edition's page has the game's: the ways it's sold are told from the game by itself)
  const base = item.edition ? ((await readGame(id)) ?? item) : { ...item, was: undefined };
  const failed = (what: string) => (e: unknown) => {
    console.warn(`[DeckyXMB] store's ${what} not read`, e);
    d.failed = true;
    return null;
  };
  const settle = () => {
    clearTimeout(late);
    d.settled = true;
    changed.notify();
  };
  const late = setTimeout(settle, SETTLE_MOST_MS);
  const sold = Promise.all([
    callService(storeService(), "GetItems", { ids: [{ appid }], context: asked, data_request: { include_full_description: true, include_screenshots: true, include_trailers: true, include_all_purchase_options: true, include_platforms: true, include_supported_languages: true } })
      .catch(failed("description"))
      .then(async (r) => {
        d.text = plainText(String(r?.store_items?.[0]?.full_description_bbcode ?? "")) || d.text || item.about;
        if (r?.store_items?.[0]) {
          d.media = mediaOf(r.store_items[0]);
          d.facts = factsOf(r.store_items[0]);
        } else d.failed = true;
        d.loading = false;
        changed.notify();
        if (r) d.options = await readOptions(base, r.store_items?.[0]?.purchase_options ?? []).catch((e) => (failed("editions")(e), d.options));
      }),
    loadOwned(item.parent ?? id),
    // (an add-on has none of its own)
    !item.parent &&
      callService(storeService(), "GetDLCForAppsSolr", { context: asked, appids: [appid], flavor: "", count: 2000 })
        .catch(failed("add-ons"))
        .then((r) => {
          if (r) d.addOns = (r.dlc_lists?.find((l: any) => l.parent_appid === appid)?.dlc_appids ?? []).map(String);
        }),
  ]).then(settle);
  await Promise.all([
    sold,
    callService(query(), "MoreLikeThis", {
      query_name: "DeckyXMB",
      item_id: { appid },
      count: MORE,
      context: asked,
      data_request: WANTED,
      filters: { type_filters: { include_games: true }, content_descriptors_excluded: ADULT_ONLY },
    })
      .catch(failed("recommendations"))
      .then((r) => {
        if (r) d.more = (r.store_items ?? []).filter((s: any) => s?.name && s.visible !== false && s.appid !== appid).map(toItem);
        changed.notify();
      }),
  ]);
}
const NO_DETAILS: Details = { text: "", media: null, more: [], options: [], addOns: [], loading: true, settled: false };
/** What's been read of it so far; re-renders as more is. */
export function useDetails(item: StoreItem): Details {
  changed.use();
  return details.get(item.id) ?? NO_DETAILS;
}

const games = new Map<string, { item: StoreItem; at: number }>(); // (those read by themselves)
/** A game by its number, as the Store has it (null: it couldn't be read, or isn't sold). */
export async function readGame(id: string): Promise<StoreItem | null> {
  const had = games.get(id);
  if (had && Date.now() - had.at < FRESH_MS) return had.item;
  try {
    const r = await callService(storeService(), "GetItems", { ids: [{ appid: Number(id) }], context: await context(), data_request: WANTED });
    const s = r?.store_items?.[0];
    if (!s?.name || s.visible === false) return null;
    const item = toItem(s);
    keep(games, id, { item, at: Date.now() }, KEPT.games);
    return item;
  } catch (e) {
    console.warn("[DeckyXMB] game not read", e);
    return null;
  }
}

const notSold = new Set<string>(); // (asked for once, with several: Steam's store has nothing of them now)
/** Reads several together, those that haven't been (they're had from `useGamesRead`). */
export async function readGames(ids: string[]) {
  const wanted = ids.filter((id) => !games.has(id) && !notSold.has(id)).slice(0, ASKED_AT_ONCE);
  if (!wanted.length) return;
  try {
    const r = await callService(storeService(), "GetItems", { ids: wanted.map((id) => ({ appid: Number(id) })), context: await context(), data_request: WANTED });
    if (!r) return;
    for (const s of r.store_items ?? []) if (s?.name && s.visible !== false) keep(games, String(s.appid), { item: toItem(s), at: Date.now() }, KEPT.games);
    for (const id of wanted) if (!games.has(id)) notSold.add(id);
    changed.notify();
  } catch (e) {
    console.warn("[DeckyXMB] games not read", e);
  }
}
export function useGamesRead(): (id: string) => StoreItem | undefined {
  changed.use();
  return (id) => games.get(id)?.item;
}

export const wishlisted = (id: string) => !!shelves.get("wishlist")?.items.some((i) => i.id === id);
/** Puts a game on your wishlist, or takes it off; false if it couldn't be. */
export async function setWishlisted(item: StoreItem, on: boolean): Promise<boolean> {
  let done = false;
  try {
    done = !!(await callService(wishlist(), on ? "AddToWishlist" : "RemoveFromWishlist", { appid: Number(item.id) }));
  } catch (e) {
    console.warn("[DeckyXMB] wishlist not changed", e);
  }
  const shelf = shelves.get("wishlist");
  if (done && shelf) {
    shelf.items = on ? [{ ...item, was: undefined }, ...shelf.items.filter((i) => i.id !== item.id)] : shelf.items.filter((i) => i.id !== item.id);
    shelf.total = shelf.items.length;
    if (shelf.state === "failed") shelf.state = "ready";
    changed.notify();
  }
  return done;
}

const NONE: Shelf = { items: [], total: 0, state: "loading" };
/** A category as last read; re-renders as they're read. */
function useShelves(): (id: CategoryId, sort?: SortId) => Shelf {
  changed.use();
  return (id, sort = "usual") => {
    return shelves.get(shelfKey(id, sort)) ?? NONE;
  };
}

/** A category's games as they're to be shown: in this order, and without those you have, if they're `hidden` (`all`: how many there are with them). */
export function useGames(id: CategoryId, sort: SortId, hidden: boolean): Shelf & { all: number } {
  const { items, total, state } = useShelves()(id, sort);
  return useMemo(() => {
    const ordered = id === "wishlist" && sort !== "usual" ? [...items].sort(SORTED[sort]) : items;
    const left = hidden ? ordered.filter((i) => !has(i)) : ordered;
    return { items: left, total: total - (items.length - left.length), state, all: items.length };
  }, [items, total, state, id, sort, hidden]);
}

interface Featured {
  first?: StoreItem;
  second?: StoreItem;
  tall?: StoreItem;
  offer?: StoreItem; // whose art is behind the way to Special Offers
  upTo: number; // the most off, of those
}
const FROM: CategoryId[] = ["new", "top", "offers", "wishlist"]; // the front page's
export const loadFeatured = () => Promise.all(FROM.map((id) => loadShelf(id)));

const MOST_FEATURED = 10; // pages of them
/**
 * What the front page shows, none of it owned, a page at a time (L1 R1): on the first the newest big release, the most off of
 * your wishlist (or, with none of it on offer, of the special offers), and the top seller; on the next those after them, and
 * so on while there are three. Nothing till all it's chosen from has been read.
 */
export function useFeatured(): Featured[] | null {
  const shelf = useShelves();
  return useMemo(() => featured(shelf), FROM.flatMap((id) => [shelf(id).items, shelf(id).state]));
}
function featured(shelf: (id: CategoryId) => Shelf): Featured[] | null {
  if (FROM.some((id) => shelf(id).state === "loading")) return null;
  const used = new Set<string>();
  const from = (items: StoreItem[]) => items.filter((x) => x.wide.length > 0 && x.price && !has(x));
  const paid = (items: StoreItem[]) => from(items).filter((i) => i.price !== FREE);
  const pick = (...lists: StoreItem[][]) => {
    for (const items of lists) {
      const i = items.find((x) => !used.has(x.id));
      if (!i) continue;
      used.add(i.id);
      return i;
    }
    return undefined;
  };
  const byDiscount = (items: StoreItem[]) => items.filter((i) => i.discount > 0).sort((a, b) => b.discount - a.discount);
  const news = paid(shelf("new").items);
  const anyNew = from(shelf("new").items);
  const wished = byDiscount(from(shelf("wishlist").items));
  const top = paid(shelf("top").items);
  const allOffers = shelf("offers").items;
  const offers = from(allOffers);
  const upTo = Math.max(0, ...allOffers.map((i) => i.discount));
  const pages: Featured[] = [];
  while (pages.length < MOST_FEATURED) {
    const tall = pick(news, anyNew);
    const first = pick(wished, offers);
    const second = pick(top, offers);
    if (pages.length && !(tall && first && second)) break;
    pages.push({ tall, first, second, offer: offers.find((i) => !used.has(i.id)) ?? allOffers[0], upTo });
  }
  return pages;
}

// Where the Store was left: kept while it's open behind the cart, and for coming back from a page of Steam's.
export interface StorePlace {
  at: string; // what's selected on its front page
  menu: number; // and in its categories
  page: number; // which of the pages of games is beside them
  genres: boolean; // the genres open (behind the one chosen, if that is),
  genre: number; // and the one selected in them
  list: CategoryId | null; // the category open
  sort: SortId; // what order it's in
  sel: number; // and the game selected in it
  first: number; // the first row of it shown
  menuFirst: number; // and of the categories
  games: Shown[]; // the game pages open, the last in front (each opened from the one before)
  search: (Search & { leaving?: true }) | null; // the search over the page, if it's up (leaving: it's been searched)
  cart: { alone: boolean; games: Shown[] } | null; // the shopping cart, if it's open: with no Store behind it, and the game pages opened from it
}
const START: StorePlace = { at: "menu", menu: 0, page: 0, genres: false, genre: 0, list: null, sort: "usual", sel: 0, first: 0, menuFirst: 0, games: [], search: null, cart: null };
let place = START;
let left: { place: StorePlace; at: number } | null = null; // as it was when a page of Steam's was opened from it
let returnedAt = 0;
const placeChanged = signal();

/** The place it's at; re-renders if it's put back to where it was. */
export function useStorePlace(): StorePlace {
  placeChanged.use();
  return place;
}
export function keepStorePlace(p: StorePlace) {
  place = p;
  placeChanged.notify();
}
/** Where it was left. */
export const storePlace = () => place;
export function closedStore() {
  place = START;
  left = null;
}

const atHome = () => (mainHistory()?.location?.pathname ?? HOME_ROUTE) === HOME_ROUTE;

/** Back on the home screen: the Store as it was left, whatever's been pressed since. */
function returned() {
  if (!left) return;
  const l = left;
  returnedAt = Date.now();
  keepStorePlace(l.place);
  void refreshCart(); // (it may have been paid for)
  setTimeout(() => left === l && (left = null), SETTLED_MS); // (the home screen can be put up more than once)
}

/** Opens a page of Steam's from the Store, which is where Back from it goes. */
function leaveFor(open: () => unknown) {
  if (atHome()) {
    const l = (left = { place, at: Date.now() });
    returnedAt = 0;
    const stop = mainHistory()?.listen?.((to: any) => {
      if (left === l && to?.pathname === IN_GAME_ROUTE) left = null; // (gone on to a game: not back to the Store after it)
      if (left === l && to?.pathname !== HOME_ROUTE) return;
      stop?.();
      if (left === l) returned();
    });
  }
  open();
}
/** Whether the home screen's been come back to from a page the Store opened. */
export function backToStore(): boolean {
  if (!left || Date.now() - left.at > RETURN_MS) return false;
  returned();
  return true;
}
/** Whether it's behind a page it opened, or only just back from it: what's pressed is that page's still (the Back that left it, say). */
export const storeAway = () => !!left && (!atHome() || (returnedAt > 0 && Date.now() - returnedAt < BACK_PRESS_MS));
export const openFromStore = (url: string) => leaveFor(() => openWeb(url));
export const openLegal = () => openFromStore(`${STORE}/legal/`);
export const addFunds = () => openFromStore(`${STORE}/steamaccount/addfunds/`);
export const checkout = () => openFromStore("https://checkout.steampowered.com/checkout/?accountcart=1");
export const openSteamStore = () => leaveFor(openStore);
/** Puts the search over the page that's up; over what a search found, with that search in it. */
export function openSearch() {
  const pages = place.cart?.games ?? place.games;
  const top = pages[pages.length - 1];
  keepStorePlace({ ...place, search: top && "search" in top ? { ...top.search } : { text: "", kind: 0 } });
}
export const openRedeem = () => openFromStore(`${STORE}/account/registerkey`);
/** Opens the Download List, from whichever of the Store's pages is up. */
export function openDownloadList() {
  const page: DownloadList = { downloadList: true, sel: 0, first: 0 };
  if (place.cart) keepStorePlace({ ...place, cart: { ...place.cart, games: [...place.cart.games, page] } });
  else keepStorePlace({ ...place, games: [...place.games, page] });
}
