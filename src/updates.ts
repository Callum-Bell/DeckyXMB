// System Update: checks for and installs Steam / SteamOS / firmware updates through Steam's own updater
// (UpdateStore, which Steam's System settings page uses), so Steam's state and dialogs stay in step with it.
import { fetchNoCors } from "@decky/api";
import { RefObject, useEffect } from "react";
import { timeout } from "./async";
import { signal } from "./signal";

declare const SteamClient: any;

// Steam's EUpdaterState
export enum UpdateState {
  Invalid = 0,
  UpToDate = 2,
  Checking = 3,
  Available = 4,
  Applying = 5,
  ClientRestartPending = 6,
  SystemRestartPending = 7,
  RollBack = 8,
}

export const TYPE = { client: 1, system: 2, firmware: 3 };
const TYPE_NAMES: Record<number, string> = {
  1: "Steam Client",
  2: "SteamOS",
  3: "Firmware",
};

export interface UpdateStatus {
  state: UpdateState;
  available: string[]; // what can be installed ("SteamOS 3.7.13", …)
  types: number[]; // the same, by Steam's numbers for them (TYPE)
  percent: number | null; // while applying
  checked: number | null; // unix seconds of the last check
  error: string | null; // the last check or install that failed
}

const updater = (): any => (globalThis as any).UpdateStore?.m_updater ?? null;
let error: string | null = null;
const onError = async (e: { eResult: number; strMsg: string | null }) => {
  error = e.strMsg || `error ${e.eResult}`;
  changes.notify();
};

export function updateStatus(): UpdateStatus {
  const u = updater();
  const st = u?.m_updateState;
  const available: string[] = [];
  const types: number[] = [];
  for (const r of st?.update_check_results ?? []) {
    if (!r?.available) continue;
    types.push(Number(r.type));
    available.push([TYPE_NAMES[r.type] ?? "Update", String(r.version ?? "").trim()].filter(Boolean).join(" "));
  }
  let percent: number | null = null;
  let checked: number | null = null;
  try {
    percent = u?.GetProgressPercent?.() ?? null;
    checked = u?.GetLastCheckTime?.() ?? null;
  } catch {}
  return { state: st?.state ?? UpdateState.Invalid, available, types, percent, checked, error };
}

export const updatesSupported = () => !!updater();

export function checkForUpdates() {
  error = null;
  void updater()?.CheckForUpdates(onError);
  changes.notify();
}

/** Download and install what the last check found (Steam asks first itself where a firmware update needs it). */
export function installUpdates() {
  const u = updater();
  if (!u) return;
  error = null;
  // (newer clients are told apart what to install and what to look for again first: confirmed on device 2026-12)
  if (typeof u.GetRecheckAndInstallUpdateTypes === "function") void u.ApplyUpdate(u.GetRecheckAndInstallUpdateTypes(), onError);
  else void u.ApplyUpdate(u.GetAvailableTypes(), u.GetRecheckUpdateTypes(), onError);
  changes.notify();
}

/** Has Steam not restart by itself once it's installed (it can be set to, in its own settings). */
export function dontRestart() {
  const u = updater();
  if (u?.m_bAutoRestart) u.m_bAutoRestart = false;
}

/** Whether something's running that a restart would end. */
export function somethingRunning(): boolean {
  try {
    return (globalThis as any).SteamUIStore.RunningApps.length > 0;
  } catch {
    return true; // (not known: not by itself, then)
  }
}

// What's new in it: Valve's own notes, read from Steam's public news (nothing of yours is sent). Its apps, and the tag of
// each channel's notes, as Steam's own settings choose them. (Confirmed on device 2026-12.)
const NEWS = "https://api.steampowered.com/ISteamNews/GetNewsForApp/v2/?feeds=steam_community_announcements&count=30&appid=";
const NEWS_OF: Record<number, number> = { [TYPE.client]: 593110, [TYPE.system]: 1675200 };
const CHANNELS: Record<number, string> = { 3: "betachannel", 4: "betachannel", 5: "previewchannel", 6: "previewchannel" };
const MOST_NOTES = 4;

const numbers = (version: string) => (/\d+(?:\.\d+)+/.exec(version)?.[0] ?? "").split(".").map(Number);
/** Whether version `a` comes after `b`. */
export function isNewer(a: string, b: string): boolean {
  const [x, y] = [numbers(a), numbers(b)];
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}

export interface Notes {
  title: string;
  date: number; // (unix seconds)
  text: string; // as Steam has it, in BBCode
}
/** The notes of what's to be installed, the newest first: for the system, of each version since the one that's here. Throws if they can't be read. */
export async function patchNotes(types: number[]): Promise<Notes[]> {
  const found: Notes[] = [];
  for (const type of types) {
    const app = NEWS_OF[type];
    if (!app) continue;
    const r = await timeout(fetchNoCors(NEWS + app), 15000, "patch notes");
    if (!r.ok) throw new Error(`patch notes: ${r.status}`);
    const news: any[] = (await r.json())?.appnews?.newsitems ?? [];
    let wanted = news.filter((n) => n?.tags?.includes("patchnotes"));
    if (type === TYPE.system) {
      const [branch, info] = await Promise.all([SteamClient.Updates?.GetCurrentOSBranch?.(), SteamClient.System?.GetSystemInfo?.()].map((p) => Promise.resolve(p).catch(() => null)));
      const channel = CHANNELS[Number(branch?.eBranch)] ?? "stablechannel";
      wanted = wanted.filter((n) => n.tags.includes(channel) && /^SteamOS \d/i.test(n.title));
      const since = wanted.filter((n) => info?.sOSVersionId && isNewer(n.title, info.sOSVersionId));
      wanted = since.length ? since.slice(0, MOST_NOTES) : wanted.slice(0, 1);
    } else wanted = wanted.slice(0, 1);
    found.push(...wanted.map((n) => ({ title: String(n.title), date: Number(n.date) || 0, text: String(n.contents ?? "") })));
  }
  return found;
}

/** Finish an update that's waiting on a restart (of Steam, or of the system). */
export function finishUpdate() {
  const s = updateStatus().state;
  if (s === UpdateState.ClientRestartPending) SteamClient.User.StartRestart(false);
  else if (s === UpdateState.SystemRestartPending) SteamClient.System.RestartPC();
  else if (s === UpdateState.RollBack) SteamClient.System.RebootToAlternateSystemPartition();
}

// watching it: while something on screen uses it, Steam's state is looked at each second (it changes as an update runs)
const changes = signal();
let users = 0;
const watchers = new Set<RefObject<HTMLElement | null>>(); // (paused while none of them is on screen: in a game, say)
let timer: ReturnType<typeof setInterval> | undefined;
let last = "";
const key = () => JSON.stringify(updateStatus());
function start() {
  if (users++ === 0) {
    last = key();
    timer = setInterval(() => {
      if (![...watchers].some((w) => w.current && !w.current.ownerDocument.hidden)) return;
      const k = key();
      if (k !== last) {
        last = k;
        changes.notify();
      }
    }, 1000);
  }
  return () => {
    if (--users === 0) clearInterval(timer);
  };
}

/** Re-renders when the update state changes, while `on` (an element) is on screen; returns a counter that changes with it. */
export function useUpdates(on: RefObject<HTMLElement | null>): number {
  const n = changes.use();
  useEffect(() => {
    watchers.add(on);
    const stop = start();
    return () => {
      watchers.delete(on);
      stop();
    };
  }, [on]);
  return n;
}
