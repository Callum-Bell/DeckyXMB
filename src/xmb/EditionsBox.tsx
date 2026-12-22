// The ways a game's sold, over its page: its editions and the bundles it's in, with what the one selected has in it. (The PS3's
// store had nothing for this: it's made to look as its boxes did.) ✕ on one opens its page; ▶ goes to
// what's in it, each with its own page, and on to the button to add it to the cart.
import { GamepadButton } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { inCart } from "../cart";
import { playSound } from "../sound";
import { bareName, Choosing, has, haveOf, readGame, StoreItem } from "../store";
import { consume, FallbackImg } from "./common";
import type { MenuInput } from "./GameMenu";
import { Button, firstOf, GLASS_EDGE, MoreArrow, OFF, RULE, StoreGlyph } from "./storeParts";

const ROWS = 5;
const STEP = 62;
const NAMES = 10; // of what's in it shown at once
const NAME_STEP = 24;
export const NEW_CHOICE: Choosing = { sel: 0, first: 0, on: "editions", inside: 0, insideFirst: 0 };

/** What an edition or a bundle is, in a few words: "Game + 17 add-ons". */
export function whatIn(item: StoreItem): string {
  const inside = item.edition?.inside ?? [];
  const games = inside.filter((i) => i.game).length;
  const rest = inside.length - games;
  const more = rest ? `${rest} add-on${rest === 1 ? "" : "s"}` : "";
  if (!games) return more;
  return [games === 1 ? (rest ? "Game" : "Game only") : `${games} games`, more].filter((x) => !!x).join(" + ");
}

interface Props {
  input: { current: MenuInput | undefined };
  game: StoreItem;
  options: StoreItem[];
  start: Choosing;
  still: boolean; // it's not opening: it doesn't spring up
  close: () => void;
  view: (item: StoreItem, at: Choosing) => void;
  add: (item: StoreItem) => void;
  cart: () => void;
}

export function EditionsBox({ input, game, options, start, still, close, view, add, cart }: Props) {
  const [at, setAt] = useState<Choosing>({ ...start, sel: Math.min(start.sel, options.length - 1) });
  const [adding, setAdding] = useState(false); // (or on the button to add it)
  const sel = Math.min(at.sel, options.length - 1); // (they can be read again meanwhile, and be fewer)
  const item = options[sel];
  const owned = has(item);
  const added = inCart(item.buys);
  const canBuy = !owned && !!item.buys;
  const have = haveOf(item);
  // (what you haven't got first)
  const names = [...(item.edition ? item.edition.inside : [{ id: item.id, name: item.name, game: true }])].sort((a, b) => Number(have.has(a.id)) - Number(have.has(b.id)));
  const inside = at.on === "inside" && !adding;

  const go = (next: Partial<Choosing>, toButton = false) => {
    setAt({ ...at, ...next });
    setAdding(toButton);
    opening.current = "";
    playSound("move");
  };
  const edition = (sel: number) => sel >= 0 && sel < options.length && go({ sel, first: firstOf(sel, ROWS, at.first), inside: 0, insideFirst: 0 });
  const name = (n: number) => n >= 0 && go({ on: "inside", inside: n, insideFirst: firstOf(n, NAMES, at.insideFirst) });
  const opening = useRef(""); // what's in it whose page is being read: nothing else pressed since
  useEffect(() => () => void (opening.current = ""), []);
  const openName = async (id: string) => {
    if (id === game.id) return close(); // (its page is the one behind)
    opening.current = id;
    const page = await readGame(id);
    if (opening.current !== id) return;
    opening.current = "";
    if (page) view(page, at);
    else playSound("error");
  };

  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      const up = b === GamepadButton.DIR_UP;
      const down = b === GamepadButton.DIR_DOWN;
      const left = b === GamepadButton.DIR_LEFT;
      const right = b === GamepadButton.DIR_RIGHT;
      if (adding) {
        if (up) name(at.inside);
        else if (left) go({ on: "editions" });
      } else if (inside) {
        if (up) name(at.inside - 1);
        else if (left) go({ on: "editions" });
        else if (down && at.inside < names.length - 1) name(at.inside + 1);
        else if ((down || right) && canBuy) go({}, true);
      } else if (up || down) edition(sel + (up ? -1 : 1));
      else if (right && names.length) name(at.inside);
    },
    ok: (e) => {
      consume(e);
      playSound("open");
      if (adding) added ? cart() : add(item);
      else if (inside) void openName((names[at.inside] ?? names[0]).id);
      else item.edition ? view(item, at) : close(); // (the game by itself: likewise)
    },
    back: (e) => {
      consume(e);
      playSound("back");
      opening.current = "";
      if (adding || inside) {
        setAdding(false);
        setAt({ ...at, on: "editions" });
      } else close();
    },
  };

  const editions = options.some((o) => o.edition?.named);
  const label = (o: StoreItem) => (o.edition ? bareName(o.name, game.name) : editions ? "Standard Edition" : o.name);
  const from = at.first;
  return (
    <div className={still ? undefined : "xmb-store-preview-in"} style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", left: 236, top: 176, width: 808, height: 440, borderRadius: 5, background: "linear-gradient(rgba(30,66,116,.97), rgba(22,56,108,.97) 60%, rgba(34,88,164,.97))", boxShadow: `${GLASS_EDGE}, 0 4px 22px rgba(0,8,34,.7)` }}>
        <div style={{ position: "absolute", left: 22, top: 12, fontSize: 23, lineHeight: "29px" }}>{editions ? "Choose an Edition" : "Ways to Buy"}</div>
        <div style={{ position: "absolute", left: 16, right: 16, top: 48, height: 1.5, background: RULE }} />
        {options.slice(from, from + ROWS).map((o, i) => {
          const on = from + i === sel;
          const got = has(o);
          return (
            <div
              key={from + i}
              className={on && !inside && !adding ? "xmb-store-on" : undefined}
              style={{ position: "absolute", left: 20, top: 62 + i * STEP, width: 384, height: 54, display: "flex", alignItems: "center", zIndex: on ? 1 : 0, background: on ? "linear-gradient(#2489b8, #17729f 50%, #1d7eab)" : "linear-gradient(#2a708f, #17648a 12%, #135f86 60%, #1a6a90)" }}
            >
              <div style={{ width: 44, height: 44, marginLeft: 6, flex: "none", background: "rgba(0,20,45,.5)" }}>
                <FallbackImg srcs={o.square} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 0", display: "block" }} />
              </div>
              <div style={{ flex: 1, minWidth: 0, marginLeft: 12, whiteSpace: "nowrap" }}>
                <div style={{ fontSize: 20, lineHeight: "23px", overflow: "hidden", textOverflow: "ellipsis" }}>{label(o)}</div>
                <div style={{ fontSize: 16, lineHeight: "19px", color: "#b9dcee", overflow: "hidden", textOverflow: "ellipsis" }}>{o.edition ? whatIn(o) : o.parent ? "Add-on only" : "Game only"}</div>
              </div>
              <div style={{ textAlign: "right", padding: "0 10px", fontSize: 19, lineHeight: "22px", whiteSpace: "nowrap" }}>
                {got ? "In Library" : o.price}
                {!got && (inCart(o.buys) || o.discount > 0) && <div style={{ fontSize: 15, lineHeight: "17px", color: OFF }}>{inCart(o.buys) ? "In Cart" : `-${o.discount}%`}</div>}
              </div>
            </div>
          );
        })}
        {from > 0 && <MoreArrow up top={52} left={212} />}
        {from + ROWS < options.length && <MoreArrow top={62 + ROWS * STEP - 5} left={212} />}

        <div style={{ position: "absolute", left: 424, top: 62, width: 364, height: 302, borderRadius: 3, background: "rgba(4,26,62,.55)", whiteSpace: "nowrap" }}>
          <div style={{ position: "absolute", left: 14, right: 12, top: 9, fontSize: 19, lineHeight: "24px" }}>
            What's in it <span style={{ color: "#b4d6f4" }}>({names.length})</span>
            {have.size > 0 && <span style={{ position: "absolute", right: 0, fontSize: 16, color: OFF }}>{owned ? "You have it all" : `You have ${have.size} of ${names.length}`}</span>}
          </div>
          {names.slice(at.insideFirst, at.insideFirst + NAMES).map((n, i) => {
            const got = have.has(n.id);
            const on = inside && at.insideFirst + i === at.inside;
            return (
              <div
                key={n.id}
                className={on ? "xmb-store-on" : undefined}
                style={{ position: "absolute", left: 8, right: 8, top: 43 + i * NAME_STEP, height: NAME_STEP - 1, padding: "0 6px", borderRadius: 3, zIndex: on ? 1 : undefined, fontSize: 17, lineHeight: `${NAME_STEP - 2}px`, background: on ? "rgba(36,137,184,.75)" : undefined }}
              >
                <div style={{ overflow: "hidden", textOverflow: "ellipsis", opacity: got && !on ? 0.6 : 1 }}>
                  <span style={{ display: "inline-block", width: 18, color: got ? OFF : "#7fd0ff" }}>{got ? "✓" : "+"}</span>
                  {bareName(n.name, game.name)}
                </div>
              </div>
            );
          })}
          {at.insideFirst > 0 && <MoreArrow up top={32} left={182} />}
          {at.insideFirst + NAMES < names.length && <MoreArrow top={288} left={182} />}
        </div>
        <Button on={adding} off={!canBuy} orange left={498} top={384} width={216}>
          {added ? "View Cart" : "Add to Cart"}
        </Button>
        <div style={{ position: "absolute", left: 22, top: 386, display: "flex", gap: 24, fontSize: 18, lineHeight: "22px" }}>
          <span style={{ display: "flex", gap: 9 }}>
            <StoreGlyph b="face-rt" />
            Back
          </span>
          <span style={{ display: "flex", gap: 9 }}>
            <StoreGlyph b="face-dn" />
            {adding ? "Enter" : "View Its Page"}
          </span>
        </div>
      </div>
    </div>
  );
}
