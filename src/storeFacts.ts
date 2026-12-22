// What Steam's store says a game has, in words: how it plays on the Deck, who with, what on, and in which languages.
// (Steam's numbers for them confirmed on device 2026-12.)

/** How it plays on the Deck, by Steam's number (0: it hasn't been tried). */
export const DECK = ["", "Unsupported", "Playable", "Verified"];

const PLAYERS: Record<number, string> = {
  2: "Single-player",
  1: "Multiplayer",
  20: "MMO",
  49: "PvP",
  36: "Online PvP",
  47: "LAN PvP",
  37: "Split Screen PvP",
  9: "Co-op",
  38: "Online Co-op",
  48: "LAN Co-op",
  39: "Split Screen Co-op",
  24: "Split Screen",
  27: "Cross-Platform",
};
// Those that others say more exactly.
const PVP = [36, 47, 37];
const CO_OP = [38, 48, 39];
const SAID_BY: Record<number, number[]> = { 1: [20, 49, 9, 24, ...PVP, ...CO_OP], 49: PVP, 9: CO_OP, 24: [37, 39] };

const FEATURES: Record<number, string> = {
  22: "Achievements",
  23: "Steam Cloud",
  62: "Family Sharing",
  44: "Remote Play Together",
  30: "Steam Workshop",
  29: "Trading Cards",
  61: "HDR",
  64: "Adjustable Text Size",
  65: "Subtitle Options",
  35: "In-App Purchases",
};

// Steam's languages, by its numbers for them.
const LANGUAGES =
  "English,German,French,Italian,Korean,Spanish,Simplified Chinese,Traditional Chinese,Russian,Thai,Japanese,Portuguese,Polish,Danish,Dutch,Finnish,Norwegian,Swedish,Hungarian,Czech,Romanian,Turkish,Brazilian Portuguese,Bulgarian,Greek,Arabic,Ukrainian,Latin American Spanish,Vietnamese,,Indonesian".split(",");

export interface Facts {
  players: string;
  controller: string;
  languages: string;
  voices: string; // those it's spoken in
  features: string;
}

/** Of one of its store's items, asked for with its platforms and languages ("" for what isn't said). */
export function factsOf(s: any): Facts {
  const ids = (kind: string): number[] => (s?.categories?.[`${kind}_categoryids`] ?? []).map(Number);
  const players = ids("supported_player");
  const pads = ids("controller");
  const languages: any[] = (s?.supported_languages ?? []).filter((l: any) => l?.supported !== false && LANGUAGES[l?.elanguage]);
  const listed = (of: any[]) =>
    of
      .map((l) => Number(l.elanguage))
      .sort((a, b) => Number(b === 0) - Number(a === 0) || LANGUAGES[a].localeCompare(LANGUAGES[b])) // (English first, as the XMB's in it)
      .map((n) => LANGUAGES[n])
      .join(", ");
  const words = (names: Record<number, string>, of: number[]) =>
    [...new Set(of)]
      .map((n) => names[n])
      .filter((x) => !!x)
      .join(", ");
  return {
    players: words(
      PLAYERS,
      players.filter((n) => !SAID_BY[n]?.some((m) => players.includes(m))),
    ),
    controller: pads.includes(28) ? "Full support" : pads.includes(18) ? "Partial support" : pads.length ? "Supported" : "",
    languages: listed(languages),
    voices: listed(languages.filter((l) => l.full_audio)),
    features: words(FEATURES, ids("feature")),
  };
}
