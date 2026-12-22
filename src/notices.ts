// What Steam tells you before a game's first start: that its text is small on the Deck, that its launcher needs the
// trackpad, that the keyboard has to be opened by hand. Steam shows them on the game's page, which the XMB keeps off the
// screen while a game starts (launch.ts), so they're shown here instead, in Steam's own words (its translations).
// Which are waiting is read from Steam's own queue of them; if that can't be found, worked out from what Steam knows of the game.
// (Names confirmed on device 2026-12.)
import { steamText } from "./steamText";
import { findExport, lookup } from "./webpack";

export type NoticeKey = "STEAM" | "L1" | "R2" | "Right Stick" | "Right Trackpad / Stick" | "face-lf";

export interface Notice {
  id: string;
  title: string;
  text: string;
  tips: [string, NoticeKey[]][]; // what to press for what
}

const PREFIX = "#ControllerConfigurator_Interstitial_";
const KEY = "DeckyXMB.notices";

/** Steam's own wording. (Labels end in a colon there: left out.) */
const words = (token: string, english: string) => steamText(PREFIX + token, english).replace(/\s*[:：]$/, "");

export const dontShowAgain = () => words("DontShowAgain", "Don't show this on future games");

const onDeck = () => /Steam Deck/.test(navigator.userAgent);

const keyboard = (token: string): [string, NoticeKey[]] => [words(token, "Open the On-Screen Keyboard"), ["STEAM", "face-lf"]];

// Each with Steam's number for it, and the property of the game's that calls for it, in Steam's order.
const KINDS: { kind: number; property: string; make: () => Notice }[] = [
  {
    kind: 5,
    property: "requires_non_controller_launcher_nav",
    make: () => ({
      id: "launcher",
      title: words("AppLauncherInteractionIssues_Title", "Launchers"),
      text: onDeck()
        ? words(
            "AppLauncherInteractionIssues_DescA1",
            "This game's launcher does not support controller input. You can use the trackpad or touch screen to interact with it.",
          )
        : words(
            "AppLauncherInteractionIssues_DescA1_NonDeck",
            "This game's launcher does not support controller input. You can use the Guide Button chord to interact with it",
          ),
      tips: [
        ...(onDeck()
          ? []
          : ([
              [words("AppLauncherInteractionIssues_DescA4", "Move the mouse with"), ["STEAM", "Right Stick"]],
              [words("AppLauncherInteractionIssues_DescA5", "Click mouse with"), ["STEAM", "R2"]],
            ] as Notice["tips"])),
        keyboard("AppLauncherInteractionIssues_DescA2"),
        [words("AppLauncherInteractionIssues_DescA3", "Hold to magnify small text"), ["STEAM", "L1"]],
      ],
    }),
  },
  {
    kind: 3,
    property: "requires_manual_keyboard_invoke",
    make: () => ({
      id: "keyboard",
      title: words("AppRequiresOSK_Title", "On-Screen Keyboard"),
      text: words("AppRequiresOSK_DescA1", "To enter text in this game, you'll need to open the On-Screen Keyboard manually."),
      tips: [keyboard("AppRequiresOSK_DescA2")],
    }),
  },
  {
    kind: 6,
    property: "small_text",
    make: () => ({
      id: "small-text",
      title: words("AppHasSmallText_Title", "Magnifier Tool"),
      text: onDeck()
        ? words("AppHasSmallText_DescA1", "This game has small text that may be hard to read on Deck.")
        : words("AppHasSmallText_DescA1NonDeck", "This game has small text that may be hard to read on your screen."),
      tips: [
        [words("AppHasSmallText_DescA2", "Hold to magnify"), ["STEAM", "L1"]],
        [words("AppHasSmallText_DescA3", "Pan magnifier view"), [onDeck() ? "Right Trackpad / Stick" : "Right Stick"]],
      ],
    }),
  },
];

interface Seen {
  games: Record<string, number[]>; // notice → the games it's been read for
  never: string[]; // not to be shown for any
}

function seen(): Seen {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { games: s.games ?? {}, never: s.never ?? [] };
  } catch {
    return { games: {}, never: [] };
  }
}

// Steam's queue of notices waiting to be read.
const queue = lookup<any>(() =>
  findExport("AddInterstitialToQueue", (v) => typeof v === "object" && typeof v.AddInterstitialToQueue === "function" && typeof v.CloseInterstitials === "function"),
);

/** The notices Steam has waiting, by its numbers for them; null if its queue can't be read. */
function waiting(): number[] | null {
  try {
    const q = queue();
    return q ? (q.GetVisibleInterstitials ?? []).map((n: any) => Number(n.m_eInterstitial)) : null;
  } catch {
    return null;
  }
}

export const noticeWaiting = () => !!waiting()?.length;

/** Closes Steam's notices as read, which has it go on with the launch; false if it couldn't be told (its launch has to be). */
export function closeSteamNotices(appid: number, never: boolean): boolean {
  if (!noticeWaiting()) return false;
  try {
    queue().CloseInterstitials(appid, false, never);
    return true;
  } catch (e) {
    console.warn("[DeckyXMB] Steam's notices not closed", e);
    return false;
  }
}

/** Takes Steam's notices away unread (the launch they're for is given up), so they aren't taken for the next game's. */
export function dropSteamNotices() {
  try {
    if (noticeWaiting()) queue().ClearInterstitials();
  } catch (e) {
    console.warn("[DeckyXMB] Steam's notices not taken away", e);
  }
}

/**
 * The notices to show for a game Steam has one for: none if they've all been read; null if it isn't one of these (Steam
 * has others, about VR or a controller that's needed, say), or one of them isn't, so it has to be shown by Steam.
 */
export async function noticesFor(appid: number): Promise<Notice[] | null> {
  const s = seen();
  const unread = (all: Notice[]) => all.filter((n) => !s.never.includes(n.id) && !s.games[n.id]?.includes(appid));
  const ids = waiting();
  if (ids?.length) {
    const kinds = ids.map((id) => KINDS.find((k) => k.kind === id));
    return kinds.every((k) => !!k) ? unread(kinds.map((k) => k!.make())) : null;
  }
  let known: any;
  try {
    known = (await (globalThis as any).appDetailsStore?.RequestAppDetails?.(appid))?.deckDerivedProperties;
  } catch {
    /* not known */
  }
  const all = KINDS.filter((k) => known?.[k.property]).map((k) => k.make());
  return all.length ? unread(all) : null;
}

/** Read for this game; `never`: not to be shown for others either. */
export function noticesRead(notices: Notice[], appid: number, never: boolean) {
  const s = seen();
  for (const { id } of notices) {
    s.games[id] = [...new Set([...(s.games[id] ?? []), appid])];
    if (never) s.never = [...new Set([...s.never, id])];
  }
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* shown again next time */
  }
}
