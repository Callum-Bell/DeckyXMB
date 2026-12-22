// The frame of the Store's pages, and how one gives way to another (from a video of the PS3's). Going further in, the page
// goes at once, its tabs and tools coming on towards you as they fade, and the next grows into place from behind them; going
// back, they draw away and the page before settles from in front. The Store's name and yours stay where they are.
import { ReactNode, useEffect, useRef, useState } from "react";
import { useStorePlace } from "../store";
import { Header, Wordmark } from "./storeHeader";
import { FooterHints, FooterMe, StoreHint, StoreTitle } from "./storeParts";

// How far in each page is: a category's past the front, each game's page past what it was opened from, the cart past them all.
export const DEPTH = { front: 0, genres: 0.5, category: 1, game: 2, cart: 1000 };

interface Frame {
  depth: number;
  title?: string; // in place of the Store's name (it has no tabs or tools then)
  tool?: number; // the one selected, or -1
  category?: string;
  blurred?: boolean; // something's over the page
  hints: StoreHint[];
}
type Way = "in" | "back" | "same";

let last: { frame: Frame; up: boolean } | null = null; // the page shown last, and whether it still is
/** The Store's been left: its next page isn't come to from the last one. */
export const forgetStorePage = () => void (last = null);

export function StorePage({ children, over, overGoing, ...frame }: Frame & { children: ReactNode; over?: ReactNode; overGoing?: boolean }) {
  // (worked out as it's put up, while the last one's still there)
  const [{ from, way }] = useState((): { from: Frame | null; way: Way } => {
    if (!last) return { from: null, way: "in" };
    const way = frame.depth > last.frame.depth ? "in" : frame.depth < last.frame.depth ? "back" : "same";
    return { from: last.up && way !== "same" ? last.frame : null, way };
  });
  const [me] = useState(() => ({ frame: frame as Frame, up: true }));
  me.frame = frame;
  useEffect(() => {
    last = me;
    me.up = true;
    return () => void (me.up = false);
  }, [me]);

  const [cameWith] = useState(!!over); // (what's over the page came with it, so it moves with it)
  // The search over it: it steps back and blurs, and comes near again after.
  const { search } = useStorePlace();
  const searching = !!search && !search.leaving;
  const searched = useRef(false);
  if (searching) searched.current = true;
  const top = (f: Frame, tool: number) => !f.title && <Header tool={tool} category={f.category} blurred={f.blurred} />;
  const renamed = !!from && from.title !== frame.title;
  return (
    <div className="xmb-store" style={{ position: "absolute", inset: 0 }}>
      <Name title={frame.title} fade={renamed || !from ? "xmb-store-fade-in" : undefined} />
      {from && (
        <>
          {renamed && <Name title={from.title} fade="xmb-store-fade-out" />}
          <div className={`xmb-store-gone-${way}`} style={{ position: "absolute", inset: 0 }}>
            {top(from, -1)}
          </div>
          <div className="xmb-store-fade-out">
            <FooterHints hints={from.hints} />
          </div>
        </>
      )}
      <div className={cameWith && way === "back" ? "xmb-store-back-page" : `xmb-store-come-${way}${from?.blurred ? " xmb-store-come-soft" : ""}`} style={{ position: "absolute", inset: 0 }}>
        <div className={searching ? "xmb-store-away" : searched.current ? "xmb-store-near" : undefined} style={{ position: "absolute", inset: 0 }}>
          {top(frame, frame.tool ?? -1)}
          {children}
        </div>
      </div>
      {(!over || overGoing) && !searching && (
        <div className={from || overGoing ? "xmb-store-fade-in" : undefined}>
          <FooterHints hints={frame.hints} />
        </div>
      )}
      <FooterMe />
      <div className={!cameWith ? undefined : way === "back" ? "xmb-store-back-box" : `xmb-store-come-${way}`} style={{ position: "absolute", inset: 0, pointerEvents: over ? undefined : "none" }}>
        {over}
      </div>
    </div>
  );
}

const Name = ({ title, fade }: { title?: string; fade?: string }) => <div className={fade}>{title ? <StoreTitle>{title}</StoreTitle> : <Wordmark />}</div>;
