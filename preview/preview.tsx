// Browser preview entry: renders the XMB with mocked Steam/Decky globals (see mocks.js).
// ?ingame=<appid> shows it as over that game (with &held, the menu for the Steam button held);
// ?trophies=<appid> shows the trophy page instead; ?theme=<key> picks a colour.
import { useState } from "react";
import { initSettings, updateSettings } from "../src/settings";
import { watchSteamButton } from "../src/ingame";
import { initThemes } from "../src/themes";
import { requestTrophyList, setTrophyPageFromCollection, takeTrophyListRequest, trophyPageFromCollection } from "../src/library";
import { startControllerGlyphs } from "../src/glyphs";
import { TrophyPage } from "../src/xmb/TrophyPage";
import { GameMenu } from "../src/xmb/GameMenu";
import { XMBHome } from "../src/xmb/XMBHome";

/** The XMB; over a game, window.__xmbReopen(resumed) closes it and opens it again (as back from Steam's layout editor, or afresh). */
function Home({ inGame }: { inGame?: number }) {
  const [at, setAt] = useState<{ n: number; resumed: boolean }>({ n: 0, resumed: false });
  (window as any).__xmbReopen = (resumed: boolean) => setAt((a) => ({ n: a.n + 1, resumed }));
  if (new URLSearchParams(location.search).has("held")) return <GameMenu appid={inGame} />;
  return <XMBHome key={at.n} inGame={inGame} resumed={at.resumed} />;
}

const ReactDOM = (window as any).ReactDOM;
const DFL = (window as any).DFL;
initThemes();
watchSteamButton(); // (as the plugin does)
startControllerGlyphs(); // (as the plugin does: here, on the preview page itself)
initSettings().then(() => {
  const q = new URLSearchParams(location.search);
  if (q.get("theme")) updateSettings({ theme: q.get("theme") as any });
  // In the preview, "navigating" to the trophy page reloads with ?trophies=.
  const nav = DFL.Navigation.Navigate;
  DFL.Navigation.Navigate = (r: string) => {
    const m = r.match(/^\/deckyxmb\/trophies\/(\d+)/);
    if (m) location.search = `?trophies=${m[1]}${trophyPageFromCollection() ? "&collection=1" : ""}`;
    else nav(r);
  };
  // (and back again, the trophies to list in the XMB carried across the reload).
  DFL.Navigation.NavigateBack = () => {
    const a = takeTrophyListRequest();
    location.search = a ? `?xmbTrophies=${a}` : "";
  };
  setTrophyPageFromCollection(!!q.get("collection"));
  if (q.get("xmbTrophies")) requestTrophyList(Number(q.get("xmbTrophies")));
  const trophies = Number(q.get("trophies"));
  ReactDOM.createRoot(document.getElementById("root")).render(
    trophies ? <TrophyPage appid={trophies} /> : <Home inGame={Number(q.get("ingame")) || undefined} />,
  );
});
