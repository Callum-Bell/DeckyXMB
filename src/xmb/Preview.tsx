// A game's trailers and screenshots, as the PS3's PlayStation Store previewed them (measured from a video of it): a black
// box over its page, the one selected large, the rest in a strip below that slides by under the frame; □ shows it on the
// whole screen, where ◀ ▶ still change it, or go about in a trailer (L1 R1 change that). It takes what's pressed (`input`) from the page while it's open.
import { GamepadButton } from "@decky/ui";
import { CSSProperties, ReactNode, useEffect, useRef, useState } from "react";
import { playSound } from "../sound";
import type { Media } from "../store";
import { playTrailer } from "../trailer";
import { consume, FallbackImg, onScreen, STAGE_H, STAGE_W } from "./common";
import type { MenuInput } from "./GameMenu";
import { Pad, RULE, StoreGlyph, StoreHint } from "./storeParts";

const BOX = { left: 421, top: 191, width: 438, height: 416 };
const SHOT = { left: BOX.left + 10, top: BOX.top + 29, width: 418, height: 235 }; // (on the page: it goes from there to the whole screen)
const STRIP = { left: 20, top: 292, width: 398, height: 74, step: 76.5 }; // (in the box, as what's below)
const THUMB = { width: 71, height: 40 };
const FRAME = { width: 80, height: 48 };
const SIDE = 2; // of the strip shown either side of the one selected
const SLIDE_MS = 170;
const SLIDE = `${SLIDE_MS}ms cubic-bezier(.2,.7,.3,1)`;
const ARROW_MS = 1500; // (.xmb-store-next, .xmb-store-prev)
const SKIP_S = 10;
const CONTROLS_MS = 3500; // a trailer's, on the whole screen, after the last press
const SETTLE_MS = 450; // on a trailer before it plays (going past it doesn't start it)
const LOOK_MS = 500;

const fill: CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", display: "block" };

/** `media`: null if it couldn't be read. `closing`: on its way out, the page has the controller again. */
export function Preview({ input, media, loading, closing, close }: { input: { current: MenuInput | undefined }; media: Media[] | null; loading: boolean; closing: boolean; close: () => void }) {
  const items = media ?? [];
  const [sel, setSel] = useState(0);
  const [full, setFull] = useState(false);
  const [video, setVideo] = useState<VideoState>("waiting");
  const player = useRef<Player>();
  const [controls, setControls] = useState(false);
  const hiding = useRef<ReturnType<typeof setTimeout>>();
  const showControls = () => {
    clearTimeout(hiding.current);
    setControls(true);
    hiding.current = setTimeout(() => setControls(false), CONTROLS_MS);
  };
  useEffect(() => () => clearTimeout(hiding.current), []);
  const item = items[sel] as Media | undefined;

  const playable = !!item?.trailer && video !== "failed";
  const select = (next: number) => {
    if (next === sel || next < 0 || next >= items.length) return;
    setSel(next);
    setVideo("waiting");
    playSound("move");
  };
  const back = () => {
    playSound("back");
    if (full) setFull(false);
    else close();
  };
  if (!closing)
    input.current = {
      dir: (e) => {
        consume(e);
        const b = e.detail?.button;
        const by = b === GamepadButton.DIR_LEFT ? -1 : b === GamepadButton.DIR_RIGHT ? 1 : 0;
        if (full) showControls();
        if (by && full && playable) player.current?.skip(by * SKIP_S);
        else if (by) select(sel + by);
      },
      ok: (e) => {
        consume(e);
        if (full) showControls();
        player.current?.press();
      },
      back: (e) => {
        consume(e);
        back();
      },
      down: (e) => {
        const b = e.detail?.button;
        if (b === GamepadButton.BUMPER_LEFT || b === GamepadButton.BUMPER_RIGHT) {
          consume(e);
          if (full) showControls();
          return select(sel + (b === GamepadButton.BUMPER_LEFT ? -1 : 1));
        }
        if (b !== GamepadButton.SECONDARY || !item) return;
        consume(e);
        if (!full) showControls();
        playSound(full ? "back" : "open");
        setFull(!full);
      },
    };

  const hints: StoreHint[] = [
    ["face-rt", "Back"],
    ...(item ? [["face-lf", "Full Screen"] as StoreHint] : []),
    ...(playable ? [["face-dn", video === "playing" || video === "waiting" ? "Pause" : "Play"] as StoreHint] : []),
  ];
  const wide = "calc(-1 * var(--xmb-edge, 0px))";
  return (
    <div className={closing ? "xmb-store-preview-out" : "xmb-store-preview-in"} style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", ...BOX, borderRadius: 4, background: "linear-gradient(#010206, #02040c 58%, #051337 88%, #071b4c)", boxShadow: "0 0 0 1px rgba(0,8,30,.8), 0 2px 10px rgba(0,10,40,.6)" }}>
        {!item && (
          <div style={{ position: "absolute", left: 30, right: 30, top: 130, textAlign: "center", fontSize: 19, lineHeight: "24px" }}>
            {loading ? <div className="xmb-store-spin" style={{ margin: "0 auto" }} /> : media ? "There are no trailers or screenshots of this game." : "The trailers and screenshots couldn't be read."}
          </div>
        )}
        {item && (
          <>
            <div style={{ position: "absolute", ...STRIP, overflow: "hidden" }}>
              <div style={{ position: "absolute", left: STRIP.width / 2, top: FRAME.height / 2 + 2, transform: `translateX(${-sel * STRIP.step}px)`, transition: `transform ${SLIDE}` }}>
                {items.map((m, i) => Math.abs(i - sel) <= SIDE + 1 && <Thumb key={i} media={m} away={i - sel} left={i * STRIP.step} />)}
              </div>
              <div style={{ position: "absolute", left: (STRIP.width - FRAME.width) / 2, top: 2, ...FRAME, boxSizing: "border-box", borderRadius: 4, border: "2.5px solid #f2f6fb", boxShadow: "0 0 3px rgba(0,0,0,.8)" }} />
            </div>
            {sel > 0 && <Side back left={9} d="M8 1L1 6l7 5z" />}
            {sel < items.length - 1 && <Side left={BOX.width - 17} d="M0 1l7 5-7 5z" />}
            <div style={{ position: "absolute", left: 0, right: 0, top: 343, textAlign: "center", fontSize: 15, lineHeight: "20px", letterSpacing: 0 }}>
              {String(sel + 1).padStart(2, "0")}/{String(items.length).padStart(2, "0")}
            </div>
          </>
        )}
        <div style={{ position: "absolute", left: 0, right: 0, top: 379, display: "flex", justifyContent: "center", gap: 16, fontSize: 17, lineHeight: "22px", whiteSpace: "nowrap" }}>
          {hints.map(([b, label]) => (
            <div key={b} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <StoreGlyph b={b} />
              {label}
            </div>
          ))}
        </div>
      </div>
      {full && <div style={{ position: "absolute", left: -STAGE_W, right: -STAGE_W, top: -STAGE_H, bottom: -STAGE_H, background: "#000" }} />}
      {item && (
        // (the same in the box and on the whole screen, so a trailer plays on from one to the other)
        <div style={{ position: "absolute", overflow: "hidden", background: "#000", ...(full ? { left: wide, right: wide, top: 0, bottom: 0 } : SHOT) }}>
          <Shot key={sel} media={item} full={full} />
          {item.trailer && <Trailer key={`trailer-${sel}`} url={item.trailer} state={video} setState={setVideo} player={player} stopped={closing} controls={full ? (controls || video === "paused" || video === "ended" ? "shown" : "hidden") : undefined} />}
        </div>
      )}
      {/* (those next to it fetched meanwhile, so they're there when gone to) */}
      <div style={{ display: "none" }}>
        {[items[sel - 1], items[sel + 1]].map((m, i) => m && <FallbackImg key={`${i}-${m.shot[0]}`} srcs={m.shot} />)}
      </div>
    </div>
  );
}

/** That there are more that way: it drifts off that way as it comes and goes. */
function Side({ back, left, d }: { back?: boolean; left: number; d: string }) {
  const [delay] = useState(() => -(Date.now() % ARROW_MS)); // (the two in step, whenever each came)
  return (
    <svg className={back ? "xmb-store-prev" : "xmb-store-next"} viewBox="0 0 8 12" width={8} height={12} style={{ position: "absolute", left, top: STRIP.top + FRAME.height / 2 - 4, animationDelay: `${delay}ms` }}>
      <path d={d} fill="#e4edf7" />
    </svg>
  );
}

const PlayMark = ({ size }: { size: number }) => (
  <svg viewBox="0 0 20 20" width={size} height={size} style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%, -50%)", filter: "drop-shadow(0 1px 2px rgba(0,0,0,.9))" }}>
    <path d="M6 3.500l11 6.500-11 6.500z" fill="#fff" />
  </svg>
);

/**
 * One in the strip, `away` from the one selected. One coming in, at either end, springs up in its place once the strip's
 * still; one going shrinks away where it was, over the next sliding in. (Opened, they spring up one after another.)
 */
function Thumb({ media, away, left }: { media: Media; away: number; left: number }) {
  const shown = Math.abs(away) <= SIDE;
  const delay = useRef<number | null>(null); // before it springs up
  const first = useRef(true);
  const seen = useRef(false);
  if (shown) seen.current = true;
  if (!shown) delay.current = null;
  else delay.current ??= first.current ? 90 + Math.abs(away) * 90 : SLIDE_MS;
  first.current = false;
  return (
    // (past the end, it's held back as far as the strip slides)
    <div style={{ position: "absolute", left, top: 0, zIndex: shown ? 0 : 1, visibility: seen.current ? undefined : "hidden", transform: shown ? undefined : `translateX(${-Math.sign(away) * STRIP.step}px)`, transition: shown ? undefined : `transform ${SLIDE}` }}>
      <div className={shown ? "xmb-store-thumb-pop" : "xmb-store-thumb-gone"} style={{ position: "relative", animationDelay: shown ? `${delay.current}ms` : undefined }}>
        <ThumbPicture media={media} on={away === 0} />
      </div>
    </div>
  );
}

const ThumbPicture = ({ media, on }: { media: Media; on: boolean }) => (
  <div
    style={{
      position: "absolute",
      left: -THUMB.width / 2,
      top: -THUMB.height / 2,
      ...THUMB,
      transform: on ? `scale(${(FRAME.width - 4) / THUMB.width}, ${(FRAME.height - 4) / THUMB.height})` : undefined,
      transition: `transform ${SLIDE_MS}ms ease-out`,
      WebkitBoxReflect: "below 2px linear-gradient(transparent 52%, rgba(0,0,0,.4))",
    }}
  >
    <FallbackImg srcs={media.thumb} style={{ ...fill, objectFit: "cover" }} />
    {media.trailer && <PlayMark size={20} />}
  </div>
);

/** One of them, still: small till it's come, then as it's shown (larger again for the whole screen). */
const Shot = ({ media, full }: { media: Media; full: boolean }) => (
  <>
    <FallbackImg srcs={media.thumb} style={{ ...fill, objectFit: "contain" }} />
    <FallbackImg srcs={media.shot} style={{ ...fill, objectFit: "contain" }} />
    {full && <FallbackImg srcs={media.full} style={{ ...fill, objectFit: "contain" }} />}
  </>
);

/** What's pressed, for a trailer. */
interface Player {
  press: () => void; // play or pause
  skip: (seconds: number) => void;
}
type VideoState = "waiting" | "playing" | "paused" | "ended" | "failed";

/** A trailer, over its still: playing once it's been stayed on for a moment, with its sound. */
function Trailer({ url, state, setState, player, stopped, controls }: { url: string; state: VideoState; setState: (s: VideoState) => void; player: { current: Player | undefined }; stopped: boolean; controls?: "shown" | "hidden" }) {
  const ref = useRef<HTMLVideoElement>(null);
  const paused = useRef(false); // by you
  const hidden = useRef(false); // or for being behind something
  const play = () => {
    const v = ref.current;
    if (!v || paused.current || hidden.current) return;
    v.play().catch((e) => {
      if (e?.name !== "NotAllowedError" || v.muted) return; // (stopped again meanwhile)
      v.muted = true; // (the browser won't have sound yet: without it)
      v.play().catch(() => {});
    });
  };
  useEffect(() => {
    let stop: (() => void) | undefined;
    paused.current = false;
    const start = setTimeout(
      () => {
        const v = ref.current;
        if (!v) return;
        const win = v.ownerDocument.defaultView ?? window;
        stop = playTrailer(v, url, Math.max(720, win.innerHeight * (win.devicePixelRatio || 1)), () => setState("failed"));
        play();
      },
      SETTLE_MS,
    );
    // (the home screen's kept behind Steam's other pages and a game: it's not heard from there)
    const look = setInterval(() => {
      const now = !onScreen(ref.current);
      if (now === hidden.current) return;
      hidden.current = now;
      if (now) ref.current?.pause();
      else if (stop) play();
    }, LOOK_MS);
    return () => {
      clearTimeout(start);
      clearInterval(look);
      stop?.();
    };
  }, [url]);
  useEffect(() => {
    if (!stopped) return;
    paused.current = true;
    ref.current?.pause();
  }, [stopped]);
  useEffect(() => {
    player.current = {
      press: () => {
        if (state === "failed") return;
        playSound("open");
        if (state === "ended") {
          setState("waiting");
          return play(); // (from the start again)
        }
        paused.current = !paused.current;
        if (paused.current) {
          ref.current?.pause();
          setState("paused");
        } else {
          setState("waiting"); // (till it's going)
          play();
        }
      },
      skip: (by) => {
        const v = ref.current;
        if (!v || v.readyState < HTMLMediaElement.HAVE_METADATA || !Number.isFinite(v.duration)) return;
        const to = Math.max(0, Math.min(v.duration - 0.5, v.currentTime + by));
        if (Math.abs(to - v.currentTime) < 0.1) return;
        playSound("move");
        v.currentTime = to;
        if (state !== "ended") return;
        setState("waiting");
        play();
      },
    };
    return () => void (player.current = undefined);
  }, [state]);

  const seen = useRef(false); // (some of it's been shown: paused, it stays on that)
  if (state === "playing") seen.current = true;
  if (state === "failed" || (state === "ended" && !controls)) seen.current = false;
  return (
    <>
      <video
        ref={ref}
        playsInline
        onPlaying={() => !paused.current && state !== "failed" && setState("playing")}
        onWaiting={() => !paused.current && state !== "failed" && setState("waiting")}
        onEnded={() => setState("ended")}
        onError={() => ref.current?.getAttribute("src") && setState("failed")}
        style={{ ...fill, objectFit: "contain", opacity: seen.current ? 1 : 0, background: seen.current ? "#000" : undefined }}
      />
      {state === "waiting" && !stopped && <div className="xmb-store-spin" style={{ position: "absolute", left: "50%", top: "50%", margin: "-15px 0 0 -15px" }} />}
      {(state === "paused" || state === "ended") && <PlayMark size={controls ? 96 : 52} />}
      {state === "failed" && <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "5px 0", textAlign: "center", fontSize: 16, background: "rgba(0,0,0,.65)" }}>The trailer couldn't be played.</div>}
      {controls && state !== "failed" && !stopped && <Controls video={ref} state={state} shown={controls === "shown"} />}
    </>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

/** A trailer's controls, along the foot of the whole screen: how far through it is, how much is ready, and what the buttons do. */
function Controls({ video, state, shown }: { video: { current: HTMLVideoElement | null }; state: VideoState; shown: boolean }) {
  const [at, setAt] = useState({ now: 0, ready: 0, of: 0 });
  useEffect(() => {
    if (!shown) return;
    const look = () => {
      const v = video.current;
      if (!v) return;
      const { buffered, currentTime: now } = v;
      let ready = now;
      for (let i = 0; i < buffered.length; i++) if (buffered.start(i) <= now + 0.3 && buffered.end(i) > ready) ready = buffered.end(i);
      setAt({ now, ready, of: Number.isFinite(v.duration) ? v.duration : 0 });
    };
    look();
    const t = setInterval(look, 100);
    return () => clearInterval(t);
  }, [shown]);
  const part = (s: number) => `${at.of ? Math.min(100, (s / at.of) * 100) : 0}%`;
  const track: CSSProperties = { position: "absolute", left: 0, top: 0, bottom: 0, borderRadius: 4 };
  const going = state === "playing" || state === "waiting";
  const hint = (mark: ReactNode, label: string) => (
    <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
      {mark}
      {label}
    </span>
  );
  return (
    <div
      style={{ position: "absolute", left: 0, right: 0, bottom: 0, padding: "70px 60px 34px", background: "linear-gradient(rgba(0,6,20,0), rgba(0,8,28,.72) 45%, rgba(0,10,36,.9))", opacity: shown ? 1 : 0, transition: `opacity ${shown ? 120 : 350}ms ease-out` }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 20, lineHeight: "24px", letterSpacing: 0 }}>
        <svg viewBox="0 0 20 20" width={26} height={26} style={{ flex: "none" }}>
          {/* (what it's doing, as a player shows it) */}
          <path d={going ? "M5 3l12 7-12 7z" : "M5 3h3.500v14H5zM11.500 3H15v14h-3.500z"} fill="#eef5fc" />
        </svg>
        <span style={{ minWidth: 46, textAlign: "right" }}>{clock(at.now)}</span>
        <div style={{ position: "relative", flex: 1, height: 8, borderRadius: 4, background: "rgba(140,175,215,.28)", boxShadow: "inset 0 1px 2px rgba(0,8,30,.7)" }}>
          <div style={{ ...track, width: part(at.ready), background: "rgba(160,195,235,.35)" }} />
          <div style={{ ...track, width: part(at.now), background: "linear-gradient(#7fe0ff, #1ea6ee 55%, #1382d8)", boxShadow: "0 0 7px rgba(40,170,255,.8)" }} />
          <div style={{ position: "absolute", left: part(at.now), top: -4, width: 16, height: 16, marginLeft: -8, borderRadius: "50%", background: "radial-gradient(circle at 40% 30%, #fff, #cfe4f8 60%, #9cc4ea)", boxShadow: "0 0 8px 2px rgba(30,160,255,.85)" }} />
        </div>
        <span style={{ minWidth: 46 }}>{clock(at.of)}</span>
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 30, marginTop: 16, paddingTop: 12, borderTop: `1px solid ${RULE.replace(".85", ".2")}`, fontSize: 18, lineHeight: "22px", whiteSpace: "nowrap" }}>
        {hint(<StoreGlyph b="face-dn" />, going ? "Pause" : "Play")}
        {hint(<Pad>◀ ▶</Pad>, `${SKIP_S} Seconds`)}
        {hint(
          <>
            <Pad>L1</Pad>
            <Pad>R1</Pad>
          </>,
          "Previous / Next",
        )}
        {hint(<StoreGlyph b="face-rt" />, "Back")}
      </div>
    </div>
  );
}
