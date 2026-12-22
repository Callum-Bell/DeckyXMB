// What's at the top of the Store's pages: its name, where you are in it, and its tools.
import { ReactNode } from "react";
import { cartSummary, useCart } from "../cart";
import { openDownloadList, openRedeem, openSearch } from "../store";
import { Icon } from "./icons";
import { BOLD, TAB_LOOK, TOOL_LOOK } from "./storeParts";

const TOOL = { left: 890, top: 149, width: 43, height: 27, step: 50.6 };

// The small buttons above, and what's drawn on each.
const line = { fill: "none", stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const TOOLS: { id: string; label: string; picture: ReactNode }[] = [
  { id: "search", label: "Search", picture: <path {...line} strokeWidth={3} d="M14 5a6 6 0 1 0 0 12 6 6 0 1 0 0-12M18.5 15.5L24 21" /> },
  { id: "redeem", label: "Redeem a Code", picture: <path {...line} d="M5 7l3-2v8M11.5 6.500c1-2 5-2 5 .5 0 2-5 3.5-5 6h4M18 11.500l3-2 6 7-4.5 5-5-6z" /> },
  { id: "downloads", label: "Download List", picture: <path {...line} d="M6 12v9.500h20V12M10 17.500h12M16 3v10M12 9l4 4 4-4" /> },
  {
    id: "cart",
    label: "Shopping Cart",
    picture: (
      <g>
        <path {...line} d="M5 5h4l4 10.500h11L27 8H10.5" />
        <circle cx="14.5" cy="20.5" r="2" fill="currentColor" />
        <circle cx="22.5" cy="20.5" r="2" fill="currentColor" />
      </g>
    ),
  },
];

export function openTool(tool: number, cart: () => void) {
  const { id } = TOOLS[tool];
  if (id === "search") openSearch();
  else if (id === "redeem") openRedeem();
  else if (id === "downloads") openDownloadList();
  else cart();
}

/** Where you are in the Store, and its tools (`tool`: the one selected, or -1; `blurred`: something's over the page). */
export function Header({ tool, category, blurred }: { tool: number; category?: string; blurred?: boolean }) {
  useCart(); // (how many are in it)
  const inCart = parseInt(cartSummary() ?? "", 10) || 0;
  const tab = { position: "relative", height: TOOL.height, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 8, padding: "0 10px 1px 9px", ...TAB_LOOK } as const;
  return (
    <div className={blurred ? "xmb-store-behind xmb-store-blur" : "xmb-store-behind"} style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", left: 195, top: TOOL.top, display: "flex", gap: 8, fontSize: 18, letterSpacing: "-.02em", whiteSpace: "nowrap" }}>
        <div style={tab}>
          <svg viewBox="0 0 24 20" width={19} height={16}>
            <path d="M12 1L1 11h3v8h5.5v-5h5v5H20v-8h3z" fill="#fff" />
          </svg>
          Store Top
        </div>
        {category && (
          <div style={tab}>
            <PadShape width={20} />
            {category}
          </div>
        )}
      </div>
      {/* (what the one selected is, on a tab above it) */}
      {tool >= 0 && (
        <div style={{ position: "absolute", left: TOOL.left + tool * TOOL.step + TOOL.width / 2, top: TOOL.top - 30, transform: "translateX(-50%)", padding: "0 9px", borderRadius: 4, fontSize: 16, lineHeight: "21px", whiteSpace: "nowrap", background: "linear-gradient(rgba(170,212,248,.6), rgba(110,170,230,.55))", boxShadow: "0 1px 3px rgba(0,16,50,.4)" }}>
          {TOOLS[tool].label}
        </div>
      )}
      {TOOLS.map((t, i) => (
        <div
          key={t.id}
          className={tool === i ? "xmb-store-on" : undefined}
          style={{ position: "absolute", left: TOOL.left + i * TOOL.step, top: TOOL.top, width: TOOL.width, height: TOOL.height, ...TOOL_LOOK }}
        >
          <svg viewBox="0 0 32 25" width={32} height={25} style={{ position: "absolute", left: 5.5, top: 1.5, color: "#cfe6fb" }}>
            {t.picture}
          </svg>
          {t.id === "cart" && inCart > 0 && (
            <span
              style={{
                position: "absolute",
                zIndex: 1,
                right: -7,
                top: -8,
                minWidth: 17,
                boxSizing: "border-box",
                padding: "0 4px",
                borderRadius: 9,
                textAlign: "center",
                fontSize: 12,
                lineHeight: "17px",
                ...BOLD,
                letterSpacing: 0,
                background: "#e2962c",
                color: "#fff",
                textShadow: "0 1px 1px rgba(80,40,0,.6)",
              }}
            >
              {inCart}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

const PAD = "M5 1h3.5l1 1.5h5l1-1.5H19c2.5 1.5 4.2 7 4 11.5-.1 2.7-2.6 3-3.8.8L17.3 10H6.700l-1.9 3.300C3.6 15.5 1.1 15.2 1 12.5.8 8 2.5 2.5 5 1z";
export const PadShape = ({ width }: { width: number }) => (
  <svg viewBox="0 0 24 16" width={width} height={(width * 16) / 24} style={{ flex: "none" }}>
    <path fill="#fff" d={PAD} />
  </svg>
);

/** The Store's name, beside Steam's mark (as the Store has in the XMB). */
export const Wordmark = () => (
  <div style={{ position: "absolute", left: 193, top: 94, display: "flex", alignItems: "flex-end", gap: 9, filter: "drop-shadow(1px 2px 1px rgba(0,20,70,.5))" }}>
    <span
      style={{
        fontSize: 38,
        lineHeight: "44px",
        letterSpacing: "-.045em",
        paddingRight: 3,
        textShadow: "none",
        color: "transparent",
        background: "linear-gradient(#f2fbff 25%, #a9dcff 80%)",
        WebkitBackgroundClip: "text",
        backgroundClip: "text",
      }}
    >
      Steam<span style={{ WebkitTextStroke: "2px #cbeaff", letterSpacing: "-.015em" }}>Store</span>
    </span>
    <div style={{ display: "flex", marginBottom: 2, marginLeft: -5, color: "#d3eeff" }}>
      <Icon plain name="store" size={36} />
    </div>
  </div>
);
