// Starting a game as the PS3 does. The XMB plays it: the game's art goes, the menu zooms towards you and fades, and the
// game starts with the XMB's background (and the game's music) carrying on. Steam's own pages for a game starting are
// kept off the screen meanwhile: its game page isn't gone to, and (in Game Mode) its app running page, where it shows
// the game, waits. Once the game is ready to be seen, the background goes black but for the wave's sparkles, which
// drift on, spread towards you and fade, the music fading with them; then the game is shown.
import { appRunning, closeInGame, otherGames } from "./ingame";
import { Game, launchGame } from "./library";
import { musicHold, musicRelease } from "./music";
import { closeSteamNotices, dropSteamNotices, Notice, noticesFor, noticesRead, noticeWaiting } from "./notices";
import { muteSteamSounds } from "./sound";
import { steamText } from "./steamText";
import { inGamescope, mainHistory } from "./system";

declare const SteamClient: any;

export const LAUNCH_ART_MS = 700; // the game's art fading away
export const LAUNCH_MENU_DELAY_MS = 350; // the menu zooming towards you and fading, after this
export const LAUNCH_MENU_MS = 550; // (over this)
export const LAUNCH_START_MS = LAUNCH_MENU_DELAY_MS + LAUNCH_MENU_MS; // the game started (the menu gone)
export const LAUNCH_BLACK_MS = 900; // the background going black, once the game's ready
export const LAUNCH_SPARKS_MS = 2200; // the sparkles left, then fading out (from when it starts going black); then the game
const RESET_MS = 400; // the XMB put back as it was, once the game's on show
const RUNNING_HOLD_MS = 25000; // the game shown this long after it's running, if it's never seen to be ready
const GIVE_UP_MS = 60000; // (and the XMB back, if it's never running, this long after Steam's done with starting it)
const STEAM_APPID = 769; // what has the focus while Big Picture is in front
const RUNNING = 4; // (Steam's display status)
const SILENT_MS = 10 * 60000; // (or if Steam, part way through starting it, says nothing for this long)
const WATCH_MS = 250;
const APP_RUNNING = "/apprunning"; // (in Game Mode, where Steam shows the game: Big Picture goes clear over it)
const APP_PAGE = "/library/app/";

/** The app whose window is in front (gamescope's focus, as Steam's UI sounds follow it). */
function focusedApp(): number | undefined {
  try {
    return (globalThis as any).SteamUIStore?.m_GamepadUIAudioStore?.m_currentlyFocusedAppid?.m_currentValue;
  } catch {
    return undefined;
  }
}

// Steam's requests while a game starts that put up a question (the rest it answers itself).
const ASKS = new Set([
  "ShowEula",
  "ShowLaunchOption",
  "ShowVROculusOnly",
  "RunningInstallScript",
  "KickingOtherSession",
  "SynchronizingControllerConfig",
  "SynchronizingCloud",
  "ShowDurationControl",
  "ShowCDKey",
  "ShowGameArgs",
]);
const NOTICES = "ShowInterstitials"; // it has something to tell you about the game first, if it's new (notices.ts)

/** Whether a game is running (Steam's running apps). */
export const isRunning = (g: Game): boolean => appRunning(g.appid);

/** Back to a running game, as Steam's Resume does: (in Game Mode) its app running page, and its window raised. */
function resumeGame(g: Game) {
  try {
    const store = (globalThis as any).SteamUIStore;
    if (inGamescope()) store.WindowStore.GamepadUIMainWindowInstance?.NavigateToRunningApp();
    store.SetRunningApp(g.appid);
    store.WindowStore.GetOverlayInstances?.(g.appid)?.forEach((w: any) => w?.NavigateToRunningApp?.());
    SteamClient.Apps.RaiseWindowForGame(g.gameid);
  } catch {
    /* not there */
  }
}

// The steps of a launch worth telling of, in Steam's words ("%1$s": what's being installed, or how far it's got); the rest
// (starting, the game's window coming) are just the clock going round.
const STEPS: Record<string, string> = {
  RunningInstallScript: "Running install script (%1$s)",
  ProcessingShaderCache: "Processing Vulkan shaders (%1$s%)",
  DownloadingDepots: "Downloading content (%1$s%)",
  DownloadingWorkshop: "Downloading workshop (%1$s%)",
  DelayLaunch: "Delaying launch (%1$s%)",
  SynchronizingCloud: "Synchronizing cloud",
  VerifyingFiles: "Verifying executable",
  UpdatingAppInfo: "Checking configuration",
  UpdatingDRM: "Updating executable",
  GettingLegacyKey: "Updating product key",
  ConnectingToSteam: "Connecting to Steam",
};
const COUNTED = new Set(["ProcessingShaderCache", "DownloadingDepots", "DownloadingWorkshop", "DelayLaunch"]); // with how far they've got
const STEP_AFTER_MS = 1200; // told of once it's taken this long: most are over in a moment
const STEP_POLL_MS = 500;

function stepText(task: string, details: string, percent: number): string {
  const token = `#LaunchApp_Action_${task}`;
  if (task === "RunningInstallScript" && !details) return steamText(`${token}_NoParens`, "Running install script");
  return steamText(token, STEPS[task]).replace("%1$s", COUNTED.has(task) ? String(percent) : details);
}

/** Follows a launch's steps, telling `screen` of each that takes a while. */
function followSteps(screen: LaunchScreen) {
  let after: ReturnType<typeof setTimeout> | undefined;
  let poll: ReturnType<typeof setInterval> | undefined;
  let shown = false;
  let current = 0; // (counts the steps: what's asked of Steam during one can be answered after it)
  const clear = () => {
    current++;
    clearTimeout(after);
    clearInterval(poll);
  };
  return {
    step(action: number, task: string, details: string) {
      clear();
      if (!STEPS[task]) {
        if (shown) screen.status(null);
        shown = false;
        return;
      }
      const mine = current;
      let percent = 0;
      const tell = () => {
        shown = true;
        screen.status({
          text: stepText(task, details, percent),
          ...(task === "RunningInstallScript" && { note: "Setting up for the first time. This can take a few minutes." }),
          ...(task === "ProcessingShaderCache" && { skip: () => SteamClient.Apps.ContinueGameAction(action, "SkipShaders") }),
        });
      };
      if (COUNTED.has(task)) {
        poll = setInterval(() => {
          try {
            SteamClient.Apps.GetGameActionDetails(action, (d: any) => {
              if (mine !== current) return;
              const done = Number(d?.strNumDone);
              const of = Number(d?.strNumTotal);
              const now = of > 0 && done <= of ? Math.floor((done * 100) / of) : percent;
              if (now === percent) return;
              percent = now;
              if (shown) tell();
            });
          } catch {
            /* not known */
          }
        }, STEP_POLL_MS);
      }
      if (shown) tell(); // (one after another: no gap between)
      else after = setTimeout(tell, STEP_AFTER_MS);
    },
    stop: clear,
  };
}

// (one for each XMB there is, the last the one in front: over a game, its own)
const animators: ((g: Game) => void)[] = [];

/**
 * Starts a game (or, already running, goes back to it): with the XMB's animation if it's on screen, or else straight away.
 * Any other that's running is left running, as Steam does.
 */
export function startGame(g: Game) {
  aborts.get(g.appid)?.(); // (wanted after all)
  const animate = animators[animators.length - 1];
  if (isRunning(g)) {
    closeInGame();
    resumeGame(g);
  } else if (animate) animate(g);
  else launchGame(g);
}

/** The XMB's animation, while it's on screen. Returns what takes it off. */
export function setLaunchAnimator(fn: (g: Game) => void) {
  animators.push(fn);
  return () => {
    const at = animators.lastIndexOf(fn);
    if (at >= 0) animators.splice(at, 1);
  };
}

/** What the XMB does as the game comes: goes black but for the sparkles, and is put back as it was after. */
export interface LaunchScreen {
  dark(): void;
  done(): void;
  notice(n: LaunchNotice): void;
  status(s: LaunchStep | null): void;
}

/** What Steam's doing before the game comes, when it takes a while. */
export interface LaunchStep {
  text: string;
  note?: string;
  skip?: () => void; // it can be skipped
}

/** What Steam has to say about a game before it starts: it waits to be told to go on, or not to. */
export interface LaunchNotice {
  notices: Notice[];
  accept(never: boolean): void; // never: not to be told of these for other games either
  refuse(): void;
}

/**
 * Starts the game with the XMB left on screen. Big Picture's page changes are held meanwhile: to the game's page,
 * dropped; to the app running page (Game Mode's showing the game), kept till the XMB has gone black. A question or
 * error from Steam puts the XMB straight back, to be seen. Returns what gives it up (not once the game's ready).
 */
export function launchBehindXMB(g: Game, screen: LaunchScreen): () => void {
  const history = mainHistory();
  if (!history) {
    screen.done();
    launchGame(g);
    return () => {};
  }
  musicHold();
  muteSteamSounds(true);
  const handles: { unregister?: () => void }[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  let held: (() => void) | null = null; // the app running page, waiting
  let showing = false;
  let finished = false;
  let action: number | undefined; // Steam's own id for this launch
  let noticeDue = false; // Steam's been asked for its notices: one in its queue, or its going to the game's page, is it showing one
  let giveUp: ReturnType<typeof setTimeout>;
  let starting = false; // Steam's at its steps before the game
  // Games left running beside it: theirs aren't its window, and with one Steam doesn't go to the new one by itself.
  const others = otherGames(g.appid).map((o) => o.appid);
  const up = () => others.length > 0 && isRunning(g) && Number(g.overview?.local_per_client_data?.display_status) === RUNNING;
  const waitForGame = (ms = GIVE_UP_MS) => {
    clearTimeout(giveUp);
    giveUp = setTimeout(() => finish(showing), ms);
  };
  const steps = followSteps(screen);

  // The game's ready: the XMB goes black but for the sparkles, the music fading with them, then the game is shown.
  const show = () => {
    if (showing || finished) return;
    showing = true;
    steps.stop();
    screen.dark();
    musicRelease(LAUNCH_SPARKS_MS);
    timers.push(setTimeout(() => finish(true), LAUNCH_SPARKS_MS));
  };
  const unpatch = holdPages(history, (path, go) => {
    if (path.startsWith(APP_PAGE)) {
      if (noticeDue) void showNotices();
      return true;
    }
    if (path !== APP_RUNNING) return false;
    held = go;
    show();
    return true;
  });
  // The game's notices shown by the XMB, and Steam told to go on once they're read (as its own do); one that isn't known
  // here is left to Steam, on the game's page.
  const showNotices = async () => {
    noticeDue = false;
    const id = action;
    const notices = await noticesFor(g.appid);
    if (finished) return;
    if (!notices || id === undefined) {
      finish(false);
      history.push(APP_PAGE + g.appid);
      return;
    }
    const goOn = (never = false) => {
      if (closeSteamNotices(g.appid, never)) return;
      try {
        SteamClient.Apps.ContinueGameAction(id, NOTICES);
        (globalThis as any).SteamUIStore?.SetRunningApp?.(g.appid);
      } catch {
        finish(false);
      }
    };
    if (!notices.length) return goOn();
    screen.notice({
      notices,
      accept: (never) => {
        if (finished) return;
        noticesRead(notices, g.appid, never);
        goOn(never);
      },
      refuse: () => abort(),
    });
  };
  const finish = (shown: boolean) => {
    if (finished) return;
    finished = true;
    clearTimeout(giveUp);
    steps.stop();
    clearInterval(watch);
    timers.forEach(clearTimeout);
    for (const h of handles) {
      try {
        h?.unregister?.();
      } catch {
        /* gone */
      }
    }
    unpatch();
    muteSteamSounds(false);
    if (!showing) musicRelease();
    const go = held;
    held = null;
    go?.();
    if (shown && others.length && isRunning(g)) resumeGame(g);
    if (shown) setTimeout(() => screen.done(), RESET_MS);
    else screen.done();
  };

  // Ready once its window is in front of Big Picture (outside Game Mode, where it comes in front by itself); and if Steam
  // got to its game page anyway, back from it.
  let back = 0;
  const watch = setInterval(() => {
    if (noticeDue && noticeWaiting()) void showNotices();
    const app = focusedApp();
    if ((app && app !== STEAM_APPID && !others.includes(app)) || up()) show();
    const path: string | undefined = history.location?.pathname;
    if (path?.startsWith(APP_PAGE) && Date.now() - back > 3 * WATCH_MS) {
      back = Date.now();
      try {
        history.goBack();
      } catch {
        /* stays */
      }
    }
  }, WATCH_MS);
  const on = (register: () => any) => {
    try {
      const h = register();
      if (h) handles.push(h);
    } catch {
      /* not there */
    }
  };
  // (Steam may be a good while at it, installing what the game needs: it isn't given up on till it's done, or has long said nothing)
  on(() =>
    SteamClient.Apps.RegisterForGameActionStart((id: number, game: string) => {
      if (String(game) !== String(g.gameid)) return;
      action = id;
      starting = true;
      waitForGame(SILENT_MS);
    }),
  );
  on(() =>
    SteamClient.Apps.RegisterForGameActionEnd((id: number) => {
      if (id !== action || finished) return;
      starting = false;
      waitForGame();
    }),
  );
  on(() =>
    SteamClient.Apps.RegisterForGameActionTaskChange((id: number, game: string, _action: string, task: string, details: string) => {
      if (id !== action && String(game) !== String(g.gameid)) return;
      if (starting && !finished) waitForGame(SILENT_MS);
      steps.step(id, task, details ?? "");
    }),
  );
  // (or a while after it's running, if it's never seen to be ready)
  on(() =>
    SteamClient.GameSessions.RegisterForAppLifetimeNotifications((n: any) => {
      if (n?.bRunning) timers.push(setTimeout(show, RUNNING_HOLD_MS));
    }),
  );
  // Steam has something to ask or tell (a launch option, a cloud conflict, an error): it has to be seen.
  on(() =>
    SteamClient.Apps.RegisterForGameActionUserRequest((id: number, game: string, _action: string, request: string) => {
      if (id !== action && game && String(game) !== String(g.gameid)) return; // (another game's)
      noticeDue = request === NOTICES;
      if (noticeDue) action = id;
      if (ASKS.has(request)) finish(false);
    }),
  );
  on(() => SteamClient.Apps.RegisterForGameActionShowError(() => finish(false)));
  const abort = () => {
    if (showing || finished) return;
    held = null; // (not to the game's page)
    finish(false);
    abortLaunch(g, action);
  };
  waitForGame();
  if (!launchGame(g)) finish(false);
  return abort;
}

const LATE_START_MS = 1500;
const ABORT_MS = 15000; // a launch given up: its game stopped if it still comes up, for this long
const aborts = new Map<number, () => void>(); // those being watched for, by app id: what stops it

/** Gives up a launch: Steam's own steps before the game, and the game itself, now or if it's already on its way. */
function abortLaunch(g: Game, action?: number) {
  try {
    if (action !== undefined) SteamClient.Apps.CancelGameAction(action);
    else SteamClient.Apps.CancelLaunch(g.gameid);
  } catch {
    /* past that */
  }
  dropSteamNotices();
  aborts.get(g.appid)?.();
  const since = Date.now();
  const until = Date.now() + ABORT_MS;
  let asked = false;
  const look = () => {
    if (isRunning(g) && !asked) {
      asked = true;
      try {
        SteamClient.Apps.TerminateApp(String(g.gameid), false);
      } catch (e) {
        console.warn("[DeckyXMB] launch not stopped", e);
      }
    }
    if (asked || Date.now() > until) stop();
  };
  const id = setInterval(look, WATCH_MS);
  // Started again since, from one of Steam's own pages say: wanted after all. (One given up before Steam told of it: it
  // can still tell of it a moment after.)
  let restarts: { unregister?: () => void } | undefined;
  try {
    restarts = SteamClient.Apps.RegisterForGameActionStart((started: number, game: string) => {
      if (String(game) !== String(g.gameid) || started === action) return;
      if (action === undefined && Date.now() - since < LATE_START_MS) {
        action = started;
        SteamClient.Apps.CancelGameAction(started);
      } else stop();
    });
  } catch {
    /* not told */
  }
  const stop = () => {
    clearInterval(id);
    restarts?.unregister?.();
    if (aborts.get(g.appid) === stop) aborts.delete(g.appid);
  };
  aborts.set(g.appid, stop);
  look();
}

/**
 * Holds Big Picture's page changes: `hold` is asked about each (with what makes it), and returns true to keep it back.
 * Returns what puts them back.
 */
function holdPages(history: any, hold: (path: string, go: () => void) => boolean): () => void {
  const saved = (["push", "replace"] as const).map((m) => ({ m, own: Object.prototype.hasOwnProperty.call(history, m), fn: history[m] }));
  for (const { m, fn } of saved) {
    history[m] = function (to: any, ...rest: unknown[]) {
      const go = () => fn.call(history, to, ...rest);
      const path = typeof to === "string" ? to.split(/[?#]/)[0] : to?.pathname;
      if (typeof path === "string" && hold(path, go)) return;
      return go();
    };
  }
  return () => {
    for (const { m, own, fn } of saved) {
      if (own) history[m] = fn;
      else delete history[m];
    }
  };
}
