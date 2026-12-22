// System Update as the PS3 had it (from a video of one): it looks for an update, shows what's in it (where the PS3 had its
// agreement: ▶ goes on), and downloads it, the system restarting once it's done. ○ leaves it to go on by itself: it isn't
// restarted then, nor while something's running, nor with this off the screen. The XMB keeps the controller and passes on
// what's pressed (`input`).
import { GamepadButton } from "@decky/ui";
import { ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { formatDate } from "../datetime";
import { playSound } from "../sound";
import { plainText } from "../store";
import { checkForUpdates, dontRestart, finishUpdate, installUpdates, Notes, patchNotes, somethingRunning, updateStatus, UpdateState, useUpdates } from "../updates";
import { consume, onScreen } from "./common";
import type { MenuInput } from "./GameMenu";
import { ProgressBar } from "./installing";
import { Page } from "./pages";

const TEXT = { left: 218, top: 262, width: 880, height: 260 }; // ten lines
const LINE = 26;
const BAR = { left: 308.5, width: 663, top: 398 };
const MESSAGE_TOP = 281;
const GONE_MS = 200; // (.xmb-page-gone)
const RESTART_SECONDS = 5;
const STARTING_MS = 20000; // Steam has this long to say it's begun
const PENDING = [UpdateState.ClientRestartPending, UpdateState.SystemRestartPending, UpdateState.RollBack];

/** `going`: told whether it's being downloaded (the clock's shown then, as on the PS3). */
export function UpdateScreen({ input, close, going }: { input: { current: MenuInput | undefined }; close: () => void; going: (on: boolean) => void }) {
  const root = useRef<HTMLDivElement>(null);
  useUpdates(root);
  const u = updateStatus();
  const pending = PENDING.includes(u.state);
  // (asked for here, or come to while it's going: it's restarted once it's done. One that was ready already is asked about.)
  const [startedAt, setStartedAt] = useState(u.state === UpdateState.Applying ? 1 : 0);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (updateStatus().state !== UpdateState.UpToDate && updateStatus().state !== UpdateState.Invalid) return;
    checkForUpdates();
    // (the check's state is told of in a moment)
    const t = setTimeout(() => setChecked(true), 1500);
    return () => clearTimeout(t);
  }, []);

  const applying = u.state === UpdateState.Applying;
  const starting = startedAt > 1 && u.state === UpdateState.Available && !u.error && Date.now() - startedAt < STARTING_MS;
  const step = pending ? "ready" : applying || starting ? "going" : startedAt && u.error ? "failed" : u.state === UpdateState.Available ? "notes" : u.state === UpdateState.Checking || !checked ? "checking" : u.error ? "failed" : "none";

  const [notes, setNotes] = useState<Notes[] | null | "failed">(null);
  const types = u.types.join();
  useEffect(() => {
    if (step !== "notes" || (notes && notes !== "failed")) return;
    let here = true;
    patchNotes(u.types).then(
      (n) => here && setNotes(n),
      (e) => {
        console.warn("[DeckyXMB] patch notes not read", e);
        if (here) setNotes("failed");
      },
    );
    return () => void (here = false);
  }, [step === "notes", types]);

  // (waiting for Steam to begin: looked at again, as it says nothing if it doesn't)
  const [, again] = useState(0);
  useEffect(() => {
    if (!starting) return;
    const t = setInterval(() => again((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [starting]);

  // Restarting by itself, counted down.
  const system = u.state !== UpdateState.ClientRestartPending;
  const what = system ? "The system" : "Steam";
  const [left, setLeft] = useState(RESTART_SECONDS);
  const byItself = step === "ready" && !!startedAt;
  const [held, setHeld] = useState(false); // (something was running when it was to be)
  useEffect(() => {
    if (!byItself || held) return;
    const t = setInterval(() => {
      if (somethingRunning() || !onScreen(root.current)) return setHeld(true);
      setLeft((n) => n - 1);
    }, 1000);
    return () => clearInterval(t);
  }, [byItself, held]);
  const restarted = useRef(false);
  const restart = () => {
    if (restarted.current) return;
    restarted.current = true;
    finishUpdate();
  };
  useEffect(() => {
    if (byItself && !held && left <= 0) restart();
  }, [left]);

  const textRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: 0, most: 0 });
  useLayoutEffect(() => setScroll({ top: 0, most: Math.max(0, (textRef.current?.offsetHeight ?? 0) - TEXT.height) }), [notes, step]);

  const start = () => {
    playSound("open");
    setStartedAt(Date.now());
    installUpdates();
  };
  input.current = {
    dir: (e) => {
      consume(e);
      if (step !== "notes") return;
      const b = e.detail?.button;
      if (b === GamepadButton.DIR_RIGHT) return notes ? start() : undefined;
      const by = b === GamepadButton.DIR_UP ? -3 : b === GamepadButton.DIR_DOWN ? 3 : 0;
      const top = Math.max(0, Math.min(scroll.most, scroll.top + by * LINE));
      if (top === scroll.top) return;
      setScroll({ ...scroll, top });
      playSound("move");
    },
    ok: (e) => {
      consume(e);
      if (step === "ready" && (!byItself || held)) {
        playSound("open");
        restart();
      } else if (step === "none") {
        playSound("back");
        close();
      } else if (step === "failed") {
        if (u.state === UpdateState.Available) return start();
        playSound("open");
        setStartedAt(0);
        checkForUpdates();
      }
    },
    back: (e) => {
      consume(e);
      playSound("back");
      if (step === "going" || step === "ready") dontRestart();
      close();
    },
  };

  const message = (children: ReactNode, top = MESSAGE_TOP) => (
    // (its lines begin together, the whole of it in the middle)
    <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", justifyContent: "center" }}>
      <div className="xmb-text" style={{ maxWidth: 800, fontSize: 18, lineHeight: `${LINE}px`, whiteSpace: "pre-line" }}>
        {children}
      </div>
    </div>
  );
  const canPress = step === "none" ? "OK" : step === "failed" ? "Try Again" : step === "ready" && (!byItself || held) ? "Restart" : "";
  const body =
    notes === null
      ? "Please wait..."
      : notes === "failed" || !notes.length
        ? `${u.available.join(", ") || "An update"} is available.\n\n${notes === "failed" ? "Its patch notes couldn't be read, but you can still update." : "There are no patch notes for it."}`
        : notes.map((n) => [n.title, n.date ? formatDate(new Date(n.date * 1000)) : "", "", plainText(n.text).replace(new RegExp(`(^|\\n)${n.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\n+`), "$1")].join("\n").replace(/\n{3,}/g, "\n\n")).join("\n\n\n");
  const thumb = Math.max(16, (TEXT.height * TEXT.height) / (TEXT.height + scroll.most));
  const content = (
    <>
      {step === "checking" && message("Checking for updates.\nPlease wait...", 330)}
      {step === "none" && message("The latest version of the system software is already installed.\nThere is no need to update.", 330)}
      {step === "failed" && message(`The update couldn't be ${startedAt ? "completed" : "checked for"}.\n${u.error ?? ""}`, 330)}
      {step === "going" && (
        <>
          {message(`Downloading update data...\nDo not turn off the system.\nAfter the download has completed, ${u.types.length === 1 && u.types[0] === 1 ? "Steam" : "the system"} will automatically restart.`)}
          <ProgressBar at={BAR} pct={u.percent ?? 0} gap={14} />
        </>
      )}
      {step === "ready" &&
        message(
          byItself && !held
            ? `The update is ready.\n${what} will restart in ${Math.max(0, left)} second${left === 1 ? "" : "s"}.`
            : `The update is ready. ${what} needs to restart to finish it.\n${somethingRunning() ? "Something is running: restarting will close it, and anything you haven't saved will be lost." : "Do you want to restart now?"}`,
          330,
        )}
      {step === "notes" && (
        <>
          <div className="xmb-text" style={{ position: "absolute", left: 0, right: 0, top: 197, textAlign: "center", fontSize: 18 }}>
            Patch Notes
          </div>
          <div style={{ position: "absolute", ...TEXT, overflow: "hidden" }}>
            <div ref={textRef} className="xmb-text" style={{ fontSize: 18, lineHeight: `${LINE}px`, whiteSpace: "pre-line", overflowWrap: "anywhere", transform: `translateY(${-scroll.top}px)`, transition: "transform 140ms ease-out" }}>
              {body}
            </div>
          </div>
          {scroll.most > 0 && (
            <>
              <div style={{ position: "absolute", left: 196, top: TEXT.top, width: 7, height: TEXT.height, background: "rgba(255,255,255,.22)", boxShadow: "inset 0 0 2px rgba(0,0,0,.5)" }}>
                <div style={{ width: 7, height: thumb, background: "#f2f2f2", transform: `translateY(${((TEXT.height - thumb) * scroll.top) / scroll.most}px)`, transition: "transform 140ms ease-out" }} />
              </div>
              {scroll.top < scroll.most && <div style={{ position: "absolute", left: 194.5, top: TEXT.top + TEXT.height + 7, borderLeft: "5px solid transparent", borderRight: "5px solid transparent", borderTop: "7px solid #eee" }} />}
            </>
          )}
          {notes && (
            <div className="xmb-text" style={{ position: "absolute", left: 1118, width: 100, top: 382, textAlign: "center", fontSize: 15 }}>
              <svg className="xmb-next" viewBox="0 0 16 10" width={17} height={11} style={{ display: "block", margin: "0 auto 6px" }}>
                <path d="M1 1l14 4-14 4 3-4z" fill="#fff" />
              </svg>
              Update
            </div>
          )}
        </>
      )}
    </>
  );
  // One page gives way to the next as the PS3's did (from a video of them): going on, it's off to the left as it fades, and
  // the next comes in from the right after it; else one fades into the other.
  const last = useRef<{ step: string; content: ReactNode }>();
  const [leaving, setLeaving] = useState<ReactNode>(null);
  const [came, setCame] = useState(false);
  const slides = step === "notes" || step === "going";
  useLayoutEffect(() => {
    if (!last.current || last.current.step === step) return;
    setLeaving(last.current.content);
    setCame(true);
    const t = setTimeout(() => setLeaving(null), GONE_MS);
    return () => clearTimeout(t);
  }, [step]);
  useLayoutEffect(() => void (last.current = { step, content }));
  useEffect(() => going(step === "going"), [step === "going"]);
  return (
    <div ref={root} style={{ position: "absolute", inset: 0 }}>
      <Page
        open
        title={{ text: "System Update", icon: "update" }}
        hints={[...(canPress ? [["face-dn", canPress, 480] as ["face-dn", string, number]] : []), ["face-rt", step === "none" ? "Back" : "Cancel", 770]]}
      >
        {leaving && (
          <div className={slides ? "xmb-page-gone" : "xmb-page-faded"} style={{ position: "absolute", inset: 0 }}>
            {leaving}
          </div>
        )}
        <div key={step} className={came ? (slides ? "xmb-page-come" : "xmb-page-shown") : undefined} style={{ position: "absolute", inset: 0 }}>
          {content}
        </div>
      </Page>
    </div>
  );
}
