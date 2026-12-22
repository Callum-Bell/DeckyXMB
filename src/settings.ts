import { call } from "@decky/api";
import { signal } from "./signal";
import type { DateFormat, TimeFormat } from "./datetime";

export type ThemeKey = "monthly" | "silver" | "gold" | "lime" | "pink" | "green" | "magenta" | "teal" | "blue" | "violet" | "amber" | "brown" | "red";

/** The columns a game can be moved to, besides its own. */
export type MovedTo = "music" | "video" | "network";
export interface Settings {
  enabled: boolean;
  theme: ThemeKey;
  wave: boolean;
  backgrounds: boolean; // fade in the selected game's art
  gameArt: "capsule" | "logo"; // a game drawn as its capsule art, or as its logo (Theme Settings > Game Icons)
  clock: boolean;
  inGame: boolean; // the Steam button in a game opens the XMB over it, as the PS button did
  sounds: boolean;
  gameConfirm: "launch" | "menu" | "page"; // what ✕ does on a game (△ opens its options); renamed from gameAction, so the new default applies
  installedOnly: boolean; // Game column shows installed games only
  // Folders in the Game column besides All Games (△ there to choose): Favorites, installed games, Steam's other collections
  gameFavorites: boolean;
  storeHideOwned: boolean; // what you have left out of them
  seasonal: boolean; // what's put up for the time of year: snow on the Store in winter
  storeList: boolean; // the Store's categories as lists, not grids (its View Mode)
  addOnsList: boolean; // and a game's add-ons
  gameInstalled: boolean;
  gameCollections: boolean;
  movedGames: Record<string, MovedTo>; // games moved to other columns (by app id), out of the Game column
  trophyCollection: "xmb" | "page"; // how a game's trophies were last shown (△ switches): listed in the XMB (as the PS3), or the trophy page
  trophyGroups: boolean; // Group Content (△ on a game's trophies): its trophies by the DLC they came with (Steam Hunters' groups)
  trophyHidden: number[]; // games hidden from Trophy Collection (△ on one: Hide Game), besides those found to have no achievements
  trophyShowHidden: boolean; // Trophy Collection lists its hidden games too (△ on a game: Show Hidden Games)
  trophySort: "original" | "name" | "newest" | "oldest" | "unearned" | "grade"; // a game's trophies, in the XMB (△ > Sort By) and on the trophy page (□): as the game lists them, by name, by when earned (or those not yet earned first, then the latest earned), or rarest first
  music: boolean; // play the game's ThemeDeck track while it's selected
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  customTheme: string; // an installed PS3 theme's id; "" = Original (the wave)
  brightness: string; // the background dimmed by this many steps: "0" (Normal) to "5" (-5)
  deepBlacks: "off" | "on"; // an installed theme's background with video levels (16 is black), as PS3 footage often shows it
  themeResolution: "native" | "1080p"; // an animated theme drawn at the screen's resolution, or at most 1080p (scaled up: less work)
  profileColour: string; // your colour (your profile, and your entry atop Friends): one of the PS3's twenty; "" = none chosen
  controllerGlyphs: string; // the button images shown throughout Steam: "ds2" / "ds3" (DualShock 2 / 3), or "steam" (Steam's own)
}

export const DEFAULTS: Settings = {
  enabled: true,
  theme: "monthly",
  wave: true,
  backgrounds: true,
  gameArt: "capsule",
  clock: true,
  inGame: true,
  sounds: true,
  gameConfirm: "launch",
  installedOnly: true,
  gameFavorites: false,
  storeHideOwned: false,
  seasonal: true,
  storeList: false,
  addOnsList: false,
  gameInstalled: false,
  gameCollections: false,
  movedGames: {},
  trophyCollection: "xmb",
  trophyGroups: true,
  trophyHidden: [],
  trophyShowHidden: false,
  trophySort: "original",
  music: true,
  dateFormat: "DMY",
  timeFormat: "24h",
  customTheme: "",
  brightness: "0",
  deepBlacks: "off",
  themeResolution: "native",
  controllerGlyphs: "ds2",
  profileColour: "",
};

let current: Settings = { ...DEFAULTS };
let loaded = false;
const changes = signal();
const notify = changes.notify;

export async function initSettings() {
  try {
    const saved = await call<[], Partial<Settings> | null>("get_settings");
    if (saved) {
      // (up to 1.0.1 it was the Video column or none)
      const { videoGames, ...rest } = saved as Partial<Settings> & { videoGames?: number[] };
      current = { ...DEFAULTS, ...rest };
      if (videoGames?.length && !rest.movedGames) current.movedGames = Object.fromEntries(videoGames.map((id) => [id, "video" as const]));
    }
  } catch {
    /* backend unavailable: defaults */
  }
  loaded = true;
  notify();
}

export const getSettings = () => current;

export const subscribeSettings = changes.subscribe;

export function updateSettings(patch: Partial<Settings>) {
  current = { ...current, ...patch };
  notify();
  call("set_settings", current).catch(() => {});
}

export function useSettings(): [Settings, boolean] {
  changes.use();
  return [current, loaded];
}
