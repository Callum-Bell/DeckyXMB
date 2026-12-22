// The Store's search, as the PS3's PlayStation Store had it (measured from a video of it): a pane of glass over the page, which
// steps back and blurs, with what kind of thing to look for, the words, and the way on. The words are typed on Steam's own
// keyboard, where Enter searches at once.
import { GamepadButton } from "@decky/ui";
import { ReactNode, useEffect, useRef, useState } from "react";
import { openKeyboard, typeInto } from "../keyboard";
import { playSound } from "../sound";
import { keepStorePlace, SEARCH_KINDS, Shown, storePlace, useStorePlace } from "../store";
import { consume } from "./common";
import type { MenuInput } from "./GameMenu";
import { Button, GLASS_EDGE, StoreGlyph } from "./storeParts";

const BOX = { left: 280, top: 209, width: 736, height: 358 };
const FIELD = { left: 213, width: 296, height: 28 }; // (in the box)
const KIND_TOP = 128;
const WORDS_TOP = 168;
const GO = { left: 251, top: 274, width: 221 };
const LIFT = 45; // while the keyboard's up, clear of it (below the Store's name)
const LONGEST = 80;
const LEAVE_MS = 260; // (.xmb-store-search-out)

interface Props {
  input: { current: MenuInput | undefined };
  start: { text: string; kind: number };
  leaving: boolean; // searched: fading, the results' page has the controller
  search: (text: string, kind: number) => void;
  close: () => void;
}

export function SearchBox({ input, start, leaving, search, close }: Props) {
  const [at, setAt] = useState<"kind" | "words" | "go">("words");
  const [kind, setKind] = useState(start.kind);
  const [choosing, setChoosing] = useState<number | null>(null); // the kinds listed, and the one selected
  const [words, setWords] = useState({ text: start.text, at: [...start.text].length });
  const [typing, setTyping] = useState(false);
  const now = useRef(words); // (keys can come quicker than it's drawn)
  const root = useRef<HTMLDivElement>(null);
  const hide = useRef<(() => void) | null>(null);
  useEffect(() => () => hide.current?.(), []);
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(close, LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  const typed = (key: string) => {
    now.current = typeInto(now.current, key, LONGEST);
    setWords(now.current);
  };
  const go = () => {
    const text = now.current.text.trim();
    if (!text) return playSound("error");
    hide.current?.();
    hide.current = null;
    setTyping(false);
    playSound("open");
    search(text, kind);
  };
  const type = () => {
    if (hide.current) return;
    playSound("open");
    hide.current = openKeyboard({
      typed,
      enter: go,
      enterLabel: "Search",
      closed: () => {
        hide.current = null;
        setTyping(false);
      },
    });
    setTyping(!!hide.current);
  };

  // (a keyboard that's plugged in types into it too)
  useEffect(() => {
    const win = root.current?.ownerDocument.defaultView;
    if (!win || at !== "words" || leaving || choosing !== null) return;
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || ([...e.key].length > 1 && e.key !== "Backspace" && e.key !== "Delete")) return;
      e.preventDefault();
      typed(e.key);
    };
    win.addEventListener("keydown", key);
    return () => win.removeEventListener("keydown", key);
  }, [at, leaving, choosing !== null]);

  const move = (to: typeof at) => {
    if (to === at) return;
    setAt(to);
    playSound("move");
  };
  if (!leaving)
    input.current = {
      dir: (e) => {
        consume(e);
        const b = e.detail?.button;
        const by = b === GamepadButton.DIR_UP ? -1 : b === GamepadButton.DIR_DOWN ? 1 : 0;
        if (!by) return;
        if (choosing === null) return move((["kind", "words", "go"] as const)[Math.max(0, Math.min(2, ["kind", "words", "go"].indexOf(at) + by))]);
        const next = Math.max(0, Math.min(SEARCH_KINDS.length - 1, choosing + by));
        if (next === choosing) return;
        setChoosing(next);
        playSound("move");
      },
      ok: (e) => {
        consume(e);
        if (choosing !== null) {
          playSound("open");
          setKind(choosing);
          setChoosing(null);
        } else if (at === "words") type();
        else if (at === "go") go();
        else {
          playSound("open");
          setChoosing(kind);
        }
      },
      back: (e) => {
        consume(e);
        playSound("back");
        if (choosing !== null) setChoosing(null);
        else close();
      },
    };

  const field = { position: "absolute", left: FIELD.left, width: FIELD.width, height: FIELD.height, boxSizing: "border-box", borderRadius: 5, border: "2px solid rgba(214,232,248,.8)", padding: "0 6px", fontSize: 19, lineHeight: "24px", whiteSpace: "nowrap", overflow: "hidden" } as const;
  const glow = (on: boolean, top: number, height = FIELD.height) => on && <div className="xmb-store-on" style={{ position: "absolute", left: FIELD.left, top, width: FIELD.width, height, borderRadius: 5, zIndex: 1, pointerEvents: "none" }} />;
  const chars = [...words.text];
  return (
    <div ref={root} className={`xmb-store ${leaving ? "xmb-store-search-out" : "xmb-store-search-in"}`} style={{ position: "absolute", inset: 0 }}>
      <div
        style={{
          position: "absolute",
          ...BOX,
          borderRadius: 4,
          background: "linear-gradient(rgba(58,104,166,.62), rgba(48,100,172,.55) 60%, rgba(58,124,204,.6))",
          boxShadow: GLASS_EDGE,
          transform: typing ? `translateY(${-LIFT}px)` : undefined,
          transition: "transform 200ms cubic-bezier(.2,.7,.3,1)",
        }}
      >
        <div style={{ ...field, top: KIND_TOP }}>
          {SEARCH_KINDS[kind].label}
          <svg viewBox="0 0 20 20" width={20} height={20} style={{ position: "absolute", right: 3, top: 2 }}>
            <circle cx="10" cy="10" r="9" fill="#eef6fd" />
            <path d="M5.500 7.500h9L10 14z" fill="#2f74b8" />
          </svg>
        </div>
        {glow(at === "kind" && choosing === null, KIND_TOP)}
        {/* (the end by the cursor's what's seen, if it's too long) */}
        <div style={{ ...field, top: WORDS_TOP, display: "flex", justifyContent: "flex-start" }}>
          <div style={{ minWidth: 0, maxWidth: "100%", display: "flex", justifyContent: "flex-end" }}>
            <span style={{ whiteSpace: "pre" }}>
              {chars.slice(0, words.at).join("")}
              {typing && <span className="xmb-store-cursor" />}
              {chars.slice(words.at).join("")}
            </span>
          </div>
        </div>
        {glow(at === "words", WORDS_TOP)}
        {choosing !== null && (
          <div style={{ position: "absolute", left: FIELD.left, top: KIND_TOP + FIELD.height + 3, width: FIELD.width, zIndex: 2, borderRadius: 4, padding: "4px 0", background: "linear-gradient(rgba(24,62,116,.98), rgba(20,66,130,.98))", boxShadow: `${GLASS_EDGE}, 0 5px 16px rgba(0,8,34,.7)` }}>
            {SEARCH_KINDS.map((k, i) => (
              <div key={k.label} className={i === choosing ? "xmb-store-on" : undefined} style={{ position: "relative", height: 28, margin: "0 5px", padding: "0 6px", borderRadius: 3, zIndex: i === choosing ? 1 : undefined, fontSize: 19, lineHeight: "27px", background: i === choosing ? "rgba(36,137,184,.75)" : undefined }}>
                {k.label}
              </div>
            ))}
          </div>
        )}
        <Button on={at === "go"} off={!words.text.trim()} left={GO.left} top={GO.top} width={GO.width}>
          Search
        </Button>
        <div style={{ position: "absolute", left: 0, right: 0, top: 316, display: "flex", justifyContent: "center", gap: 48, fontSize: 18, lineHeight: "22px" }}>
          {([["face-rt", "Back"], ["face-dn", "Enter"]] as const).map(([b, label]) => (
            <span key={b} style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <StoreGlyph b={b} />
              {label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/** The Store's pages, with the search over them while it's up: then it has the controller, not they. What's found goes after `pages`. */
export function Searchable({ input, pages, set, children }: { input: Props["input"]; pages: Shown[]; set: (pages: Shown[]) => void; children: (input: Props["input"]) => ReactNode }) {
  const { search } = useStorePlace();
  const nothing = useRef<MenuInput>();
  const put = (next: typeof search) => keepStorePlace({ ...storePlace(), search: next });
  const top = pages[pages.length - 1];
  return (
    <>
      {children(search && !search.leaving ? nothing : input)}
      {search && (
        <SearchBox
          input={input}
          start={search}
          leaving={!!search.leaving}
          search={(text, kind) => {
            put({ text, kind, leaving: true });
            // (searched again from what the last one found: in its place)
            set([...(top && "search" in top ? pages.slice(0, -1) : pages), { search: { text, kind }, sel: 0, first: 0 }]);
          }}
          close={() => put(null)}
        />
      )}
    </>
  );
}
