// A game's add-ons, all of them: a grid with the one selected told of beside it, as a category's games are (their art's wide,
// so its tiles are), or a list to tick several of and put them in the cart together. □ changes between the two, L1 R1 what
// order they're in.
import { GamepadButton } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { addToCart, inCart, moneyLike, refreshCart, useCart } from "../cart";
import { getSettings, updateSettings } from "../settings";
import { playSound } from "../sound";
import { AddOns, bareName, has, loadAddOns, openLegal, StoreItem, useAddOns } from "../store";
import { consume, FallbackImg, STAGE_W } from "./common";
import type { MenuInput } from "./GameMenu";
import { AddedDialog, Said, saidInput } from "./GameScreen";
import { Snow } from "./Snow";
import { openTool, TOOLS } from "./storeHeader";
import { ABOUT_LOOK, BOLD, Button, Count, firstOf, GLASS, GLASS_EDGE, MoreArrow, OFF, Pad, PANEL_LOOK, RULE, StoreHint, useAhead } from "./storeParts";
import { StorePage } from "./storePage";

const ABOUT = { left: 195.5, top: 191, width: 380, height: 416 };
const GRID = { left: 590, top: 193, width: 152, height: 71, stepX: 163, stepY: 78.5, columns: 3, rows: 5 };
const PANEL = { left: 192, top: 151, width: 896, height: 462 };
const ROWS = 6;
const ROW_STEP = 56;

const byReviews = (a: StoreItem, b: StoreItem) => b.rated - a.rated;
const cheapness = (i: StoreItem) => (i.buys ? i.cents : 1e12);
const SORTS: { label: string; list: (items: StoreItem[]) => StoreItem[] }[] = [
  { label: "Most Popular", list: (l) => [...l].sort(byReviews) },
  { label: "Newest", list: (l) => [...l].sort((a, b) => b.out - a.out) },
  { label: "Price", list: (l) => [...l].sort((a, b) => cheapness(a) - cheapness(b) || byReviews(a, b)) },
  { label: "Not Owned", list: (l) => l.filter((i) => !has(i)).sort(byReviews) },
];

interface Props {
  input: { current: MenuInput | undefined };
  page: AddOns;
  depth: number;
  keep: (page: AddOns) => void; // (where it's at, for coming back to it)
  open: (item: StoreItem) => void;
  back: () => void;
  cart: () => void;
}

export function AddOnsScreen({ input, page, depth, keep, open, back, cart }: Props) {
  useCart(); // (which are in it)
  const game = page.addOnsOf;
  const { items: all, state } = useAddOns(game.id);
  useEffect(() => {
    void loadAddOns(game);
    void refreshCart(60000);
  }, [game.id]);
  const items = SORTS[page.sort].list(all);
  const sel = Math.max(0, Math.min(page.sel, items.length - 1));
  const item = items[sel] as StoreItem | undefined;
  useAhead(item);
  const [list, setList] = useState(getSettings().addOnsList);
  const [tool, setTool] = useState(-1); // (one of the tools above selected; in the list, 0: the button below)
  const [said, setSaid] = useState<Said | null>(null);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => void (alive.current = false);
  }, []);

  const canTick = (i: StoreItem) => !!i.buys && !has(i) && !inCart(i.buys);
  const ticked = all.filter((i) => page.ticked.includes(i.id) && canTick(i));
  const onButton = list && tool >= 0 && ticked.length > 0;
  const cost = (i: StoreItem) => (has(i) ? "In Library" : inCart(i.buys) ? "In Cart" : i.price || i.date || "Coming Soon");
  const off = (i: StoreItem) => (i.discount > 0 && !has(i) && !inCart(i.buys) ? `-${i.discount}%` : "");

  const rows = list ? ROWS : GRID.rows;
  const rowOf = (n: number) => (list ? n : Math.floor(n / GRID.columns));
  const first = firstOf(rowOf(sel), rows, page.first);

  const select = (next: number) => {
    const to = Math.max(0, Math.min(items.length - 1, next));
    if (to === sel) return;
    keep({ ...page, sel: to, first: firstOf(rowOf(to), rows, first) });
    playSound("move");
  };
  const toTool = (next: number) => {
    if (next === tool || next >= TOOLS.length) return;
    setTool(next);
    playSound("move");
  };
  const sort = (by: number) => {
    keep({ ...page, sort: (page.sort + by + SORTS.length) % SORTS.length, sel: 0, first: 0 });
    setTool(-1);
    playSound("move");
  };
  const addTicked = async () => {
    playSound("open");
    const n = ticked.length;
    setSaid({ text: "Please wait...", busy: true });
    const added = await addToCart(ticked.map((i) => i.buys!));
    if (!alive.current) return;
    playSound(added ? "dialog" : "error");
    setTool(-1);
    if (added) keep({ ...page, ticked: [] });
    setSaid(added ? { text: n === 1 ? "The item has been added to your cart." : `${n} items have been added to your cart.`, added: true } : { text: "They couldn't be added to your cart." });
  };

  const pressed: MenuInput = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      const up = b === GamepadButton.DIR_UP;
      const down = b === GamepadButton.DIR_DOWN;
      const left = b === GamepadButton.DIR_LEFT;
      const right = b === GamepadButton.DIR_RIGHT;
      if (list) {
        if (onButton) {
          if (left || up) toTool(-1);
        } else if (right) ticked.length > 0 && toTool(0);
        else if (up || down) select(sel + (up ? -1 : 1));
        return;
      }
      const column = sel % GRID.columns;
      const row = Math.floor(sel / GRID.columns);
      if (tool >= 0) {
        if (down) toTool(-1);
        else if (left) toTool(Math.max(0, tool - 1));
        else if (right) toTool(tool + 1);
      } else if (up) row > 0 ? select(sel - GRID.columns) : toTool(Math.min(TOOLS.length - 1, column + 1));
      else if (down && row < Math.floor((items.length - 1) / GRID.columns)) select(sel + GRID.columns);
      else if (left && column > 0) select(sel - 1);
      else if (right && column < GRID.columns - 1) select(sel + 1);
    },
    ok: (e) => {
      consume(e);
      if (onButton) return void addTicked();
      if (!list && tool >= 0) {
        playSound("open");
        return openTool(tool, cart);
      }
      if (!item) return playSound("error");
      playSound("open");
      if (!list || !canTick(item)) return open(item); // (nothing to tick it for: its page)
      keep({ ...page, sel, first, ticked: page.ticked.includes(item.id) ? page.ticked.filter((i) => i !== item.id) : [...page.ticked, item.id] });
    },
    back: (e) => {
      consume(e);
      playSound("back");
      back();
    },
    options: (e) => {
      consume(e);
      if (!list || !item) return;
      playSound("open");
      open(item);
    },
    down: (e) => {
      const b = e.detail?.button;
      if (b === GamepadButton.BUMPER_LEFT || b === GamepadButton.BUMPER_RIGHT) {
        consume(e);
        sort(b === GamepadButton.BUMPER_LEFT ? -1 : 1);
      } else if (b === GamepadButton.SECONDARY) {
        consume(e);
        playSound("options");
        updateSettings({ addOnsList: !list });
        setList(!list);
        keep({ ...page, first: 0 }); // (counted in rows of one, not of three)
        setTool(-1);
      } else if (b === GamepadButton.SELECT) {
        consume(e);
        playSound("open");
        openLegal();
      }
    },
  };
  input.current = said ? saidInput(said, setSaid, cart) : pressed;

  const none =
    state === "loading" ? "Please wait..." : state === "failed" ? "The add-ons couldn't be read." : all.length ? "You have all of them." : "There are no add-ons for this game.";
  const over = said && <AddedDialog {...said} />;
  const behind = `xmb-store-behind${said ? " xmb-store-blur" : ""}`;
  const view: ViewProps = { items, sel, first, on: !said && (list ? !onButton : tool < 0), none, cost, off, name: (i) => bareName(i.name, game.name), ticked: ticked.map((i) => i.id) };

  if (!list)
    return (
      <StorePage
        depth={depth}
        tool={tool}
        category="Add-Ons"
        blurred={!!said}
        hints={[
          ["face-rt", "Back"],
          ["face-dn", "Enter"],
          ["face-lf", "View Mode"],
        ]}
        over={over}
      >
        <div className={behind} style={{ position: "absolute", inset: 0 }}>
          <Grid {...view} sort={SORTS[page.sort].label} />
        </div>
      </StorePage>
    );

  const hints: StoreHint[] = [
    ["face-rt", "Back"],
    ["face-dn", onButton ? "Enter" : item && !canTick(item) ? "View" : "Tick"],
    ["face-up", "View Its Page"],
    ["face-lf", "View Mode"],
  ];
  return (
    <StorePage depth={depth} title={`Add-Ons: ${game.name}`} hints={hints} over={over}>
      <div className={behind} style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", ...PANEL, ...PANEL_LOOK }}>
          <Snow width={PANEL.width + 4} left={-2} seed={31} high={0.5} hang={0.6} />
          <div style={{ position: "absolute", left: 20, top: 9, display: "flex", alignItems: "center", gap: 7, fontSize: 17, whiteSpace: "nowrap" }}>
            <Pad>L1</Pad>
            {SORTS.map((s, i) => (
              <span key={s.label} style={{ padding: "0 12px", lineHeight: "25px", borderRadius: 4, boxShadow: GLASS_EDGE, background: i === page.sort ? "linear-gradient(#2a8fd0, #1766ae)" : GLASS }}>
                {s.label}
              </span>
            ))}
            <Pad>R1</Pad>
          </div>
          {items.length > 0 && (
            <div style={{ position: "absolute", right: 24, top: 10, fontSize: 18, lineHeight: "24px", letterSpacing: 0 }}>
              {sel + 1}/{items.length}
            </div>
          )}
          <List {...view} canTick={canTick} />
          <div style={{ position: "absolute", left: 20, right: 20, top: 396, height: 2, background: RULE }} />
          <div style={{ position: "absolute", left: 30, top: 414, fontSize: 21, lineHeight: "32px", whiteSpace: "nowrap" }}>
            <span style={BOLD}>{ticked.length ? `${ticked.length} chosen` : "None chosen"}</span>
            {ticked.length > 0 && (
              <span style={{ marginLeft: 26 }}>
                {moneyLike(
                  ticked[0].price,
                  ticked.reduce((sum, i) => sum + i.cents, 0),
                )}
              </span>
            )}
          </div>
          <Button on={onButton && !said} off={!ticked.length} orange left={660} top={417} width={216}>
            {ticked.length > 1 ? `Add ${ticked.length} to Cart` : "Add to Cart"}
          </Button>
        </div>
      </div>
    </StorePage>
  );
}

interface ViewProps {
  items: StoreItem[];
  sel: number;
  first: number; // the first row shown
  on: boolean; // (the selection's among them)
  none: string; // said when there are none
  cost: (i: StoreItem) => string;
  off: (i: StoreItem) => string;
  name: (i: StoreItem) => string;
  ticked: string[];
}

function Grid({ items, sel, first, on, none, cost, off, name, ticked, sort }: ViewProps & { sort: string }) {
  const from = first * GRID.columns;
  const shown = GRID.columns * GRID.rows;
  const middle = GRID.left + GRID.stepX + GRID.width / 2;
  const item = items[sel] as StoreItem | undefined;
  return (
    <>
      <div
        style={{
          position: "absolute",
          ...ABOUT,
          ...ABOUT_LOOK,
        }}
      >
        <Snow width={ABOUT.width + 4} left={-2} seed={43} hang={0.75} />
        {!item && <div style={{ padding: "185px 20px 0", textAlign: "center", fontSize: 20 }}>{none}</div>}
        {item && (
          <>
            <div style={{ position: "absolute", left: 14, top: 14, width: 352, height: 165, borderRadius: 4, overflow: "hidden", background: "rgba(0,20,60,.5)", boxShadow: "0 2px 5px rgba(0,8,34,.6)" }}>
              <FallbackImg key={item.id} srcs={item.header} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            </div>
            <div style={{ position: "absolute", left: 15, right: 15, top: 188, whiteSpace: "nowrap" }}>
              <div style={{ fontSize: 22, lineHeight: "28px", overflow: "hidden", textOverflow: "ellipsis" }}>{name(item)}</div>
              <div style={{ display: "flex", gap: 9, fontSize: 18, lineHeight: "22px", color: "#b4d6f4" }}>
                {cost(item)}
                <span style={{ color: OFF }}>{off(item)}</span>
                <span style={{ flex: 1, textAlign: "right" }}>{item.liked ? `${item.liked}% liked it` : item.price ? item.date : ""}</span>
              </div>
            </div>
            <div style={{ position: "absolute", left: 15, right: 15, top: 250, fontSize: 17, lineHeight: "21px", color: "#d8e8f7", display: "-webkit-box", WebkitLineClamp: 7, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.about}</div>
          </>
        )}
      </div>
      {items.slice(from, from + shown).map((i, n) => {
        const at = on && from + n === sel;
        const got = cost(i);
        const mark = got === "In Library" || got === "In Cart" ? got : ticked.includes(i.id) ? "Ticked" : "";
        return (
          <div
            key={i.id}
            className={at ? "xmb-store-tile xmb-store-wide-on xmb-store-on" : "xmb-store-tile"}
            style={{
              position: "absolute",
              left: GRID.left + (n % GRID.columns) * GRID.stepX,
              top: GRID.top + Math.floor(n / GRID.columns) * GRID.stepY,
              width: GRID.width,
              height: GRID.height,
              borderRadius: 4,
              zIndex: at ? 1 : undefined,
              background: "rgba(0,20,60,.5)",
              boxShadow: "0 2px 4px rgba(0,12,44,.6)",
            }}
          >
            <FallbackImg srcs={i.header} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: 4, display: "block" }} />
            {mark && <span style={{ position: "absolute", right: 4, bottom: 4, fontSize: 12.5, lineHeight: "16px", padding: "0 6px", borderRadius: 3, letterSpacing: 0, background: "rgba(4,40,90,.92)" }}>{mark}</span>}
          </div>
        );
      })}
      {from > 0 && <MoreArrow up top={GRID.top - 11} left={middle} />}
      {from + shown < items.length && <MoreArrow top={GRID.top + GRID.rows * GRID.stepY - 3} left={middle} />}
      {items.length > 0 && (
        <Count left={GRID.left} top={594} width={76}>
          {sel + 1}/{items.length}
        </Count>
      )}
      <div style={{ position: "absolute", right: STAGE_W - (GRID.left + 2 * GRID.stepX + GRID.width), top: 591, display: "flex", alignItems: "center", gap: 9, fontSize: 17, lineHeight: "24px", whiteSpace: "nowrap" }}>
        <Pad>L1</Pad>
        {sort}
        <Pad>R1</Pad>
      </div>
    </>
  );
}

const Tick = ({ on }: { on: boolean }) => (
  <span style={{ width: 20, height: 20, boxSizing: "border-box", borderRadius: 3, border: "2px solid rgba(215,235,250,.85)", background: on ? "linear-gradient(#35c8ff, #1183d8)" : "rgba(0,20,60,.5)" }}>
    {on && (
      <svg viewBox="0 0 16 16" width={16} height={16} style={{ display: "block" }}>
        <path d="M3 8.500l3.500 3.500L13 4.500" stroke="#fff" strokeWidth="2.600" fill="none" />
      </svg>
    )}
  </span>
);

function List({ items, sel, first: from, on, none, cost, off, name, ticked, canTick }: ViewProps & { canTick: (i: StoreItem) => boolean }) {
  return (
    <>
      {!items.length && <div style={{ position: "absolute", left: 0, right: 0, top: 190, textAlign: "center", fontSize: 21 }}>{none}</div>}
      {items.slice(from, from + ROWS).map((i, n) => {
        const at = on && from + n === sel;
        const dim = has(i) ? 0.6 : 1;
        return (
          <div
            key={i.id}
            className={at ? "xmb-store-on" : undefined}
            style={{
              position: "absolute",
              left: 20,
              top: 45 + n * ROW_STEP,
              width: 856,
              height: 50,
              display: "flex",
              alignItems: "center",
              zIndex: at ? 1 : undefined,
              background: at ? "linear-gradient(#1f7ba6, #14658c 50%, #1a7099)" : "linear-gradient(#2a708f, #17648a 12%, #135f86 60%, #1a6a90)",
            }}
          >
            <span style={{ width: 46, flex: "none", display: "flex", justifyContent: "center" }}>{canTick(i) && <Tick on={ticked.includes(i.id)} />}</span>
            <div style={{ width: 96, height: 45, flex: "none", background: "rgba(0,20,45,.5)", opacity: dim }}>
              <FallbackImg srcs={i.header} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            </div>
            <div style={{ flex: 1, minWidth: 0, margin: "0 14px", whiteSpace: "nowrap", opacity: dim }}>
              <div style={{ fontSize: 20, lineHeight: "23px", overflow: "hidden", textOverflow: "ellipsis" }}>{name(i)}</div>
              <div style={{ fontSize: 16, lineHeight: "18px", color: "#b9dcee" }}>{i.liked ? `${i.liked}% liked it` : i.date}</div>
            </div>
            <div style={{ paddingRight: 10, textAlign: "right", fontSize: 19, lineHeight: "21px", whiteSpace: "nowrap", opacity: dim }}>
              {cost(i)}
              {off(i) && <div style={{ fontSize: 15, lineHeight: "17px", color: OFF }}>{off(i)}</div>}
            </div>
          </div>
        );
      })}
      {from > 0 && <MoreArrow up top={36} left={600} />}
      {from + ROWS < items.length && <MoreArrow top={384} />}
    </>
  );
}
