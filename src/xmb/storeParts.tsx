// What the Store's pages share, as the PS3's PlayStation Store drew them, its colours from direct captures of it: its
// lettering, buttons, rows, title and foot, and the blue behind them.
import { CSSProperties, ReactNode, useEffect } from "react";
import { loadMe } from "../friends";
import type { GlyphButton } from "../glyphs";
import didact from "../fonts/didact-gothic.woff2";
import { getSettings } from "../settings";
import { loadDetails, StoreItem } from "../store";
import { FallbackImg, FONT, Glyph } from "./common";
import { Snowfall } from "./Snow";

const ROW_H = 54;
export const ROW_STEP = 61.5;
export const BOLD: CSSProperties = { WebkitTextStroke: "1px" }; // (its lettering comes in one weight)
export const OFF = "#c8ea62"; // what's off a price
export const GLASS = "linear-gradient(rgba(70,110,160,.62), rgba(34,74,128,.6) 45%, rgba(40,92,160,.62))";
export const GLASS_EDGE = "inset 0 1.5px 0 rgba(190,215,240,.6), inset 0 0 3px 1px rgba(120,165,215,.35), 0 1px 3px rgba(0,16,50,.5)";
export const RULE = "rgba(198,222,240,.85)"; // its rules
// the panel that tells of the one selected,
export const ABOUT_LOOK: CSSProperties = {
  borderRadius: 5,
  background: "linear-gradient(#143665 0, #123568 5%, #15407c 28%, #163f77 58%, #174581 78%, #184e96 85%, #1a61c3 91.5%, #1b6cd9 98%, #1a63c6 100%)",
  boxShadow: "inset 0 2px 1px rgba(120,165,210,.45), inset 2px 0 3px rgba(5,30,66,.6), inset -2px -1px 3px rgba(5,34,74,.55), 0 1px 3px rgba(0,16,50,.5)",
};
// and those with lists in
export const PANEL_LOOK: CSSProperties = {
  borderRadius: 8,
  background: "linear-gradient(#143458 0, #0f2c4f 12%, #102b4d 60%, #123056 78%, #17427c 90%, #1b4f94 100%)",
  boxShadow: "inset 0 2px 0 rgba(150,185,215,.75), inset 0 0 7px 1px rgba(90,135,180,.45), 0 0 12px rgba(0,18,50,.55)",
};

// The Store's lettering is its own, not the XMB's: Didact Gothic is close to it (its letters' shapes and widths, beside a
// photo of it), but thinner, so it's drawn with a line round it; its kerning widens some spaces. (What it hasn't got is in the XMB's.)
// What's selected has a bright line round it, its light falling outside and in.
const STORE_CSS = `
@font-face { font-family: "XMB Store"; src: url(${didact}) format("woff2"); }
.xmb-store { font-family: "XMB Store", ${FONT}; font-weight: 400; -webkit-text-stroke: .5px; letter-spacing: -.03em; font-kerning: none; color: #e9f2fa; text-shadow: 1px 2px 2px rgba(0,12,35,.75); }
.xmb-store-behind { transform-origin: 905px 400px; filter: blur(0); transition: transform 190ms cubic-bezier(.15,.75,.25,1), filter 150ms cubic-bezier(.15,.75,.25,1); will-change: transform, filter; }
.xmb-store-blur { filter: blur(5px); }
.xmb-store-back { transform: scale(.925); }
.xmb-store-come-in { animation: xmbStoreComeIn 420ms cubic-bezier(.2,.65,.3,1) 140ms backwards, xmbStoreFade 190ms linear 140ms backwards; }
.xmb-store-come-back { animation: xmbStoreComeBack 420ms cubic-bezier(.2,.65,.3,1) 110ms backwards, xmbStoreFade 210ms linear 110ms backwards; }
.xmb-store-come-same { animation: xmbStoreFade 180ms linear backwards; }
.xmb-store-come-in.xmb-store-come-soft { animation: xmbStoreComeSoft 420ms cubic-bezier(.2,.65,.3,1) 140ms backwards, xmbStoreFade 190ms linear 140ms backwards; }
.xmb-store-back-page { will-change: opacity; animation: xmbStoreFade 210ms linear 110ms both; } /* (with a box over it: each kept as its own layer. Let go of at the end, as the others are, they were drawn again, seen on the Deck as a flash) */
.xmb-store-back-box { will-change: transform, opacity; animation: xmbStoreBackBox 420ms cubic-bezier(.2,.65,.3,1) 110ms both, xmbStoreFade 210ms linear 110ms both; }
@keyframes xmbStoreBackBox { from { transform: scale(1.14); } to { transform: none; } }
.xmb-store-away { transform-origin: 640px 400px; will-change: transform, filter; animation: xmbStoreAway 260ms cubic-bezier(.2,.65,.3,1) both; }
.xmb-store-near { transform-origin: 640px 400px; will-change: transform, filter; animation: xmbStoreNear 220ms cubic-bezier(.2,.65,.3,1) both; }
@keyframes xmbStoreAway { to { transform: scale(.93); filter: blur(5px); } }
@keyframes xmbStoreNear { from { transform: scale(.93); filter: blur(5px); } to { transform: none; filter: none; } }
.xmb-store-search-in { animation: xmbStoreFade 220ms ease-out 50ms both; }
.xmb-store-search-out { pointer-events: none; transform-origin: 640px 390px; animation: xmbStoreSearchOut 250ms ease-in both; }
@keyframes xmbStoreSearchOut { to { transform: scale(1.1); opacity: 0; } }
.xmb-store-cursor { display: inline-block; width: 2px; height: 19px; margin: 0 -1px; vertical-align: -4px; background: #fff; animation: xmbStoreCursor 1s steps(1) infinite; }
@keyframes xmbStoreCursor { 50% { opacity: 0; } }
.xmb-store-turn-on { animation: xmbStoreTurnOn 260ms cubic-bezier(.2,.65,.3,1) backwards; }
.xmb-store-turn-back { animation: xmbStoreTurnBack 260ms cubic-bezier(.2,.65,.3,1) backwards; }
@keyframes xmbStoreTurnOn { from { transform: translateX(46px); opacity: 0; } }
@keyframes xmbStoreTurnBack { from { transform: translateX(-46px); opacity: 0; } }
.xmb-store-ready { animation: xmbStoreFade 130ms linear backwards; }
.xmb-store-gone-in { pointer-events: none; animation: xmbStoreGoneIn 260ms ease-in both, xmbStoreFade 190ms ease-in reverse both; }
.xmb-store-gone-back { pointer-events: none; animation: xmbStoreGoneBack 240ms ease-in both, xmbStoreFade 190ms ease-in reverse both; }
.xmb-store-fade-in { animation: xmbStoreFade 130ms linear 190ms backwards; }
.xmb-store-fade-out { animation: xmbStoreFade 160ms linear 40ms reverse both; }
@keyframes xmbStoreComeIn { from { transform: scale(.88); } }
@keyframes xmbStoreComeSoft { from { transform: scale(.88); filter: blur(6px); } }
@keyframes xmbStoreComeBack { from { transform: scale(1.14); } }
@keyframes xmbStoreGoneIn { to { transform: scale(1.13); } }
@keyframes xmbStoreGoneBack { to { transform: scale(.88); } }
@keyframes xmbStoreFade { from { opacity: 0; } }
.xmb-store-preview-in { transform-origin: 640px 399px; animation: xmbStorePreviewIn 150ms cubic-bezier(.2,.65,.3,1) both; }
@keyframes xmbStorePreviewIn { from { transform: scale(.88); opacity: 0; } to { transform: none; } }
.xmb-store-preview-out { pointer-events: none; transform-origin: 640px 399px; animation: xmbStorePreviewOut 250ms ease-in both; }
@keyframes xmbStorePreviewOut { 15% { opacity: 1; filter: blur(4px); } to { transform: scale(.86); opacity: 0; filter: blur(5px); } }
.xmb-store-spin { width: 30px; height: 30px; box-sizing: border-box; border-radius: 50%; border: 3.5px solid rgba(190,215,245,.25); border-top-color: #dcebfa; background: rgba(0,8,30,.6); box-shadow: 0 0 0 8px rgba(0,8,30,.6); animation: xmbStoreSpin .9s linear infinite; }
@keyframes xmbStoreSpin { to { transform: rotate(360deg); } }
.xmb-store-slide { transition: transform 190ms cubic-bezier(.15,.75,.25,1); }
.xmb-store-next { animation: xmbStoreNext 1.5s linear infinite; will-change: transform, opacity; }
@keyframes xmbStoreNext { 0% { transform: translateX(-5px); opacity: 0; } 35% { opacity: 1; } 65% { opacity: 1; } 100% { transform: translateX(5px); opacity: 0; } } /* (gone at both ends, so it never jumps) */
.xmb-store-prev { animation: xmbStorePrev 1.5s linear infinite; will-change: transform, opacity; }
@keyframes xmbStorePrev { 0% { transform: translateX(5px); opacity: 0; } 35% { opacity: 1; } 65% { opacity: 1; } 100% { transform: translateX(-5px); opacity: 0; } }
.xmb-store-thumb-pop { animation: xmbStoreThumbPop 210ms cubic-bezier(.2,.7,.3,1) backwards; }
@keyframes xmbStoreThumbPop { from { transform: scale(.55); opacity: 0; } 40% { opacity: 1; } }
.xmb-store-thumb-gone { animation: xmbStoreThumbGone 130ms ease-in both; }
@keyframes xmbStoreThumbGone { to { transform: scale(.55); opacity: 0; } }
.xmb-store-tile { transition: transform 230ms ease-out; }
.xmb-store-tile-on { transform: translateY(-6px) scale(1.065); transition: none; animation: xmbStoreSpring 250ms both; }
@keyframes xmbStoreSpring { /* (up, a little too far, and back) */
  0% { transform: none; animation-timing-function: cubic-bezier(.2,.6,.4,1); }
  42% { transform: translateY(-7.8px) scale(1.085); animation-timing-function: ease-in-out; }
  100% { transform: translateY(-6px) scale(1.065); }
}
.xmb-store-wide-on { transform: scale(1.05); transition: none; animation: xmbStoreWide 250ms both; }
@keyframes xmbStoreWide { 0% { transform: none; animation-timing-function: cubic-bezier(.2,.6,.4,1); } 42% { transform: scale(1.075); animation-timing-function: ease-in-out; } 100% { transform: scale(1.05); } }
.xmb-store-frame, .xmb-store-frame-lit { position: absolute; inset: -6px; border-radius: 9px; box-sizing: border-box; }
.xmb-store-frame { background: #1583e6; box-shadow: 0 0 3px 1px rgba(30,140,240,.8), 0 0 16px 5px rgba(8,120,240,.4); animation: xmbStoreFrame 90ms ease-out; }
.xmb-store-frame-lit { inset: 0; background: linear-gradient(#35dcff, #12c4ff 50%, #22d2ff); box-shadow: 0 0 5px 2px #18b8ff, 0 0 32px 14px rgba(8,150,255,.75); animation: xmbStoreLit 1650ms ease-in-out infinite; will-change: opacity; }
@keyframes xmbStoreFrame { from { opacity: 0; } }
@keyframes xmbStoreLit { 0%,100% { opacity: .12; } 50% { opacity: 1; } }
.xmb-store-on::before, .xmb-store-on::after { content: ""; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; }
.xmb-store-on::after { box-shadow: 0 0 0 3px #22c2ff, 0 0 5px 4px #138cf5, 0 0 15px 7px rgba(0,126,240,.7), inset 0 0 7px 1px rgba(20,136,255,.95); }
.xmb-store-on::before { z-index: 1; opacity: 0; will-change: opacity; box-shadow: 0 0 0 3px #62d8ff, 0 0 6px 5px #1e9cff, 0 0 19px 9px rgba(0,140,255,.4), inset 0 0 9px 2px rgba(50,160,255,1); animation: xmbStoreGlow 1.6s ease-in-out infinite; } /* (a brighter one that comes and goes over it: the light itself changing would be drawn again every frame) */
@keyframes xmbStoreGlow { 50% { opacity: 1; } }
`;

/** Small dark glass, lit from below: the Store's tabs and tools. */
export const TOOL_LOOK: CSSProperties = {
  borderRadius: 5,
  background: "linear-gradient(rgba(150,195,240,.5), rgba(150,195,240,.5)) 50% 2px / calc(100% - 12px) 1.5px no-repeat, linear-gradient(rgba(22,66,120,.85), rgba(26,92,170,.8) 55%, rgba(30,130,240,.85))",
  boxShadow: "inset 0 0 3px 1px rgba(4,36,84,.65), 0 1px 1px rgba(90,160,240,.25)",
};
export const TAB_LOOK: CSSProperties = {
  borderRadius: 5,
  background: "linear-gradient(rgba(14,50,96,.9), rgba(20,74,136,.8) 60%, rgba(28,104,190,.8))",
  boxShadow: "inset 0 1px 3px 1px rgba(3,24,60,.7), 0 1px 1px rgba(90,160,240,.2)",
};

/** The panels' buttons: solid, a bright line along the top (`orange`: the one to buy with). */
export const Button = ({ on, off, orange, left, top, width, children }: { on: boolean; off?: boolean; orange?: boolean; left: number; top: number; width: number; children: ReactNode }) => (
  <div
    className={on ? "xmb-store-on" : undefined}
    style={{
      position: "absolute",
      left,
      top,
      width,
      height: 27,
      lineHeight: "26px",
      textAlign: "center",
      fontSize: typeof children === "string" && children.length > 18 ? 16 : 18, // (a long one has to fit)
      whiteSpace: "nowrap",
      letterSpacing: "-.02em",
      borderRadius: 3,
      opacity: off ? 0.45 : 1,
      color: "#dcebf5",
      background: orange
        ? "linear-gradient(#ffe2a4 0, #ffd98f 1.5px, #f3b04a 3px, #eda63b 6px, #eba437 76%, #e39a2c 88%, #bd7a1c 100%)"
        : "linear-gradient(#4fcbdc 0, #4ac4d7 1.5px, #108fb4 3px, #177fb6 5px, #187db2 76%, #1778ae 88%, #126a97 100%)",
      boxShadow: "0 1px 2px 1px rgba(0,24,46,.6)",
    }}
  >
    {children}
  </div>
);

/** The front page's: glass, over the blue behind; a line of light along the top, brighter to the right. `lit`: the floor's light in it. */
export const GlassButton = ({ on, lit, style, children }: { on: boolean; lit?: boolean; style: CSSProperties; children: ReactNode }) => (
  <div
    className={on ? "xmb-store-on" : undefined}
    style={{
      position: "absolute",
      boxSizing: "border-box",
      borderRadius: on ? 3 : 2,
      zIndex: on ? 1 : undefined,
      color: "#d3e6ff",
      background: [
        ...(on
          ? []
          : [
              "radial-gradient(ellipse 9px 1.5px at calc(100% - 5px) 1px, #fff, rgba(200,228,255,0))",
              "linear-gradient(90deg, rgba(150,200,255,.1), rgba(150,200,255,.38) 60%, rgba(190,222,255,.75)) 0 0 / 100% 1.5px no-repeat",
            ]),
        ...(lit ? ["linear-gradient(rgba(12,120,255,0) 10%, rgba(12,128,255,.55) 45%, rgba(14,140,255,.95))"] : []),
        "linear-gradient(90deg, rgba(0,40,110,.28), rgba(0,40,110,0) 5%, rgba(0,40,110,0) 96%, rgba(0,40,110,.25))",
        "linear-gradient(rgba(34,116,226,.42), rgba(28,112,232,.36) 45%, rgba(32,124,246,.44))",
      ].join(),
      boxShadow: "1px 2px 2px rgba(0,26,84,.6), inset 0 -1px 0 rgba(70,150,255,.25)",
      ...style,
    }}
  >
    {children}
  </div>
);

// What a rating warns of, as the pictures beside the PS3's: white on a dark tile.
const line = { fill: "none", stroke: "#fff", strokeWidth: 3, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
const letters = (text: string, size: number, y = 24) => (
  <text x="20" y={y} textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="900" fontSize={size} fill="#fff">
    {text}
  </text>
);
const WARNINGS: [RegExp, ReactNode][] = [
  [
    /violen|blood|gore/i,
    <g fill="#fff">
      <path d="M9 17c0-3 2-4 4-4 1-3 5-3 6-1 2-2 5-1 6 1 2-1 5 0 5 3l1 6c0 6-4 10-9 10l-6-1c-5-1-7-5-7-9z" />
      <path d="M13 13v8M19 12v9M25 13v8M10 24h11" stroke="#26292d" strokeWidth="2" fill="none" />
      <path d="M5 6l5 4M33 5l-4 5M37 13l-5 2" stroke="#fff" strokeWidth="2.4" />
    </g>,
  ],
  [
    /language|profan/i,
    <g>
      <path d="M20 7c9 0 15 4.600 15 11s-6 11-15 11c-1.500 0-3-.1-4.400-.4L8 34l2-7.200C7 24.800 5 21.700 5 18 5 11.600 11 7 20 7z" fill="#fff" />
      <text x="20" y="23" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="900" fontSize="14" fill="#26292d">
        @*!
      </text>
    </g>,
  ],
  [/drug|alcohol|tobacco/i, <path {...line} d="M7 33l7-7M12 22l6 6M14 24L25 13l6 6-11 11zM28 16l5-5M29 7l5 5M19 19l4 4" />],
  [/fear|horror|scar/i, <path {...line} d="M20 9v4M14 20a6 7 0 1 0 12 0 6 7 0 1 0-12 0M14 17L8 11M26 17l6-6M14 21H6M26 21h8M15 25l-6 6M25 25l6 6" />],
  [/gambl/i, <g><rect x="8" y="8" width="24" height="24" rx="4" fill="#fff" />{[[14, 14], [26, 14], [20, 20], [14, 26], [26, 26]].map(([x, y]) => <circle key={`${x},${y}`} cx={x} cy={y} r="2.600" fill="#26292d" />)}</g>],
  [/sex|nud/i, <path {...line} d="M10 17a6 6 0 1 0 12 0 6 6 0 1 0-12 0M16 23v11M11 29h10M21 13l9-7M23 6h7v7" />],
  [/purchase/i, letters("£€$", 15, 25)],
  [/online|interact/i, letters("ONLINE", 9, 23)],
];
const warnings = (of: string[]) => WARNINGS.filter(([re]) => of.some((d) => re.test(d))).slice(0, 4);

const tile: CSSProperties = { width: 35, height: 35, border: "1px solid rgba(215,235,245,.55)", boxSizing: "border-box", background: "repeating-linear-gradient(45deg, #26292d 0 2px, #33373c 2px 4px)", display: "block" };

export const Warnings = ({ of }: { of: string[] }) => (
  <>
    {warnings(of).map(([re, picture]) => (
      <svg key={String(re)} viewBox="0 0 40 40" style={tile}>
        {picture}
      </svg>
    ))}
  </>
);

interface RowProps {
  item: { id: string; name: string; by: string; rating: { image: string; warns: string[] } | null };
  art: string[];
  n: number;
  on: boolean;
  top: number;
  width: number;
  price: string;
  note?: string; // under it: what's off it,
  noteDate?: boolean; // or when it's out
}

/** A game in a panel's list. */
export function ItemRow({ item, art, n, on, top, width, price, note, noteDate }: RowProps) {
  return (
    <div
      className={on ? "xmb-store-on" : undefined}
      style={{
        position: "absolute",
        left: 0,
        top,
        width,
        height: ROW_H,
        display: "flex",
        zIndex: on ? 1 : undefined,
        background: on ? "linear-gradient(#1f7ba6, #14658c 50%, #1a7099)" : "linear-gradient(#2a708f, #17648a 12%, #135f86 60%, #1a6a90)",
      }}
    >
      <span style={{ width: 44, paddingTop: 13, textAlign: "center", fontSize: 18, opacity: 0.9 }}>{n}</span>
      <div style={{ marginTop: 5, width: 44, height: 44, flex: "none", background: "rgba(0,20,45,.5)", boxShadow: "1px 1px 3px rgba(0,12,35,.6)" }}>
        <FallbackImg srcs={art} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />
      </div>
      <div style={{ flex: 1, minWidth: 0, margin: "4px 14px 0 18px", whiteSpace: "nowrap" }}>
        <div style={{ fontSize: 22, lineHeight: "25px", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</div>
        <div style={{ fontSize: 19, lineHeight: "21px", overflow: "hidden", textOverflow: "ellipsis" }}>{item.by}</div>
      </div>
      {item.rating && (
        <div style={{ display: "flex", gap: 5, marginTop: 5, flex: "none" }}>
          <FallbackImg srcs={[item.rating.image]} style={{ height: 45, display: "block" }} />
          <Warnings of={item.rating.warns} />
        </div>
      )}
      <div style={{ minWidth: 92, marginLeft: 12, paddingRight: 8, textAlign: "right", whiteSpace: "nowrap", flex: "none" }}>
        <div style={{ marginTop: note ? 5 : 14, fontSize: 20, lineHeight: "24px" }}>{price}</div>
        {note && <div style={{ fontSize: 15, lineHeight: "18px", color: noteDate ? "#a9cbe2" : "#b9dc5a" }}>{note}</div>}
      </div>
    </div>
  );
}

/** How a game plays on the Deck, as Steam marks it: ticked (Verified), an i (Playable), or barred. */
export const DeckMark = ({ deck, size = 17 }: { deck: number; size?: number }) => (
  <svg viewBox="0 0 20 20" width={size} height={size} style={{ verticalAlign: -size * 0.16, marginRight: 6 }}>
    <circle cx="10" cy="10" r="9" fill={["", "#8d99a6", "#e8b32c", "#5bb63a"][deck]} />
    <path d={["", "M6 6l8 8M14 6l-8 8", "M10 9v5.500M10 5.500v.2", "M5.500 10.300l3.200 3.200 6-6.600"][deck]} fill="none" stroke="#fff" strokeWidth="2.400" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

/** What a price was before what's off it, struck through. */
export const Was = ({ children }: { children: string }) => <span style={{ textDecoration: "line-through", textDecorationThickness: 1.5, color: "#a9c4de" }}>{children}</span>;

/** Where the selection is among how many. */
export const Count = ({ left, top, width, children }: { left: number; top: number; width: number; children: ReactNode }) => (
  <div style={{ position: "absolute", left, top, width, height: 18, textAlign: "center", fontSize: 15, lineHeight: "18px", letterSpacing: 0, borderRadius: 2, background: "linear-gradient(#2c6da6, #1e64af 25%, #1f6bbd 60%, #1e76d5)" }}>
    {children}
  </div>
);

/** A button of the controller's that isn't one of the four: its name. */
export const Pad = ({ children }: { children: string }) => (
  <span style={{ minWidth: 26, height: 19, boxSizing: "border-box", padding: "0 5px", textAlign: "center", borderRadius: 5, fontSize: 13, lineHeight: "18px", ...BOLD, letterSpacing: 0, background: "linear-gradient(rgba(190,216,245,.08), rgba(190,216,245,.3))", boxShadow: "inset 0 0 0 1.5px rgba(205,222,240,.75)" }}>
    {children}
  </span>
);

export const AHEAD_MS = 300;
/** Reads what the page of the game selected will have, once it's been stayed on: there already when it's opened. */
export function useAhead(item: StoreItem | undefined) {
  useEffect(() => {
    if (!item) return;
    const t = setTimeout(() => void loadDetails(item), AHEAD_MS);
    return () => clearTimeout(t);
  }, [item?.id]);
}

/** The first shown of a list's rows: the one that was, or as near it as has the one selected (`row`) among them. */
export const firstOf = (row: number, shown: number, was: number) => Math.max(0, Math.min(row, Math.max(was, row - shown + 1)));

/** That a list goes on, above or below what's shown. */
export const MoreArrow = ({ up, top, left = "50%" }: { up?: boolean; top: number; left?: number | string }) => (
  <div
    style={{
      position: "absolute",
      left,
      top,
      marginLeft: -7,
      borderLeft: "7px solid transparent",
      borderRight: "7px solid transparent",
      [up ? "borderBottom" : "borderTop"]: `7px solid ${RULE}`,
    }}
  />
);

/** A button of the controller's as the Store drew them, a glass disc (or as Steam's, with its own symbols chosen). */
export function StoreGlyph({ b }: { b: GlyphButton }) {
  if (getSettings().controllerGlyphs === "steam") return <Glyph b={b} size={22} />;
  const shape = { "face-rt": "M13 7.5a5.5 5.5 0 1 0 0 11 5.5 5.5 0 1 0 0-11z", "face-dn": "M8.5 8.5l9 9M17.5 8.5l-9 9", "face-up": "M13 7l6 10.5H7z", "face-lf": "M8 8h10v10H8z" }[b as string];
  return (
    <span
      style={{
        width: 21,
        height: 21,
        borderRadius: "50%",
        background: "linear-gradient(rgba(225,238,250,.62), rgba(200,222,245,.2) 38%, rgba(150,190,235,.12) 62%, rgba(190,216,245,.42))",
        boxShadow: "inset 0 0 0 1px rgba(205,224,245,.5), 1px 2px 2px rgba(0,16,50,.4)",
      }}
    >
      <svg viewBox="0 0 26 26" width={21} height={21} style={{ display: "block" }}>
        <path d={shape} fill="none" stroke="#eef4fa" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export const StoreTitle = ({ children }: { children: ReactNode }) => (
  <div style={{ position: "absolute", left: 194, top: 109, fontSize: 31, lineHeight: "38px", letterSpacing: "-.045em" }}>{children}</div>
);

export type StoreHint = [GlyphButton, string];

/** A picture as a raised tile, its top and left edges catching the light: a game's art, or your avatar. */
export function Raised({ size, children }: { size: number; children: ReactNode }) {
  const edge = Math.max(1.5, size / 60);
  return (
    <div
      style={{
        position: "relative",
        flex: "none",
        width: size,
        height: size,
        borderRadius: size * 0.055,
        overflow: "hidden",
        background: "#12305c",
        boxShadow: `0 ${edge}px 0 rgba(3,18,48,.85), ${edge}px ${edge * 2}px ${edge * 3}px rgba(0,12,44,.6)`,
      }}
    >
      {children}
      <div
        style={{
          position: "absolute",
          inset: 0,
          borderRadius: "inherit",
          background: "linear-gradient(rgba(255,255,255,.2), rgba(255,255,255,.04) 14%, rgba(255,255,255,0) 40%, rgba(0,8,30,0) 78%, rgba(0,8,30,.24))",
          boxShadow: `inset 0 ${edge}px 0 rgba(226,236,250,.8), inset ${edge * 0.8}px 0 0 rgba(212,226,246,.5), inset ${-edge}px 0 ${edge}px rgba(0,8,30,.5), inset 0 ${-edge * 1.3}px ${edge}px rgba(0,8,30,.55)`,
        }}
      />
    </div>
  );
}

/** At the foot of the Store's pages: what the buttons do, and the way to Steam's legal pages; */
export function FooterHints({ hints }: { hints: StoreHint[] }) {
  return (
    <>
      <div style={{ position: "absolute", left: 193, top: 645, display: "flex", gap: 27, fontSize: 20, lineHeight: "24px", whiteSpace: "nowrap" }}>
        {hints.map(([b, label]) => (
          <div key={b} style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <StoreGlyph b={b} />
            {label}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 193, top: 676, display: "flex", alignItems: "center", gap: 15, fontSize: 15, lineHeight: "14px" }}>
        <span
          style={{
            width: 63,
            height: 19,
            boxSizing: "border-box",
            textAlign: "center",
            borderRadius: 10,
            fontSize: 12,
            lineHeight: "18px",
            ...BOLD,
            letterSpacing: 0.3,
            background: "linear-gradient(rgba(190,216,245,.05), rgba(190,216,245,.28))",
            boxShadow: "inset 0 0 0 1.5px rgba(205,222,240,.75), 1px 2px 2px rgba(0,16,50,.35)",
          }}
        >
          SELECT
        </span>
        <span>
          Steam Support / Privacy Policy
          <br />
          Subscriber Agreement
        </span>
      </div>
    </>
  );
}
/** and who's signed in. */
export function FooterMe() {
  const me = loadMe();
  return (
    <>
      {me && (
        <div style={{ position: "absolute", left: 909, top: 633, display: "flex", alignItems: "center", gap: 18, fontSize: 18, whiteSpace: "nowrap" }}>
          <Raised size={46}>
            <img src={me.avatarFull || me.avatar} width={46} height={46} style={{ display: "block", objectFit: "cover" }} />
          </Raised>
          {me.name}
        </div>
      )}
    </>
  );
}

/** The PlayStation Store's backdrop, over the whole screen: deep blue, a light falling on it from above on the right, its floor lit. (The pages' style is
 * here, once for all of them: with each page's own, their lettering was read again at every change of page.) */
export const StoreBackdrop = () => (
  <>
    <style>{STORE_CSS}</style>
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: [
          "radial-gradient(ellipse 34% 5% at 82% 76.5%, rgba(0,208,232,.8), rgba(0,180,240,.4) 50%, rgba(0,140,250,0))",
          "radial-gradient(ellipse 72% 26% at 80% 88%, rgba(0,118,245,.8), rgba(0,112,240,.5) 55%, rgba(0,100,225,0))",
          "radial-gradient(ellipse 56% 72% at 70% -6%, rgba(0,136,255,.98), rgba(0,116,238,.68) 42%, rgba(0,95,210,.28) 75%, rgba(0,80,190,0))",
          "linear-gradient(#003a7d 0, #003674 38%, #00316b 56%, #002f67 64%, #00326c 69%, #003c82 73%, #00479a 80%, #004ba2 88%, #004aa0 100%)",
        ].join(),
      }}
    />
    <Snowfall />
  </>
);
