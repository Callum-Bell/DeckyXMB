// A game installing, as the PS3 showed a download: shown by the XMB (Install), and over the Store (Purchase Completion).
import { useEffect, useRef, useState } from "react";
import { downloadOf, resumeDownload } from "../downloads";
import { gameByAppid, gameNeeds } from "../library";
import { FallbackImg, Marquee } from "./common";
import { Page } from "./pages";

/** What stands in for a game's picture. */
export function GameTile({ name }: { name: string }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        borderRadius: 3,
        background: "linear-gradient(135deg, rgba(255,255,255,.28), rgba(255,255,255,.06))",
        border: "1px solid rgba(255,255,255,.35)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        fontSize: 14,
        padding: 6,
        boxSizing: "border-box",
        textAlign: "center",
        overflow: "hidden",
      }}
    >
      {name}
    </div>
  );
}

/** The PS3's progress bar (installing, syncing): filling with green, how far it's got under it (gap below its top). */
export function ProgressBar({ at, pct, gap }: { at: { left: number; width: number; top: number }; pct: number; gap: number }) {
  return (
    <>
      <div
        style={{
          position: "absolute",
          ...at,
          height: 6,
          borderRadius: 3,
          background: "rgba(255,255,255,.18)",
          boxShadow: "inset 0 1px 2px rgba(0,0,0,.4)",
          overflow: "hidden",
        }}
      >
        <div style={{ width: `${pct}%`, height: "100%", background: "linear-gradient(180deg, #eef8d6, #a6cf5c)", transition: "width 240ms linear" }} />
      </div>
      <div className="xmb-text" style={{ position: "absolute", left: at.left, width: at.width, top: at.top + gap, textAlign: "center", fontSize: 16 }}>
        {pct}%
      </div>
    </>
  );
}

// The PS3's install screen (Install Package Files, measured from it): the package's icon with its
// file name and size under it on the left; "Installing..." and a progress bar on the right.
export const INSTALL_ICON = { left: 286, top: 330, width: 240, height: 132 };
export const INSTALL_TEXT_X = 586;
export const INSTALL_BAR = { left: 586, width: 534, top: 418 };

/**
 * A game installing (Install on a game's options), laid out as the theme install screen: its art with its name and size
 * under it on the left; how it's going on the right (Downloading..., the time left, the bar, what's fetched and how
 * fast). Kept up to date while it's shown; ○ goes back to the XMB, the download going on. `button`: as it was over the Store,
 * that there's a button to go on without it (what it does scrolling by), and ○ cancels it.
 */
export const IN_BACKGROUND = "If you select [Download in Background], this screen will close and you can perform other operations while the download continues.";
const INSTALL_ENDING_MS = 5000; // gone from the downloads: Steam has this long to say it's installed
const INSTALL_ASKED_MS = 15000; // not among them yet: Steam may still be asking something, or was told no

/** The button for a download shown from Download Management: what it's waiting for, if it is. ○ only goes back from there: canceling it is △'s, which asks first. */
export function manageButton(appid: number): { label: string; about: string; cancel: string; run?: () => void } {
  const d = downloadOf(appid);
  const cancel = "Back";
  const resume = () => resumeDownload(appid);
  if (!d) return { label: "OK", about: "", cancel };
  if (d.state === "failed") return { label: "Try Again", about: "", cancel, run: resume };
  if (d.state === "paused") return { label: "Resume", about: "", cancel, run: resume };
  if (d.state === "scheduled" || d.state === "waiting") return { label: "Download Now", about: "", cancel, run: resume };
  return { label: "Download in Background", about: IN_BACKGROUND, cancel };
}

export function GameInstallScreen({ appid, title, art, button }: { appid: number; title: string; art: string[]; button?: { label: string; about: string; cancel: string } }) {
  const d = downloadOf(appid); // (drawn again as it moves: the XMB is, on each change)
  const g = d ? null : gameByAppid(appid);
  const installed = !!g?.installed && !gameNeeds(g);
  // (not among the downloads: not yet, just done with, or cancelled; told apart by how long it's been so)
  const [seen, setSeen] = useState(false);
  const was = useRef({ there: !!d, since: Date.now() });
  if (was.current.there !== !!d) was.current = { there: !!d, since: Date.now() };
  const [, again] = useState(0);
  useEffect(() => {
    if (d) return setSeen(true);
    const id = setInterval(() => again((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [!d]);
  const gone = Date.now() - was.current.since;
  const [line1, line2] = installed
    ? ["Download complete.", ""]
    : !d
      ? seen
        ? gone < INSTALL_ENDING_MS
          ? ["Finishing...", "Please wait..."]
          : ["Not downloading.", ""]
        : gone < INSTALL_ASKED_MS
          ? ["Preparing...", "Please wait..."]
          : ["Nothing is downloading yet.", "If you closed Steam's question, go back."]
      : d.state === "failed"
        ? ["Download failed.", `${d.error}.`]
      : d.state === "downloading"
        ? ["Downloading...", "Please wait..."]
        : d.state === "installing"
          ? ["Installing...", "Please wait..."]
          : d.state === "paused"
            ? ["Paused.", button ? "" : "Resume it in Network > Download Management."]
            : d.state === "scheduled"
              ? ["Scheduled.", "It will download later."]
              : ["Waiting...", "It will start after the downloads before it."];
  const pct = installed || (seen && !d && gone < INSTALL_ENDING_MS) ? 100 : (d?.percent ?? 0);
  return (
    <Page
      title={button ? undefined : { text: "Downloads", icon: "downloads" }}
      hints={
        button
          ? [
              ["face-dn", "Enter", 480],
              ["face-rt", button.cancel, 770],
            ]
          : [["face-rt", "Back", 690]]
      }
    >
      <div style={{ position: "absolute", ...INSTALL_ICON, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <FallbackImg
          srcs={art}
          style={{ width: 214, height: 100, objectFit: "cover", borderRadius: 3, boxShadow: "0 2px 10px rgba(0,0,0,.4)" }}
          fallback={<GameTile name={title} />}
        />
      </div>
      <div
        className="xmb-text"
        style={{
          position: "absolute",
          left: INSTALL_ICON.left - 60,
          width: INSTALL_ICON.width + 120,
          top: INSTALL_ICON.top + INSTALL_ICON.height + 10,
          textAlign: "center",
          fontSize: 16,
          lineHeight: "38px",
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
        }}
      >
        {title}
        {d?.total && <div>{d.total}</div>}
      </div>
      <div className="xmb-text" style={{ position: "absolute", left: INSTALL_TEXT_X + 150, top: 333, fontSize: 18, lineHeight: "30px", whiteSpace: "nowrap" }}>
        <div>{line1}</div>
        <div>{line2}</div>
      </div>
      {d?.left && (
        <div
          className="xmb-text"
          style={{ position: "absolute", left: INSTALL_BAR.left, width: INSTALL_BAR.width, top: INSTALL_BAR.top - 22, textAlign: "right", fontSize: 15 }}
        >
          {d.left}
        </div>
      )}
      <ProgressBar at={INSTALL_BAR} pct={pct} gap={26} />
      {d?.bytes && (
        <div
          className="xmb-text"
          style={{
            position: "absolute",
            left: INSTALL_BAR.left,
            width: INSTALL_BAR.width,
            top: INSTALL_BAR.top + 60,
            textAlign: "center",
            fontSize: 15,
            opacity: 0.85,
          }}
        >
          {d.bytes}
        </div>
      )}
      {button && (
        <>
          <div
            className="xmb-pulse"
            style={{
              position: "absolute",
              left: INSTALL_BAR.left + INSTALL_BAR.width / 2 - 114,
              top: 556,
              width: 228,
              height: 32,
              lineHeight: "31px",
              textAlign: "center",
              fontSize: 18,
              borderRadius: 4,
              color: "#fff",
              textShadow: "0 1px 2px rgba(0,0,0,.7)",
              background: "linear-gradient(#d5d8da, #a9aeb1 45%, #8f9497 55%, #b4b9bc)",
              boxShadow: "0 0 0 1.5px rgba(255,255,255,.85), 0 0 12px rgba(255,255,255,.45)",
            }}
          >
            {button.label}
          </div>
          <Marquee text={button.about} on style={{ position: "absolute", left: 230, width: 820, top: 622, fontSize: 17, lineHeight: "22px" }} />
        </>
      )}
    </Page>
  );
}
