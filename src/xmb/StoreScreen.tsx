// Steam's store as the PS3's PlayStation Store was laid out, measured from captures of it (scaled as the other pages are):
// on its front page the categories down the left, pictures of a few games beside them, and small buttons above; a category
// is a grid of its games, or a list in the shopping cart's panel. The XMB keeps the controller and passes on what's pressed (`input`). A game opens
// its page (GameScreen.tsx).
import { GamepadButton } from "@decky/ui";
import { CSSProperties, useEffect, useRef, useState } from "react";
import { getSettings, updateSettings } from "../settings";
import { playSound } from "../sound";
import {
  CATEGORIES,
  CategoryId,
  keepStorePlace,
  loadFeatured,
  loadShelf,
  GENRES,
  has,
  labelOf,
  openLegal,
  openSteamStore,
  Shelf,
  SortId,
  sortLabel,
  sortsOf,
  StoreItem,
  StorePlace,
  storePlace,
  useFeatured,
  useGames,
  useStorePlace,
} from "../store";
import { consume, FallbackImg, onScreen, preloadImage, STAGE_W } from "./common";
import type { MenuInput } from "./GameMenu";
import { GamePages } from "./GamePages";
import { Searchable } from "./SearchBox";
import { AboutPanel, GameIcon } from "./storeAbout";
import { Snow } from "./Snow";
import { openTool, PadShape, TOOLS } from "./storeHeader";
import { BOLD, Count, firstOf, GlassButton, ItemRow, MoreArrow, OFF, Pad, PANEL_LOOK, RULE, StoreHint, useAhead } from "./storeParts";
import { DEPTH, StorePage } from "./storePage";

const TOP = 192; // of the categories and the pictures
const MENU = { left: 196, width: 228, height: 46, step: 53.3, shown: 8 };
const MID = { left: 433, width: 321 };
const TALL = { left: 761, width: 322, height: 419 };
const WIDE_H = 184; // (Steam's wide pictures, whole)
const GAP = 8;
const STRIP_TOP = 2 * (WIDE_H + GAP);
const TURN_MS = 10000; // the games on the front page, by themselves
const FRAME = "0 0 0 1.5px rgba(165,192,224,.8), 0 0 0 4px rgba(40,104,205,.45), 0 3px 8px 3px rgba(0,16,55,.5)"; // the pictures'

const PANEL = { left: 192, top: 151, width: 896, height: 462 };
const LIST = { left: 20, top: 41, width: 854 }; // (in the panel)
const ROWS = 6;
const ROW_STEP = 65;
const SORT_MS = 350;
const AHEAD = 25; // more are read this far from the end

const GENRES_AT = 4; // after your wishlist
// The snow on some of the categories (by where they are, not which).
const SNOWED: Record<number, { width: number; left: number; seed: number; deep: number }> = {
  0: { width: 232, left: -2, seed: 3, deep: 0.9 },
  2: { width: 84, left: 142, seed: 8, deep: 0.6 },
  4: { width: 120, left: -2, seed: 14, deep: 0.65 },
  7: { width: 96, left: 60, seed: 21, deep: 0.55 },
};
const MENU_ITEMS: { id: CategoryId | "genres" | "steam"; label: string }[] = [...CATEGORIES.slice(0, GENRES_AT), { id: "genres", label: "Browse by Genre" }, ...CATEGORIES.slice(GENRES_AT), { id: "steam", label: "Browse on Steam" }];

type Input = { current: MenuInput | undefined };
type PageProps = { input: Input; place: StorePlace; go: (p: Partial<StorePlace>) => void };

export function StoreScreen({ input, close, cart }: { input: Input; close: () => void; cart: () => void }) {
  const place = useStorePlace();
  const go = (p: Partial<StorePlace>) => keepStorePlace({ ...storePlace(), ...p });
  return (
    <Searchable input={input} pages={place.games} set={(games) => go({ games })}>
      {(to) =>
        place.games.length ? (
          <GamePages input={to} pages={place.games} set={(games) => go({ games })} depth={DEPTH.game} cart={cart} />
        ) : place.list ? (
          <Category key={place.list} input={to} id={place.list} place={place} go={go} cart={cart} />
        ) : place.genres ? (
          <Genres input={to} place={place} go={go} cart={cart} />
        ) : (
          <Front input={to} close={close} cart={cart} place={place} go={go} />
        )
      }
    </Searchable>
  );
}

const legal = (e: any) => {
  if (e.detail?.button !== GamepadButton.SELECT) return;
  consume(e);
  playSound("open");
  openLegal();
};

function openGame(item: StoreItem | undefined, go: PageProps["go"]) {
  if (!item) return playSound("error");
  playSound("open");
  go({ games: [item] });
}

/** A game's picture on the front page, its age rating and what it costs on it. */
function Picture({ item, art = [], on, left, top, width, height }: { item?: StoreItem; art?: string[]; on: boolean; left: number; top: number; width: number; height: number }) {
  return (
    <div
      className={on ? "xmb-store-on" : undefined}
      style={{ position: "absolute", left, top, width, height, borderRadius: 7, zIndex: on ? 1 : undefined, background: "rgba(0,30,90,.45)", boxShadow: FRAME }}
    >
      {item && (
        <>
          <FallbackImg key={item.id} srcs={art} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 7, display: "block" }} />
          {item.rating && (
            <div style={{ position: "absolute", left: 10, bottom: 10 }}>
              <FallbackImg key={item.id} srcs={[item.rating.image]} style={{ height: 40, display: "block", boxShadow: "0 1px 4px rgba(0,0,0,.6)" }} />
            </div>
          )}
          <div
            style={{
              position: "absolute",
              right: 10,
              bottom: 10,
              minWidth: 112,
              height: 26,
              boxSizing: "border-box",
              padding: "0 10px 0 8px",
              display: "flex",
              alignItems: "center",
              gap: 9,
              fontSize: 16,
              ...BOLD,
              letterSpacing: 0,
              whiteSpace: "nowrap",
              borderRadius: 5,
              border: "2px solid #0f8ddc",
              background: "linear-gradient(#06529c, #034488)",
              boxShadow: "0 1px 4px rgba(0,10,40,.6)",
            }}
          >
            <PadShape width={21} />
            <span style={{ flex: 1, textAlign: "right" }}>
              {item.discount > 0 && <span style={{ marginRight: 7, color: OFF }}>-{item.discount}%</span>}
              {item.price}
            </span>
          </div>
        </>
      )}
      <Snow width={width + 6} left={-3} seed={left + top} deep={height > 300 ? 1.25 : 1} />
    </div>
  );
}

function Front({ input, close, cart, place, go }: PageProps & { close: () => void; cart: () => void }) {
  useEffect(() => void loadFeatured(), []);
  const pages = useFeatured();
  const page = pages ? Math.min(place.page, pages.length - 1) : 0;
  const f = pages?.[page];
  const [turned, setTurned] = useState(0); // the way it was last turned
  // (those either side of it, there already when they're turned to)
  useEffect(() => {
    if (!pages || pages.length < 2) return;
    for (const by of [1, -1]) {
      const p = pages[(page + by + pages.length) % pages.length];
      [p.first?.wide, p.second?.wide, p.tall?.tall].forEach(preloadImage);
    }
  }, [page, pages?.length]);
  const { menu } = place;
  const there: Record<string, StoreItem | undefined> = { first: f?.first, second: f?.second, tall: f?.tall, strip: f?.offer };
  const tool = TOOLS.findIndex((t) => t.id === place.at);
  const at = tool >= 0 || there[place.at] ? place.at : "menu"; // (a picture that's gone since: the categories)
  const first = firstOf(menu, MENU.shown, place.menuFirst);

  const turn = (by: number) => {
    if (!pages) return;
    setTurned(by);
    go({ page: (page + by + pages.length) % pages.length });
  };
  // They turn by themselves, a while after anything's been pressed; not with one of them selected, or the search over them.
  const turning = !there[at] && !place.search && (pages?.length ?? 0) > 1;
  const next = useRef(turn);
  next.current = turn;
  useEffect(() => {
    if (!turning) return;
    const t = setInterval(() => onScreen(root.current) && next.current(1), TURN_MS);
    return () => clearInterval(t);
  }, [turning, page, at, menu]);
  const root = useRef<HTMLDivElement>(null);

  const to = (next: Partial<StorePlace> | undefined) => {
    if (!next || ((next.at ?? at) === at && (next.menu ?? menu) === menu)) return;
    go({ at, menuFirst: firstOf(next.menu ?? menu, MENU.shown, first), ...next });
    playSound("move");
  };
  /** The first of these that's there. */
  const nearest = (...ids: string[]) => {
    const id = ids.find((i) => there[i]);
    return id ? { at: id } : undefined;
  };
  const move = (b: number | undefined) => {
    const up = b === GamepadButton.DIR_UP;
    const down = b === GamepadButton.DIR_DOWN;
    const left = b === GamepadButton.DIR_LEFT;
    const right = b === GamepadButton.DIR_RIGHT;
    if (at === "menu") {
      const row = (menu - first) * MENU.step + MENU.height / 2;
      if (up && menu === 0) to({ at: TOOLS[0].id });
      else if (up || down) to({ menu: Math.min(MENU_ITEMS.length - 1, menu + (up ? -1 : 1)) });
      else if (right) to(nearest(...(row < WIDE_H ? ["first", "second"] : row < STRIP_TOP ? ["second", "first"] : ["strip", "second", "first"]), "tall", "strip"));
    } else if (tool >= 0) {
      if (left || right) to({ at: TOOLS[tool + (left ? -1 : 1)]?.id ?? at });
      else if (down) to(nearest("tall", "first", "second", "strip") ?? { at: "menu" });
    } else if (at === "tall") {
      if (left) to(nearest("first", "second", "strip") ?? { at: "menu" });
      else if (up) to({ at: "cart" });
    } else {
      const column = ["first", "second", "strip"];
      const i = column.indexOf(at);
      if (left) to({ at: "menu" });
      else if (right) to(nearest("tall"));
      else if (up) to(nearest(...column.slice(0, i).reverse()) ?? { at: TOOLS[0].id });
      else if (down) to(nearest(...column.slice(i + 1)));
    }
  };
  input.current = {
    dir: (e) => {
      consume(e);
      move(e.detail?.button);
    },
    ok: (e) => {
      consume(e);
      if (at === "first" || at === "second" || at === "tall") return openGame(there[at], go);
      playSound("open");
      if (tool >= 0) openTool(tool, cart);
      else {
        const id = at === "strip" ? "offers" : MENU_ITEMS[menu].id;
        if (id === "steam") openSteamStore();
        else if (id === "genres") go({ at, genres: true, genre: 0 });
        else go({ at, list: id, sort: "usual", sel: 0, first: 0 });
      }
    },
    back: (e) => {
      consume(e);
      playSound("back");
      close();
    },
    down: (e) => {
      const b = e.detail?.button;
      if (b !== GamepadButton.BUMPER_LEFT && b !== GamepadButton.BUMPER_RIGHT) return legal(e);
      consume(e);
      if (!pages || pages.length < 2) return;
      turn(b === GamepadButton.BUMPER_LEFT ? -1 : 1);
      playSound("move");
    },
  };

  useAhead(there[at]);

  const nothing = !f || Object.values(there).every((i) => !i);
  return (
    <StorePage depth={DEPTH.front} tool={tool} hints={FRONT_HINTS}>
      {MENU_ITEMS.slice(first, first + MENU.shown).map((m, i) => (
        <GlassButton
          key={m.id}
          on={at === "menu" && menu === first + i}
          lit={i === MENU.shown - 1}
          style={{
            left: MENU.left,
            top: TOP + i * MENU.step,
            width: MENU.width,
            height: MENU.height,
            paddingLeft: 9,
            fontSize: 20,
            lineHeight: "44px",
            letterSpacing: "-.02em",
            whiteSpace: "nowrap",
          }}
        >
          {m.label}
          {SNOWED[i] && <Snow {...SNOWED[i]} />}
        </GlassButton>
      ))}
      {first > 0 && <MoreArrow up top={TOP - 11} left={MENU.left + MENU.width / 2} />}
      {first + MENU.shown < MENU_ITEMS.length && <MoreArrow top={TOP + MENU.shown * MENU.step + 2} left={MENU.left + MENU.width / 2} />}

      {!nothing && (
        <div key={page} ref={root} className={turned ? (turned > 0 ? "xmb-store-turn-on" : "xmb-store-turn-back") : undefined}>
          <Picture item={f?.first} art={f?.first?.wide} on={at === "first"} left={MID.left} top={TOP} width={MID.width} height={WIDE_H} />
          <Picture item={f?.second} art={f?.second?.wide} on={at === "second"} left={MID.left} top={TOP + WIDE_H + GAP} width={MID.width} height={WIDE_H} />
          <div
            className={at === "strip" ? "xmb-store-on" : undefined}
            style={{
              position: "absolute",
              left: MID.left,
              top: TOP + STRIP_TOP,
              width: MID.width,
              height: TALL.height - STRIP_TOP,
              borderRadius: 6,
              zIndex: at === "strip" ? 1 : undefined,
              background: "rgba(0,30,90,.45)",
              boxShadow: FRAME,
              fontSize: 18,
              lineHeight: `${TALL.height - STRIP_TOP - 1}px`,
              ...BOLD,
              letterSpacing: "-.01em",
            }}
          >
            {f?.offer && (
              <>
                <FallbackImg key={f.offer.id} srcs={f.offer.hero} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 35%", borderRadius: 6, display: "block" }} />
                <div style={{ position: "absolute", inset: 0, borderRadius: 6, background: "linear-gradient(90deg, rgba(4,22,52,.92) 35%, rgba(4,22,52,.4))" }} />
                <span style={{ position: "absolute", left: 11, top: 0 }}>Special Offers</span>
                {f.upTo > 0 && <span style={{ position: "absolute", right: 11, top: 0, color: OFF }}>up to -{f.upTo}%</span>}
              </>
            )}
          </div>
          <Picture item={f?.tall} art={f?.tall?.tall} on={at === "tall"} left={TALL.left} top={TOP} width={TALL.width} height={TALL.height} />
        </div>
      )}
      {nothing && (
        <div style={{ position: "absolute", left: MID.left, width: TALL.left + TALL.width - MID.left, top: TOP + 190, textAlign: "center", fontSize: 21 }}>
          {f ? "The store couldn't be read." : "Please wait..."}
        </div>
      )}
    </StorePage>
  );
}

/** The tools above a page of tiles, gone up to from it (`tool`: the one selected, or -1). `dir`, `ok`: whether what's pressed was theirs. */
function useTools(cart: () => void) {
  const [tool, setTool] = useState(-1);
  const toTool = (next: number) => {
    if (next === tool || next >= TOOLS.length) return;
    setTool(next);
    playSound("move");
  };
  const dir = (b: number | undefined) => {
    if (tool < 0) return false;
    if (b === GamepadButton.DIR_DOWN) toTool(-1);
    else if (b === GamepadButton.DIR_LEFT) toTool(Math.max(0, tool - 1));
    else if (b === GamepadButton.DIR_RIGHT) toTool(tool + 1);
    return true;
  };
  const ok = () => {
    if (tool < 0) return false;
    playSound("open");
    openTool(tool, cart);
    return true;
  };
  return { tool, toTool, dir, ok };
}

// The genres, as the categories are on the front page, but all at once.
const GENRE = { left: 197, top: 193, width: 215, height: 50, stepX: 224, stepY: 59, columns: 4 };

function Genres({ input, place, go, cart }: PageProps & { cart: () => void }) {
  const sel = place.genre;
  const { tool, toTool, dir, ok } = useTools(cart);
  const select = (genre: number) => {
    if (genre === sel || genre < 0 || genre >= GENRES.length) return;
    go({ genre });
    playSound("move");
  };
  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      const column = sel % GENRE.columns;
      if (dir(b)) return;
      if (b === GamepadButton.DIR_UP) sel >= GENRE.columns ? select(sel - GENRE.columns) : toTool(Math.max(0, Math.min(TOOLS.length - 1, column)));
      else if (b === GamepadButton.DIR_DOWN) select(sel + GENRE.columns);
      else if (b === GamepadButton.DIR_LEFT && column > 0) select(sel - 1);
      else if (b === GamepadButton.DIR_RIGHT && column < GENRE.columns - 1) select(sel + 1);
    },
    ok: (e) => {
      consume(e);
      if (ok()) return;
      playSound("open");
      go({ list: `genre-${GENRES[sel].tag}`, sort: "usual", sel: 0, first: 0 });
    },
    back: (e) => {
      consume(e);
      playSound("back");
      go({ genres: false });
    },
    down: legal,
  };
  return (
    <StorePage depth={DEPTH.genres} tool={tool} category="Genres" hints={HINTS.slice(0, 2)}>
      {GENRES.map((g, i) => (
        <GlassButton
          key={g.tag}
          on={tool < 0 && i === sel}
          style={{
            left: GENRE.left + (i % GENRE.columns) * GENRE.stepX,
            top: GENRE.top + Math.floor(i / GENRE.columns) * GENRE.stepY,
            width: GENRE.width,
            height: GENRE.height,
            textAlign: "center",
            fontSize: 20,
            lineHeight: "48px",
            letterSpacing: "-.02em",
            whiteSpace: "nowrap",
          }}
        >
          {g.label}
        </GlassButton>
      ))}
    </StorePage>
  );
}

/** What order they're in, and the buttons that change it. */
const Sorting = ({ id, sort, style }: { id: CategoryId; sort: SortId; style: CSSProperties }) => (
  <div style={{ position: "absolute", display: "flex", alignItems: "center", gap: 9, fontSize: 17, lineHeight: "24px", whiteSpace: "nowrap", ...style }}>
    <Pad>L1</Pad>
    {sortLabel(id, sort)}
    <Pad>R1</Pad>
  </div>
);

type CategoryProps = PageProps & { id: CategoryId; cart: () => void };

/** A category: a grid of its games, with the one selected told of beside it; or a list of them (□ changes between the two), in the order chosen (L1 R1), with or without those you have (△). */
function Category(props: CategoryProps) {
  const { id, place } = props;
  const { sort } = place;
  const [hiding, setHiding] = useState(getSettings().storeHideOwned);
  const { items, state, all } = useGames(id, sort, hiding);
  // (come back to part way down, it's left as it was: read afresh it would be other games, and fewer)
  useEffect(() => {
    if (place.sel && all) return;
    // (gone past on the way to another order, it isn't asked for)
    const t = setTimeout(() => void loadShelf(id, false, sort), sort === "usual" ? 0 : SORT_MS);
    return () => clearTimeout(t);
  }, [id, sort]);
  useEffect(() => {
    if (state === "ready" && place.sel > items.length - AHEAD) void loadShelf(id, true, sort);
  }, [id, sort, place.sel, items.length, all, state]);
  useAhead(items[place.sel]);
  const [list, setList] = useState(getSettings().storeList);
  const options = (e: any) => {
    consume(e);
    playSound("options");
    updateSettings({ storeHideOwned: !hiding });
    props.go({ sel: 0, first: 0 });
    setHiding(!hiding);
  };
  const down = (e: any) => {
    const b = e.detail?.button;
    if (b === GamepadButton.BUMPER_LEFT || b === GamepadButton.BUMPER_RIGHT) {
      consume(e);
      const sorts = sortsOf(id);
      playSound("move");
      return props.go({ sort: sorts[(sorts.indexOf(sort) + (b === GamepadButton.BUMPER_LEFT ? -1 : 1) + sorts.length) % sorts.length], sel: 0, first: 0 });
    }
    if (b !== GamepadButton.SECONDARY) return legal(e);
    consume(e);
    playSound("options");
    updateSettings({ storeList: !list });
    props.go({ first: 0 }); // (counted in rows of one, not of several)
    setList(!list);
  };
  const View = list ? ListView : GridView;
  return (
    <View
      {...props}
      down={down}
      options={options}
      hiding={hiding}
      hints={[...HINTS, ["face-up", hiding ? "Show Owned" : "Hide Owned"]]}
    />
  );
}

const FRONT_HINTS: StoreHint[] = [
  ["face-rt", "Exit"],
  ["face-dn", "Enter"],
];
const HINTS: StoreHint[] = [
  ["face-rt", "Back"],
  ["face-dn", "Enter"],
  ["face-lf", "View Mode"],
];
/** What's said in place of a category's games when there are none to show. */
const noGames = (id: CategoryId, state: Shelf["state"], all: number) =>
  state === "loading" ? "Please wait..." : state === "failed" ? "The store couldn't be read." : all ? "You have all of these." : id === "wishlist" ? "There's nothing on your wishlist." : "There are no games here.";

// The grid (measured from a capture of the PS3's: its panel and its spacing; and from a video of it, its tiles, and how the one selected moves and pulses).
const GRID = { left: 642, top: 193, tile: 85, step: 89.3, columns: 5, rows: 4 };
const SHOWN = GRID.columns * GRID.rows;
const ART = 74;

/** A game in the grid: just its art. The one selected springs up, larger, in a frame of light. */
const Tile = ({ item, on, left, top }: { item: StoreItem; on: boolean; left: number; top: number }) => (
  <div className={on ? "xmb-store-tile xmb-store-tile-on" : "xmb-store-tile"} style={{ position: "absolute", left, top, width: ART, height: ART, zIndex: on ? 1 : undefined }}>
    {on && <Pulse />}
    <GameIcon item={item} size={ART} />
  </div>
);

const PULSE_MS = 1650;
/** The light round the game selected: it swells and dims, in step wherever it's gone to (a move doesn't start it afresh). */
function Pulse() {
  const [delay] = useState(() => -(Date.now() % PULSE_MS));
  return (
    <div className="xmb-store-frame">
      <div className="xmb-store-frame-lit" style={{ animationDuration: `${PULSE_MS}ms`, animationDelay: `${delay}ms` }} />
    </div>
  );
}

type ViewProps = CategoryProps & { down: (e: any) => void; options: (e: any) => void; hiding: boolean; hints: StoreHint[] };

function GridView({ input, id, place, go, cart, down, options, hiding, hints }: ViewProps) {
  const { items, total, state, all } = useGames(id, place.sort, hiding);
  const sel = Math.max(0, Math.min(place.sel, items.length - 1));
  const { tool, toTool, dir, ok } = useTools(cart);
  const row = Math.floor(sel / GRID.columns);
  const lastRow = Math.max(0, Math.ceil(items.length / GRID.columns) - 1);
  const firstRow = firstOf(row, GRID.rows, place.first);
  const from = firstRow * GRID.columns;

  const select = (next: number) => {
    if (next === sel || !items.length) return;
    go({ sel: next, first: firstOf(Math.floor(next / GRID.columns), GRID.rows, firstRow) });
    playSound("move");
  };
  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      const column = sel % GRID.columns;
      if (dir(b)) return;
      if (b === GamepadButton.DIR_UP) row > 0 ? select(sel - GRID.columns) : toTool(Math.max(0, Math.min(TOOLS.length - 1, column - 1)));
      else if (b === GamepadButton.DIR_DOWN && row < lastRow) select(Math.min(items.length - 1, sel + GRID.columns));
      else if (b === GamepadButton.DIR_LEFT && column > 0) select(sel - 1);
      else if (b === GamepadButton.DIR_RIGHT && column < GRID.columns - 1) select(Math.min(items.length - 1, sel + 1));
    },
    ok: (e) => {
      consume(e);
      if (!ok()) openGame(items[sel], go);
    },
    back: (e) => {
      consume(e);
      playSound("back");
      go({ list: null, sel: 0 });
    },
    down,
    options,
  };

  const middle = GRID.left + (GRID.columns * GRID.step) / 2;
  return (
    <StorePage depth={DEPTH.category} tool={tool} category={labelOf(id)} hints={hints}>
      <AboutPanel item={items[sel]}>{noGames(id, state, all)}</AboutPanel>
      {items.slice(from, from + SHOWN).map((item, i) => (
        <Tile
          key={item.id}
          item={item}
          on={tool < 0 && sel === from + i}
          left={GRID.left + (GRID.tile - ART) / 2 + (i % GRID.columns) * GRID.step}
          top={GRID.top + (GRID.tile - ART) / 2 + Math.floor(i / GRID.columns) * GRID.step}
        />
      ))}
      {firstRow > 0 && <MoreArrow up top={GRID.top - 11} left={middle} />}
      {firstRow + GRID.rows <= lastRow && <MoreArrow top={GRID.top + GRID.rows * GRID.step + 4} left={middle} />}
      {items.length > 0 && (
        <Count left={GRID.left} top={559} width={GRID.tile}>
          {sel + 1}/{total}
        </Count>
      )}
      <Sorting id={id} sort={place.sort} style={{ right: STAGE_W - (GRID.left + (GRID.columns - 1) * GRID.step + GRID.tile), top: 556 }} />
    </StorePage>
  );
}

/** Its games in a list, as the shopping cart's are. */
function ListView({ input, id, place, go, down, options, hiding, hints }: ViewProps) {
  const { items, total, state, all } = useGames(id, place.sort, hiding);
  const sel = Math.max(0, Math.min(place.sel, items.length - 1));
  const from = Math.max(0, Math.min(firstOf(sel, ROWS, place.first), items.length - ROWS));

  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      // (▲ ▼ a game at a time, ◀ ▶ a page)
      const by = b === GamepadButton.DIR_UP ? -1 : b === GamepadButton.DIR_DOWN ? 1 : b === GamepadButton.DIR_LEFT ? -ROWS : b === GamepadButton.DIR_RIGHT ? ROWS : 0;
      const next = Math.max(0, Math.min(items.length - 1, sel + by));
      if (next === sel) return;
      go({ sel: next, first: firstOf(next, ROWS, Math.abs(by) === ROWS ? Math.max(0, Math.min(items.length - ROWS, from + by)) : from) });
      playSound("move");
    },
    ok: (e) => {
      consume(e);
      openGame(items[sel], go);
    },
    back: (e) => {
      consume(e);
      playSound("back");
      go({ list: null, sel: 0 });
    },
    down,
    options,
  };

  const dated = id === "new" || id === "coming";
  return (
    <StorePage depth={DEPTH.category} title={labelOf(id)} hints={hints}>
      <div style={{ position: "absolute", ...PANEL, ...PANEL_LOOK }}>
        <Snow width={PANEL.width + 4} left={-2} seed={31} high={0.5} hang={0.6} />
        <Sorting id={id} sort={place.sort} style={{ right: 24, top: 9 }} />
        {items.length > 0 && (
          <div style={{ position: "absolute", left: 32, top: 9, fontSize: 20, lineHeight: "26px", letterSpacing: 0 }}>
            {sel + 1}/{total}
          </div>
        )}
        <div style={{ position: "absolute", left: LIST.left, top: LIST.top, width: LIST.width, borderTop: `2px solid ${RULE}` }}>
          {items.slice(from, from + ROWS).map((item, i) => (
            <ItemRow
              key={item.id}
              item={item}
              art={item.square}
              n={from + i + 1}
              on={sel === from + i}
              top={2 + i * ROW_STEP}
              width={LIST.width}
              price={has(item) ? "In Library" : item.price || item.date}
              note={has(item) ? "" : item.discount ? `-${item.discount}%` : dated && item.price ? item.date : ""}
              noteDate={!item.discount}
            />
          ))}
          {!items.length && (
            <div style={{ paddingTop: 150, textAlign: "center", fontSize: 21 }}>
              {noGames(id, state, all)}
            </div>
          )}
        </div>
        {from > 0 && <MoreArrow up top={LIST.top - 11} />}
        {from + ROWS < items.length && <MoreArrow top={LIST.top + ROWS * ROW_STEP} />}
      </div>
    </StorePage>
  );
}
