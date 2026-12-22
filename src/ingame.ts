// The XMB over a running game, as the PS3 shows it when the PS button is pressed: here the Steam button.
// Steam keeps its /apprunning page, clear, over the game: in Game Mode in Big Picture's own window, and in Big Picture on
// the desktop in a window of the game's own (Steam's overlay). The XMB is drawn on it (index.tsx), and Steam asked meanwhile
// to show that page over the game and give it the controller, as it does for its own pages over one (its composition state).
// Steam's button is taken only then, on that page: anywhere else, or with a menu of Steam's open, it does what it always did.
// (Names confirmed on device 2026-12.)
import { toaster } from "@decky/api";
import { getSettings } from "./settings";
import { signal } from "./signal";
import { playSound } from "./sound";
import { watchHold } from "./steamButton";

declare const SteamClient: any;

export const IN_GAME_ROUTE = "/apprunning";
export const HOME_ROUTE = "/library/home";
const OVERLAY = 2; // Steam's composition states: Hidden, Notification, Overlay, Opaque, OverlayKeyboard
const REQUEST = "DeckyXMB";
const REQUEST_EDITOR = "DeckyXMB-editor";
const RETURN_HOLD_MS = 1000; // back from the layout editor: till the XMB has asked for itself
const HOME_PRESS_MS = 800; // (what the Steam button does to the page comes a moment after it)
const SHORTCUT = 1073741824; // (a non-Steam game's app type)
const STEAM_APPID = 769; // (what's focused while Big Picture's in front)
const MAIN_MENU = 1; // Steam's side menus: its main menu, and Quick Access (2)
const WATCH_MS = 1000;
const JUST_OPENED_MS = 700; // (Steam opening its menu as its overlay comes up, for the same press: not over the XMB)
const HOME_MS = 1500; // (then this long for Steam to be back on the home screen, where the next one's started from)
const QUIT_WAIT_MS = 30000; // a game quit to start another: waited for this long at most

const steamUI = (): any => (globalThis as any).SteamUIStore;

/** Steam's windows that can be over a game: Big Picture's, and each game's overlay (outside Game Mode). */
function gameWindows(): any[] {
  try {
    const store = steamUI().WindowStore;
    const main = store.GamepadUIMainWindowInstance;
    return [...new Set([main, ...(store.SteamUIWindows ?? [])])].filter((w) => w?.MenuStore && (w === main || w.IsGamepadUIOverlayWindow?.()));
  } catch {
    return [];
  }
}

/** The game a window's over (its app id), if there's one. */
const gameOf = (win: any): number | undefined => Number(win?.MainRunningAppID) || undefined;

/** Whether an app's running. */
export function appRunning(appid: number): boolean {
  try {
    return steamUI().RunningApps.some((a: any) => a?.appid === appid);
  } catch {
    return false;
  }
}

/** The games running besides this one (not the tools and the like Steam counts as running). */
export function otherGames(appid: number): { appid: number; name: string }[] {
  try {
    return steamUI()
      .RunningApps.filter((a: any) => a?.appid !== appid && (a.app_type & 1 || a.app_type === SHORTCUT))
      .map((a: any) => ({ appid: a.appid, name: String(a.display_name ?? "") }));
  } catch {
    return [];
  }
}

let openIn: any = null; // the window the XMB's open in, over its game
let menuPad: number | null = null; // the menu for the button held is what's open, for this controller (null: the XMB)
let openedAt = 0;
let resumed = false; // opened again where it was left (back from the layout editor), not afresh on the game
let homePressedAt = 0; // when the Steam button was last pressed
const changed = signal();

function setOpen(win: any, again = false, pad: number | null = null) {
  if (openIn === win && menuPad === pad) return;
  menuPad = pad;
  resumed = again;
  openIn = win;
  openedAt = Date.now();
  changed.notify();
}

export const closeInGame = () => setOpen(null);
/** What closes it only where it's open now (it can be opened over another game before this one's is taken down). */
export function inGameCloser(): () => void {
  const win = openIn;
  return () => {
    if (openIn === win) closeInGame();
  };
}

// The menu for the button held, over the home screen's XMB (no game: just the system and the controller).
let homeReady = false; // (the XMB's there to show it over, not starting a game or the like)
let homePad: number | null = null; // it's open, for this controller
const homeChanged = signal();

export function useHomeMenu(): number | null {
  homeChanged.use();
  return homePad;
}
function setHomeMenu(pad: number | null) {
  if (homePad === pad) return;
  homePad = pad;
  openedAt = Date.now();
  homeChanged.notify();
}
export const closeHomeMenu = () => setHomeMenu(null);
export function setHomeReady(on: boolean) {
  homeReady = on;
  if (!on) closeHomeMenu();
}

// The Steam button pressed on the home screen: Steam's menu, unless what's open there (the Store) has a use for it.
let homePress: (() => boolean) | null = null;
/** `press`: whether it's been used. Returns what gives it back. */
export function takeHomePress(press: () => boolean): () => void {
  homePress = press;
  return () => {
    if (homePress === press) homePress = null;
  };
}

/** Whether the home screen's XMB is what's in front (not a game over it, nor one of Steam's menus). */
function atHome(): boolean {
  try {
    const win = steamUI().WindowStore.GamepadUIMainWindowInstance;
    return (
      homeReady &&
      getSettings().enabled &&
      win.m_history?.location?.pathname === HOME_ROUTE &&
      win.MenuStore.GetOpenSideMenu() === 0 &&
      win.CompositionStateStore.GetCurrentlyFocusedAppidSubscribableValue().Value === STEAM_APPID &&
      // (on the desktop a game can be in front of Big Picture, on its home screen or not)
      (win.BrowserWindow.document.hasFocus() || !gameWindows().some(canOpen))
    );
  } catch {
    return false;
  }
}

/** The window the XMB is open in (Steam's own object for it), over a game; re-renders as it's opened and closed. */
export function useInGameWindow(): { browser: Window; appid: number; resumed: boolean; menuPad: number | null } | null {
  changed.use();
  const appid = gameOf(openIn);
  return openIn && appid ? { browser: openIn.BrowserWindow, appid, resumed, menuPad } : null;
}

/** Whether the Steam button is the XMB's now: a game's on screen (not still starting), with no menu of Steam's over it. */
function canOpen(win: any): boolean {
  try {
    const s = getSettings();
    const app = gameOf(win);
    return (
      s.enabled &&
      s.inGame &&
      !!app &&
      win.m_history?.location?.pathname === IN_GAME_ROUTE &&
      win.MenuStore.GetOpenSideMenu() === 0 &&
      win.CompositionStateStore.BHasAnyFocusableWindowsForAppID(app)
    );
  } catch {
    return false;
  }
}

/** The controller goes to what's now shown over the game. */
export function focusInGame() {
  try {
    openIn?.FocusApplicationRoot?.();
  } catch {
    /* it has it */
  }
}

/** Has Steam show the XMB's window over its game, the controller going to it, till what's returned is called. */
export function overGame(): () => void {
  const win = openIn;
  const store = win?.CompositionStateStore;
  const app = gameOf(win);
  // (games that pause themselves under Steam's overlay do so under this too; a game's own overlay window tells it itself)
  const tell = (on: boolean) => {
    try {
      if (!win.IsGamepadUIOverlayWindow?.()) SteamClient.System.NotifyGameOverlayStateChanged(on, app);
    } catch {
      /* not told */
    }
  };
  let asked = false;
  let watch: { unregister?: () => void } | undefined;
  try {
    store.AddMinimumCompositionStateRequest(OVERLAY, REQUEST);
    asked = true;
    tell(true);
    win.HeaderStore?.IncrementHideHeader?.(); // (Steam's own clock and battery: the XMB has its bar there)
    win.FocusApplicationRoot?.();
    // (Steam's overlay put away some other way, from the keyboard say: the XMB with it)
    watch = SteamClient.Overlay?.RegisterForOverlayActivated?.(
      (_pid: number, appid: number, active: boolean, byUser: boolean) => appid === app && !active && byUser && openIn === win && closeInGame(),
    );
  } catch (e) {
    console.warn("[DeckyXMB] not shown over the game", e);
  }
  return () => {
    // (each on its own: the game's window may be gone already, and the rest's still to be done)
    const undo = (f: () => void) => {
      try {
        f();
      } catch {
        /* gone with it */
      }
    };
    undo(() => watch?.unregister?.());
    if (!asked) return;
    undo(() => store.RemoveMinimumCompositionStateRequest(OVERLAY, REQUEST));
    tell(false);
    undo(() => win.HeaderStore?.DecrementHideHeader?.());
  };
}

/** Puts `make(what was there)` in place of an object's method; returns what puts it back. */
function wrap(target: any, name: string, make: (next: (...a: any[]) => any) => (...a: any[]) => any): () => void {
  const own = Object.prototype.hasOwnProperty.call(target, name);
  const was = target[name];
  let on = true;
  const mine = make(was);
  // (another plugin may wrap this in turn: then it's left there, passing straight through)
  const put = function (this: any, ...a: any[]) {
    return (on ? mine : was).apply(this, a);
  };
  Object.defineProperty(target, name, { configurable: true, writable: true, enumerable: own, value: put });
  return () => {
    on = false;
    if (target[name] !== put) return;
    if (own) target[name] = was;
    else delete target[name];
  };
}

/** Takes the Steam button in a window of Steam's; `used()`: a press Steam tells of now is the end of it held down. */
function hook(win: any, used: () => boolean): () => void {
  let pressed = false; // (in the Steam button's own handling: Steam opens its main menu from there last)
  const undo = [
    wrap(
      win,
      "OnHomeButtonPressed",
      (next) =>
        function (this: any) {
          pressed = true;
          homePressedAt = Date.now();
          try {
            return next.call(this);
          } finally {
            pressed = false;
          }
        },
    ),
    wrap(
      win.MenuStore,
      "ToggleSideMenu",
      (next) =>
        function (this: any, menu: number, ...rest: any[]) {
          const ours = openIn === win && win.MenuStore.GetOpenSideMenu() === 0;
          if (pressed && ours && menuPad !== null && used()) return;
          if (pressed && menu === MAIN_MENU && homePad !== null && !openIn) {
            if (used()) return;
            playSound("back");
            return closeHomeMenu();
          }
          if (pressed && menu === MAIN_MENU && !openIn && homePress && atHome() && (used() || homePress())) return;
          if (pressed && menu === MAIN_MENU && (ours || canOpen(win))) {
            playSound(ours ? "back" : "options");
            setOpen(ours ? null : win);
            return;
          }
          return next.call(this, menu, ...rest);
        },
    ),
    // (Steam's main menu opened from the XMB: it takes its place)
    wrap(
      win.MenuStore,
      "OpenSideMenu",
      (next) =>
        function (this: any, menu: number, ...rest: any[]) {
          closeHomeMenu();
          if (menu === MAIN_MENU && openIn === win) {
            if (Date.now() - openedAt < JUST_OPENED_MS) return;
            closeInGame();
          }
          return next.call(this, menu, ...rest);
        },
    ),
  ];
  return () => undo.forEach((u) => u());
}

/** Takes the Steam button while the plugin's loaded (Steam's windows come and go: a game's overlay with the game). */
export function watchSteamButton(): () => void {
  const hooked = new Map<any, () => void>();
  // (held: its menu, in place of the XMB if that's open)
  const holder = () => (openIn && openIn.MenuStore.GetOpenSideMenu() === 0 ? openIn : gameWindows().find(canOpen));
  const hold = watchHold(
    () => !!openIn || atHome() || !!holder(),
    (pad) => {
      const home = !openIn && atHome();
      const win = home ? null : holder();
      if (!home && !win) return;
      playSound("options");
      if (home) setHomeMenu(pad);
      else setOpen(win, false, pad);
    },
  );
  const used = () => hold.heldNow() || Date.now() - openedAt < JUST_OPENED_MS;
  const look = () => {
    const now = gameWindows();
    for (const [win, unhook] of hooked) {
      if (now.includes(win)) continue;
      unhook();
      hooked.delete(win);
      if (openIn === win) closeInGame();
      stopReturn?.();
    }
    for (const win of now) {
      if (hooked.has(win)) continue;
      try {
        hooked.set(win, hook(win, used));
      } catch (e) {
        hooked.set(win, () => {}); // (not tried over and over)
        console.warn("[DeckyXMB] Steam button not taken", e);
      }
    }
    hold.check();
  };
  look();
  const id = setInterval(look, WATCH_MS);
  return () => {
    clearInterval(id);
    hold.stop();
    hooked.forEach((unhook) => unhook());
    stopReturn?.();
    cancelWaitingGame();
    closeHomeMenu();
    closeInGame();
  };
}

let stopReturn: (() => void) | undefined;

/**
 * Opens the XMB again once Steam's layout editor is backed out of. Left with the Steam button it's the game instead, to try
 * the layout in (Steam's own: the button goes back to the editor after). Steam's overlay is kept up while the editor's
 * open, or it would be put away and brought back between the two.
 */
function returnFromEditor(win: any, appid: number) {
  stopReturn?.();
  const pad = menuPad; // (from the menu for the button held: back to that)
  const editor = `/app/${appid}/controllerconfigurator`;
  let inEditor = false;
  let held = false;
  const hold = (on: boolean) => {
    if (held === on) return;
    held = on;
    try {
      const store = win.CompositionStateStore;
      if (on) store.AddMinimumCompositionStateRequest(OVERLAY, REQUEST_EDITOR);
      else store.RemoveMinimumCompositionStateRequest(OVERLAY, REQUEST_EDITOR);
    } catch {
      /* the window's gone */
    }
  };
  const unlisten = win.m_history.listen((to: any, action: string) => {
    const was = inEditor;
    inEditor = !!to?.pathname?.startsWith(editor);
    if (inEditor) return hold(true);
    if (!was || to?.pathname !== IN_GAME_ROUTE || action !== "POP" || Date.now() - homePressedAt < HOME_PRESS_MS) return hold(false);
    stop(RETURN_HOLD_MS);
    if (appRunning(appid)) setOpen(win, true, pad);
  });
  const stop = (releaseAfter = 0) => {
    unlisten();
    if (stopReturn === stop) stopReturn = undefined;
    if (releaseAfter) setTimeout(() => hold(false), releaseAfter);
    else hold(false);
  };
  stopReturn = stop;
}

/**
 * Steam's controller layout editor for a game, in the window the XMB's open in (which it takes the place of).
 * The XMB isn't closed first, or Steam's overlay would be put away before the page is there.
 */
export function openControllerSettings(appid: number) {
  try {
    returnFromEditor(openIn, appid);
    openIn.Navigator.ControllerConfigurator.Main(appid);
  } catch {
    try {
      SteamClient.Apps.ShowControllerConfigurator(appid);
    } catch (e) {
      console.warn("[DeckyXMB] controller settings not opened", e);
    }
  }
}

/** Quits a game, as Steam's Exit Game does. */
export function quitGame(appid: number) {
  try {
    const gameid = steamUI().RunningApps.find((a: any) => a?.appid === appid)?.gameid;
    if (gameid) SteamClient.Apps.TerminateApp(String(gameid), false);
  } catch (e) {
    console.warn("[DeckyXMB] game not quit", e);
  }
}

let quitting: { name: string; stop: () => void } | null = null; // the game waiting for others to quit
const quitChanged = signal();

/** The game waiting for others to quit before it starts (its name), if there's one; re-renders as that changes. */
export function useWaitingGame(): string | null {
  quitChanged.use();
  return quitting?.name ?? null;
}

/** It isn't started after all (what's quitting still quits). */
export function cancelWaitingGame() {
  quitting?.stop();
  quitting = null;
  quitChanged.notify();
}

/** Quits games, then does `then`, to start `name`, once they're gone; not at all if one doesn't go. One at a time: the last asked for. */
export function quitGamesThen(appids: number[], name: string, then: () => void) {
  cancelWaitingGame();
  const until = Date.now() + QUIT_WAIT_MS;
  appids.forEach(quitGame);
  let home: ReturnType<typeof setTimeout> | undefined;
  const id = setInterval(() => {
    if (appids.some(appRunning)) {
      if (Date.now() < until) return;
      cancelWaitingGame();
      toaster.toast({ title: `${name} wasn't started`, body: "The game that's running didn't quit." });
      return;
    }
    clearInterval(id);
    home = setTimeout(() => {
      cancelWaitingGame();
      then();
    }, HOME_MS);
  }, 500);
  quitting = {
    name,
    stop: () => {
      clearInterval(id);
      clearTimeout(home);
    },
  };
  quitChanged.notify();
}
