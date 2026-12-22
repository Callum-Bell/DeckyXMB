// What a search of the Store found, as the PS3's PlayStation Store listed it (measured from a video of it): the one selected
// told of on the left, the rest beside it under the words looked for. The rows are there, empty, till they come.
import { GamepadButton } from "@decky/ui";
import { useEffect, useState } from "react";
import { playSound } from "../sound";
import { Found, has, loadFound, openLegal, SEARCH_KINDS, StoreItem, useFound } from "../store";
import { consume, FallbackImg } from "./common";
import type { MenuInput } from "./GameMenu";
import { AboutPanel } from "./storeAbout";
import { openTool, TOOLS } from "./storeHeader";
import { firstOf, MoreArrow, OFF, useAhead } from "./storeParts";
import { StorePage } from "./storePage";

const LIST = { left: 640, top: 257, width: 448, rowH: 54, step: 60.5, rows: 6 };
const HEAD = { left: 640, top: 191, width: 448, height: 32 };

interface Props {
  input: { current: MenuInput | undefined };
  page: Found;
  depth: number;
  keep: (page: Found) => void;
  open: (item: StoreItem) => void;
  back: () => void;
  cart: () => void;
}

export function ResultsScreen({ input, page, depth, keep, open, back, cart }: Props) {
  const { items, state } = useFound(page.search);
  useEffect(() => void loadFound(page.search), [page.search.text, page.search.kind]);
  const [tool, setTool] = useState(-1); // (one of the tools above selected)
  const sel = Math.max(0, Math.min(page.sel, items.length - 1));
  const first = firstOf(sel, LIST.rows, page.first);
  const item = items[sel] as StoreItem | undefined;
  useAhead(tool < 0 ? item : undefined);

  const select = (next: number, from = first) => {
    const to = Math.max(0, Math.min(items.length - 1, next));
    if (to === sel) return;
    keep({ ...page, sel: to, first: firstOf(to, LIST.rows, from) });
    playSound("move");
  };
  const toTool = (next: number) => {
    if (next === tool || next >= TOOLS.length) return;
    setTool(next);
    playSound("move");
  };
  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      if (tool >= 0) {
        if (b === GamepadButton.DIR_DOWN) toTool(-1);
        else if (b === GamepadButton.DIR_LEFT) toTool(Math.max(0, tool - 1));
        else if (b === GamepadButton.DIR_RIGHT) toTool(tool + 1);
      } else if (b === GamepadButton.DIR_UP) sel > 0 ? select(sel - 1) : toTool(0);
      else if (b === GamepadButton.DIR_DOWN) select(sel + 1);
      // (◀ ▶ a page of them, as in a category's list)
      else if (b === GamepadButton.DIR_LEFT) select(sel - LIST.rows, Math.max(0, first - LIST.rows));
      else if (b === GamepadButton.DIR_RIGHT) select(sel + LIST.rows, Math.max(0, Math.min(items.length - LIST.rows, first + LIST.rows)));
    },
    ok: (e) => {
      consume(e);
      if (tool < 0 && !item) return playSound("error");
      playSound("open");
      if (tool >= 0) openTool(tool, cart);
      else open(item!);
    },
    back: (e) => {
      consume(e);
      playSound("back");
      back();
    },
    down: (e) => {
      if (e.detail?.button !== GamepadButton.SELECT) return;
      consume(e);
      playSound("open");
      openLegal();
    },
  };

  const { text, kind } = page.search;
  const none = state === "ready" && !items.length;
  return (
    <StorePage
      depth={depth}
      tool={tool}
      category={kind ? SEARCH_KINDS[kind].label : undefined}
      hints={[
        ["face-rt", "Back"],
        ["face-dn", "Enter"],
      ]}
    >
      <AboutPanel item={tool < 0 ? item : undefined} />
      <div style={{ position: "absolute", ...HEAD, boxSizing: "border-box", padding: "0 16px", display: "flex", gap: 20, fontSize: 18, lineHeight: "31px", whiteSpace: "nowrap", color: "#cfe5f8", background: "linear-gradient(rgba(60,130,205,.55), rgba(36,104,188,.5))", boxShadow: "inset 0 1.5px 0 rgba(170,210,245,.5), 0 1px 2px rgba(0,16,50,.4)" }}>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis" }}>“{text}”</span>
        {items.length > 0 && (
          <span style={{ letterSpacing: 0 }}>
            {sel + 1}/{items.length}
          </span>
        )}
      </div>
      {Array.from({ length: LIST.rows }, (_, i) => {
        const it = items[first + i] as StoreItem | undefined;
        const on = tool < 0 && !none && (it ? first + i === sel : i === 0 && state === "loading");
        if (none || state === "failed") return null;
        return (
          <div
            key={it?.id ?? `empty-${i}`}
            className={on ? "xmb-store-on" : undefined}
            style={{
              position: "absolute",
              left: LIST.left,
              top: LIST.top + i * LIST.step,
              width: LIST.width,
              height: LIST.rowH,
              zIndex: on ? 1 : undefined,
              visibility: !it && state === "ready" ? "hidden" : undefined,
              background: on ? "linear-gradient(#0f3f7c, #124a90 55%, #1558a6)" : "linear-gradient(rgba(58,126,206,.62), rgba(30,92,176,.55) 45%, rgba(34,104,196,.6))",
              boxShadow: on ? undefined : "inset 0 1.5px 0 rgba(185,218,248,.75), 0 1px 3px rgba(0,16,50,.5)",
            }}
          >
            {it ? (
              <div className="xmb-store-ready">
                <div style={{ position: "absolute", left: 4, top: 3, width: 48, height: 48, background: "rgba(0,20,55,.5)" }}>
                  <FallbackImg srcs={it.square} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />
                </div>
                <div style={{ position: "absolute", left: 62, right: 10, top: 4, whiteSpace: "nowrap" }}>
                  <div style={{ fontSize: 19, lineHeight: "24px", overflow: "hidden", textOverflow: "ellipsis" }}>{it.name}</div>
                  <div style={{ fontSize: 17, lineHeight: "20px", color: "#c4def5" }}>
                    {has(it) ? "In Library" : it.price || it.date}
                    {!has(it) && it.discount > 0 && <span style={{ marginLeft: 9, color: OFF }}>-{it.discount}%</span>}
                  </div>
                </div>
              </div>
            ) : (
              on && <div className="xmb-store-spin" style={{ position: "absolute", left: "50%", top: 15, width: 24, height: 24, marginLeft: -12, background: "none", boxShadow: "none" }} />
            )}
          </div>
        );
      })}
      {(none || state === "failed") && <div style={{ position: "absolute", left: LIST.left, width: LIST.width, top: 390, textAlign: "center", fontSize: 21 }}>{none ? "Nothing was found." : "The store couldn't be searched."}</div>}
      {first > 0 && <MoreArrow up top={239} left={LIST.left + LIST.width / 2} />}
      {first + LIST.rows < items.length && <MoreArrow top={LIST.top + LIST.rows * LIST.step} left={LIST.left + LIST.width / 2} />}
    </StorePage>
  );
}
