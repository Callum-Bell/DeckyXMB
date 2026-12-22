// Steam's downloads (Download Management), read from its downloads store as its own Downloads page reads them.
import { timeout } from "./async";
import { signal } from "./signal";
import { steamText } from "./steamText";

declare const appDetailsStore: any;
declare const downloadsStore: any;
declare const SteamClient: any;

export interface Download {
  appid: number;
  status: string; // (the PS3's line under the name: "67% Downloading...")
  size: string; // how much of it is fetched, of how much: "3648 MB / 35 GB"
  state: "downloading" | "installing" | "waiting" | "paused" | "scheduled" | "failed";
  error: string; // why it failed, in Steam's words ("" if it hasn't)
  queue: number; // its place in the queue, from 0 (the one going); -1: not in it
  percent: number;
  bytes: string; // (fetched of its size, and how fast while it's going: "68 MB / 6.5 GB · 15 MB/s")
  total: string; // its size ("" while Steam doesn't know it)
  left: string; // the time left while it's going ("6 minutes remaining")
}

/** Bytes as the PS3 put them, though never in KB: "512 MB", "3.4 GB", "35 GB". */
const GB = 2 ** 30;
// (a small one in MB to a decimal or two, not "0 MB": a 47 KB update is 0.05 MB)
const bytes = (b: number) => {
  const mb = b / 2 ** 20;
  return b >= GB ? `${+(b / GB).toFixed(b >= 10 * GB ? 0 : 1)} GB` : `${+mb.toFixed(mb >= 10 ? 0 : mb >= 1 ? 1 : 2)} MB`;
};

/** The time left, as Steam's estimate has it: "45 seconds remaining", "6 minutes remaining", "2 hours remaining". */
const some = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} remaining`;
const remaining = (s: number) =>
  s < 0
    ? ""
    : s < 60
      ? some(Math.max(1, Math.round(s)), "second")
      : s < 5400
        ? some(Math.round(s / 60), "minute")
        : some(Math.round(s / 3600), "hour");

const DOWNLOAD = 2; // (k_EAppUpdateProgress_Download: a progress entry's index, the bytes to fetch, not those written)
const STATUS: Record<Download["state"], string> = {
  paused: "Paused",
  downloading: "Downloading...",
  installing: "Installing...",
  waiting: "Waiting...",
  scheduled: "Scheduled",
  failed: "Error",
};

// Steam's results for an update that aren't it having gone wrong: none, paused, cancelled, suspended.
const FINE = new Set([0, 2, 3, 4]);

const errorText = (result: number) => steamText(`#Steam_AppUpdateError_${result}`, "Unknown error");

const client = () => downloadsStore.CurrentViewingRemoteClientID;
const overview = () => downloadsStore.LocalDownloadOverview;

/** Each download not yet done: the one going first, then the queue in order, then those waiting till later. */
export function downloads(): Download[] {
  try {
    const o = overview();
    const items: any[] = (downloadsStore.AllTransfers ?? []).filter((d: any) => !d.completed);
    const rank = (d: any) => (d.appid === o.update_appid ? -1 : d.queue_index >= 0 ? d.queue_index : 1e6);
    return items
      .sort((a, b) => rank(a) - rank(b))
      .map((d) => {
        const active = d.appid === o.update_appid;
        // (the one going: from Steam's overview of it, as its own Downloads page reads it)
        const [done, total]: number[] = active
          ? [o.progress?.[DOWNLOAD]?.bytes_in_progress ?? 0, o.progress?.[DOWNLOAD]?.bytes_total ?? 0]
          : (d.update_type_info ?? []).reduce(
              ([a, b]: number[], t: any) => [a + (t.progress?.[DOWNLOAD]?.bytes_in_progress ?? 0), b + (t.progress?.[DOWNLOAD]?.bytes_total ?? 0)],
              [0, 0],
            );
        const percent = Math.round(active ? (o.overall_percent_complete ?? 0) : total ? Math.trunc((done * 100) / total) : 0);
        const state: string = active ? o.update_state : "None";
        // (one paused alone is taken out of the queue, as Steam's own Pause does: not queued, nor waiting till later)
        const paused = !!(d.paused || o.paused || (d.queue_index < 0 && !d.deferred_time));
        const result = Number(d.update_result) || 0;
        const failed = !FINE.has(result);
        const st: Download["state"] = failed
          ? "failed"
          : paused
          ? "paused"
          : active && state === "Downloading"
            ? "downloading"
            : active && state !== "None"
              ? "installing"
              : d.queue_index >= 0 && !d.deferred_time
                ? "waiting"
                : "scheduled";
        const rate = active ? (o.update_network_bytes_per_second ?? 0) : 0;
        // (Steam knows a download's size only once it's started: until then it has none)
        const fetched = total ? `${bytes(done)} / ${bytes(total)}` : "";
        return {
          appid: d.appid,
          status: failed ? `Error  ·  ${errorText(result)}` : `${percent}% ${STATUS[st]}`,
          error: failed ? errorText(result) : "",
          queue: d.deferred_time ? -1 : (d.queue_index ?? -1),
          size: fetched || "Not known yet",
          state: st,
          percent,
          bytes: fetched && rate > 0 ? `${fetched} · ${bytes(rate)}/s` : fetched,
          total: total ? bytes(total) : "",
          left: remaining(active ? (o.overall_estimated_time_remaining_sec ?? -1) : -1),
        };
      });
  } catch {
    return [];
  }
}

/** One app's download, if it has one going (or waiting). */
export const downloadOf = (appid: number) => downloads().find((d) => d.appid === appid);

// △ on a download: what Steam's own Downloads page does with one. (Pause takes it out of the queue; Resume puts it at
// the front, downloads switched back on if they were all paused; Cancel takes it off the list, as its ✕
// does, though not starting the others again if they're all paused, as that also does.)
export function pauseDownload(appid: number) {
  SteamClient.Downloads.PauseAppUpdate(appid, client());
}
export function resumeDownload(appid: number) {
  if (overview().paused) SteamClient.Downloads.EnableAllDownloads(true, client());
  SteamClient.Downloads.ResumeAppUpdate(appid, client());
}
/** Installs a game as Steam's own Install does: Steam asks only what it must (which drive, its EULA), else it starts. */
export function installGame(...appids: number[]) {
  SteamClient.Installs.OpenInstallWizard(appids, client());
}
/** How much room some games take (or will): "6.5 GB" ("": Steam doesn't say). */
export async function sizeOf(appids: number[]): Promise<string> {
  const each = await Promise.all(
    appids.map(async (id) => {
      const d = await timeout(Promise.resolve(appDetailsStore.RequestAppDetails(id)), 5000, "game's size").catch(() => null);
      return Number((d as any)?.lDiskUsageBytes) || Number((d as any)?.lDiskSpaceRequiredBytes) || 0;
    }),
  );
  return each.length && each.every((b) => b > 0) ? bytes(each.reduce((a, b) => a + b, 0)) : "";
}
/** Puts a waiting one elsewhere in the queue (0 is the one going). */
export function moveDownload(appid: number, to: number) {
  SteamClient.Downloads.SetQueueIndex(appid, to, client());
}
export function allPaused(): boolean {
  try {
    return !!overview().paused;
  } catch {
    return false;
  }
}
export function pauseAll(on: boolean) {
  SteamClient.Downloads.EnableAllDownloads(!on, client());
}
export function cancelDownload(appid: number) {
  SteamClient.Downloads.RemoveFromDownloadList(appid, client());
}

const changed = signal();
export const useDownloads = changed.use;

/**
 * Read again each second while Download Management (or a download's screen) is open, so its progress moves (only
 * when it's changed). One timer however many are watching: a download's screen opened from the folder adds none.
 */
let watchers = 0;
let timer: ReturnType<typeof setInterval> | undefined;
export function watchDownloads(): () => void {
  if (!watchers++) {
    let last = JSON.stringify(downloads());
    timer = setInterval(() => {
      const now = JSON.stringify(downloads());
      if (now !== last) ((last = now), changed.notify());
    }, 1000);
  }
  let stopped = false;
  return () => {
    if (stopped) return;
    stopped = true;
    if (!--watchers) clearInterval(timer);
  };
}

// How they're getting on, for the rest of the XMB (the games' pictures, the Network column): looked at every couple of
// seconds while it's on screen, and changing only as a download's percent or state does.
const PROGRESS_MS = 2000;
let progress = new Map<number, Download>();
let progressKey = "";
const progressed = signal();

function readProgress() {
  const now = downloads();
  const key = now.map((d) => `${d.appid}:${d.state}:${d.percent}:${d.error}`).join();
  if (key === progressKey) return;
  progressKey = key;
  progress = new Map(now.map((d) => [d.appid, d]));
  progressed.notify();
}

/** Follows them while `shown()`; returns a stop. */
export function followProgress(shown: () => boolean): () => void {
  readProgress();
  const id = setInterval(() => shown() && readProgress(), PROGRESS_MS);
  return () => clearInterval(id);
}
export const useProgress = progressed.use;

/** A game's download as last looked at, if it has one that's on its way (not one scheduled for later). */
export function progressOf(appid: number): Download | undefined {
  const d = progress.get(appid);
  return d?.state === "scheduled" ? undefined : d;
}
/** The games with one. */
export const downloadingApps = (): number[] => [...progress.keys()].filter((id) => progressOf(id));

/** All of them in a few words: "2 downloads  ·  45%", "1 download  ·  Paused", "1 error". Undefined: there are none. */
export function progressSummary(): string | undefined {
  const all = [...progress.values()];
  const failed = all.filter((d) => d.state === "failed").length;
  const going = all.filter((d) => d.state !== "scheduled" && d.state !== "failed");
  const later = all.length - failed - going.length;
  const count = (n: number, what: string) => `${n} ${what}${n === 1 ? "" : "s"}`;
  const parts = going.length ? [count(going.length, "download"), progressNote()!] : [];
  if (failed) parts.push(count(failed, "error"));
  if (!parts.length && later) parts.push(`${later} scheduled`);
  return parts.length ? parts.join("  ·  ") : undefined;
}

/** The same in a word, for beside the column's icon: how far the one going has got, or that one's gone wrong. */
export function progressNote(): string | undefined {
  const all = [...progress.values()].filter((d) => d.state !== "scheduled");
  const active = all.find((d) => d.state === "downloading" || d.state === "installing");
  if (active) return `${active.percent}%`;
  if (all.some((d) => d.state === "waiting")) return "Waiting";
  if (all.some((d) => d.state === "paused")) return "Paused";
  return all.length ? "Error" : undefined;
}
