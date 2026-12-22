// The XMB over a running game (ingame.ts): on Steam's clear page over it, once the Steam button's pressed; held, its menu.
import { ReactNode, useEffect, useState } from "react";
import { appRunning, inGameCloser, overGame, useInGameWindow } from "../ingame";
import { SafeBoundary } from "../safety";
import { GameMenu } from "./GameMenu";
import { XMBHome } from "./XMBHome";

const GONE_MS = 1000; // how often the game's looked for: gone, so is the XMB over it

function OverGame({ appid, resumed, menuPad }: { appid: number; resumed: boolean; menuPad: number | null }) {
  useEffect(() => {
    const close = inGameCloser();
    const release = overGame();
    const id = setInterval(() => !appRunning(appid) && close(), GONE_MS);
    return () => {
      clearInterval(id);
      release();
      close(); // (Steam gone to another page: not still open on coming back)
    };
  }, []);
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 1 }}>
      {menuPad !== null ? <GameMenu appid={appid} pad={menuPad} resumed={resumed} /> : <XMBHome inGame={appid} resumed={resumed} />}
    </div>
  );
}

/** Steam's page over a game, with the XMB on it while that's open. (Each of Steam's windows has this page: only in its own.) */
export function InGameSwitch({ original }: { original: ReactNode }) {
  const at = useInGameWindow();
  const [here, setHere] = useState<HTMLSpanElement | null>(null); // (state: this page can be made with the XMB already to be open)
  const mine = !!at && here?.ownerDocument.defaultView === at.browser;
  return (
    <>
      {original}
      <span ref={setHere} style={{ display: "none" }} />
      {mine && (
        <SafeBoundary fallback={null}>
          <OverGame appid={at.appid} resumed={at.resumed} menuPad={at.menuPad} />
        </SafeBoundary>
      )}
    </>
  );
}
