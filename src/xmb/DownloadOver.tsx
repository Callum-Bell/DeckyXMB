// What's got from the Store downloading, over the page it was got on, as the PS3 showed it.
import { useEffect } from "react";
import { cancelDownload, Download, downloadOf, downloads, installGame, resumeDownload, useDownloads, watchDownloads } from "../downloads";
import { gameByAppid, gameNeeds } from "../library";
import { playSound } from "../sound";
import { owns, StoreItem } from "../store";
import { CART_LIST } from "./cartParts";
import { consume, FallbackImg, FONT } from "./common";
import type { MenuInput } from "./GameMenu";
import { GameInstallScreen, IN_BACKGROUND } from "./installing";
import { Button } from "./storeParts";

export interface Downloading {
  apps: number[];
  name: string;
  art: string[];
}

export const isInstalled = (appid: number) => {
  const g = gameByAppid(appid);
  return !!g?.installed && !gameNeeds(g);
};

/** The games there are to download of something in the Store: itself, those in it, or the one it's an add-on for. */
export function toDownload(item: StoreItem | null | undefined): number[] {
  if (!item) return [];
  const games = item.edition ? item.edition.inside.filter((i) => i.game).map((i) => i.id) : [];
  return [...new Set((games.length ? games : [item.parent ?? item.id]).map(Number))];
}

/** Of some games: those yours that aren't here, and the download going, if one is. */
export function downloadState(apps: number[]) {
  const all = downloads();
  const going = apps.map((id) => all.find((d) => d.appid === id)).find((d) => !!d);
  const left = apps.filter((id) => owns(id) && !isInstalled(id) && !all.some((d) => d.appid === id));
  const ready = apps.length > 0 && apps.every(owns);
  return { going, left, ready, done: ready && !going && !left.length };
}
/** How a download's going, for a button: "45%", "Waiting". */
export const goingLabel = (d: Download) => (d.state === "downloading" ? `${d.percent}%` : d.status.replace(/^\d+% |\.\.\.|  ·.*/g, ""));

/** Downloads those that aren't here; one that's paused, or went wrong, goes on. */
export function startDownloads(apps: number[]) {
  const { left } = downloadState(apps);
  const update = left.filter((id) => gameByAppid(id)?.installed); // (here, but not as it is now)
  const install = left.filter((id) => !update.includes(id));
  if (install.length) installGame(...install);
  for (const id of update) resumeDownload(id);
  for (const id of apps) if (["paused", "failed"].includes(downloadOf(id)?.state ?? "")) resumeDownload(id);
}

interface RowProps {
  n: number;
  on: boolean;
  top: number;
  art: string[];
  of: string; // what it's part of, small above its name
  name: string;
  by: string;
  date: string; // when it was got
  size: string;
  button: string;
  here: boolean; // (it's on this device)
  off: boolean; // it can't be downloaded yet
}
/** Something got, in a list of them, with the button to download it (as the PS3's Download List and Purchase Completion had them). */
export const DownloadRow = ({ n, on, top, art, of, name, by, date, size, button, here, off }: RowProps) => (
  <div className={on ? "xmb-store-on" : undefined} style={{ position: "absolute", left: CART_LIST.left, width: CART_LIST.width, top, height: 69, zIndex: on ? 1 : undefined, whiteSpace: "nowrap", background: on ? "linear-gradient(#1f7ba6, #14658c 50%, #1a7099)" : "linear-gradient(#2a708f, #17648a 12%, #135f86 60%, #1a6a90)" }}>
    <span style={{ position: "absolute", left: 0, width: 41, top: 22, textAlign: "center", fontSize: n > 99 ? 16 : 18, opacity: 0.9 }}>{n}</span>
    <div style={{ position: "absolute", left: 41, top: 8, width: 53, height: 53, background: "rgba(0,20,45,.5)", boxShadow: "1px 1px 3px rgba(0,12,35,.6)" }}>
      <FallbackImg srcs={art} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />
    </div>
    <div style={{ position: "absolute", left: 108, right: 140, top: 4, fontSize: 16, lineHeight: "20px", overflow: "hidden", textOverflow: "ellipsis" }}>{of}</div>
    <div style={{ position: "absolute", right: 9, top: 4, fontSize: 16, lineHeight: "20px" }}>{date}</div>
    <div style={{ position: "absolute", left: 108, right: 9, top: 25, borderTop: "1.5px dashed rgba(190,220,240,.55)" }} />
    <div style={{ position: "absolute", left: 108, right: 270, top: 27, fontSize: 21, lineHeight: "23px", overflow: "hidden", textOverflow: "ellipsis" }}>{name}</div>
    <div style={{ position: "absolute", left: 108, right: 270, top: 48, fontSize: 17, lineHeight: "19px", overflow: "hidden", textOverflow: "ellipsis" }}>{by}</div>
    <div style={{ position: "absolute", right: 163, top: 36, fontSize: 20, lineHeight: "26px" }}>{size}</div>
    <Button on={false} orange={!here} off={off} left={711} top={36} width={134}>
      {button}
    </Button>
  </div>
);

/** `close`: it's left, going on (✕), or cancelled (○). */
export function DownloadOver({ input, of: { apps, name, art }, close }: { input: { current: MenuInput | undefined }; of: Downloading; close: () => void }) {
  useDownloads();
  useEffect(() => watchDownloads(), []);
  input.current = {
    dir: consume,
    ok: (e) => {
      consume(e);
      playSound("open");
      close();
    },
    back: (e) => {
      consume(e);
      playSound("back");
      for (const id of apps) if (downloadOf(id)) cancelDownload(id);
      close();
    },
  };
  // (of several, the one going's the one shown)
  const showing = apps.find((id) => ["downloading", "installing"].includes(downloadOf(id)?.state ?? "")) ?? apps.find((id) => downloadOf(id)) ?? apps.find((id) => !isInstalled(id)) ?? apps[0];
  const one = apps.length > 1 ? gameByAppid(showing) : null;
  return (
    <div style={{ position: "absolute", inset: 0, fontFamily: FONT, fontWeight: 400, letterSpacing: 0, WebkitTextStroke: "0" }}>
      <div style={{ position: "absolute", top: -400, bottom: -400, left: "calc(-1 * var(--xmb-edge, 0px))", right: "calc(-1 * var(--xmb-edge, 0px))", background: "rgba(6,16,28,.8)" }} />
      <GameInstallScreen
        key={showing}
        appid={showing}
        title={one?.name ?? name}
        art={one?.icon ?? art}
        button={
          apps.every(isInstalled)
            ? { label: "OK", about: "", cancel: "Back" }
            : { label: "Download in Background", about: IN_BACKGROUND, cancel: "Cancel" }
        }
      />
    </div>
  );
}
