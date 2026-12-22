// The Store's pages opened one from another: a game's (or an edition's, or an add-on's), the lists of games' add-ons, and
// what searches found, and the Download List. The last is in front; Back goes to the one before, as it was left.
import type { Shown } from "../store";
import { AddOnsScreen } from "./AddOnsScreen";
import { DownloadListScreen } from "./DownloadListScreen";
import type { MenuInput } from "./GameMenu";
import { GameScreen } from "./GameScreen";
import { ResultsScreen } from "./ResultsScreen";

interface Props {
  input: { current: MenuInput | undefined };
  pages: Shown[]; // (one at least)
  set: (pages: Shown[]) => void;
  depth: number; // of what the first was opened from
  cart: () => void;
}

export function GamePages({ input, pages, set, depth, cart }: Props) {
  const page = pages[pages.length - 1];
  const before = pages.slice(0, -1);
  const shared = { input, depth: depth + pages.length, cart, back: () => set(before) };
  if ("addOnsOf" in page) return <AddOnsScreen key={`${pages.length}:add-ons`} {...shared} page={page} keep={(p) => set([...before, p])} open={(item) => set([...pages, item])} />;
  if ("downloadList" in page) return <DownloadListScreen key={`${pages.length}:downloads`} {...shared} page={page} keep={(p) => set([...before, p])} open={(item) => set([...pages, item])} />;
  if ("search" in page) return <ResultsScreen key={`${pages.length}:search:${page.search.kind}:${page.search.text}`} {...shared} page={page} keep={(p) => set([...before, p])} open={(item) => set([...pages, item])} />;
  // (`left`: the page as it's to be come back to)
  return <GameScreen key={`${pages.length}:${page.id}`} {...shared} item={page} open={(next, left) => set([...before, left ?? page, next])} />;
}
