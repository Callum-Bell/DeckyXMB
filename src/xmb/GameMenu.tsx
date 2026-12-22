// The PS3's menu for the PS button held down (measured from it, scaled as its other pages are): on black, what can be
// done about the game (if there's one), the system and the controller, with the controller it was held on at the bottom left.
import { Focusable, GamepadButton } from "@decky/ui";
import { ReactNode, useEffect, useRef, useState } from "react";
import { closeHomeMenu, closeInGame, focusInGame, openControllerSettings, otherGames, quitGame } from "../ingame";
import { gameByAppid } from "../library";
import { playSound } from "../sound";
import { controller, turnOffController } from "../steamButton";
import { shutdown } from "../system";
import { BASE_CSS, consume, FONT, hideFooter, Stage, useGamepadHandlers, useStageScale } from "./common";
import { Icon } from "./icons";
import { ConfirmScreen, Page, WAIT_RULE_BOTTOM, WAIT_RULE_TOP } from "./pages";

const LIST_STEP = 28;
const LIGHTS_X = 104; // the controller's four lights, its number lit
const LIGHTS_STEP = 30;
const STATUS_X = 276;
const STATUS_TOP = 574;
const REFRESH_MS = 5000; // (its charge)

let lastSel = "quit"; // (back from the layout editor: still on Controller Settings)

interface Entry {
  id: string;
  label: string;
  confirm?: string;
  run: () => void;
}

/** A battery, three bars full. */
function Battery({ level, charging }: { level: number; charging: boolean }) {
  const bars = level >= 67 ? 3 : level >= 34 ? 2 : level > 10 ? 1 : 0;
  return (
    <svg viewBox="0 0 30 16" width={30} height={16} style={{ display: "block" }}>
      <path d="M4 1.2h24.8v13.6H4zM4 5H1.2v6H4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      {[0, 1, 2].map((i) => (i < bars || charging) && <rect key={i} x={21.6 - 6.6 * i} y="4" width="4.6" height="8" fill="currentColor" opacity={i < bars ? 1 : 0.35} />)}
    </svg>
  );
}

/** What the XMB hands its controller to while the menu's over it. */
export type MenuInput = Record<"dir" | "ok" | "back", (e: any) => void> & { options?: (e: any) => void; down?: (e: any) => void };

/**
 * `appid`: over that game; without it, over the home screen's XMB, which keeps the controller and passes what's pressed on
 * to `input` (so it's as it was once this is closed).
 */
export function GameMenu({ appid, pad: held, resumed = false, input }: { appid?: number; pad?: number; resumed?: boolean; input?: { current: MenuInput | undefined } }) {
  const close = appid ? closeInGame : closeHomeMenu;
  const rootRef = useRef<HTMLDivElement>(null);
  const box = useStageScale(rootRef);
  useEffect(() => hideFooter(rootRef.current), []);
  useEffect(() => (appid ? focusInGame() : undefined), []); // (it may take the XMB's place: the controller goes to it)
  const [, again] = useState(0);
  useEffect(() => {
    const id = setInterval(() => again((n) => n + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);
  const pad = controller(held);

  const entries: Entry[] = [
    ...(appid
      ? [
          {
            id: "quit",
            label: "Quit Game",
            // (which, if there's another)
            confirm: `Do you want to quit ${(otherGames(appid).length && gameByAppid(appid)?.name) || "the game"}? Any progress you haven't saved will be lost.`,
            run: () => {
              close();
              quitGame(appid);
            },
          },
          { id: "controller-settings", label: "Controller Settings", run: () => openControllerSettings(appid) },
        ]
      : []),
    {
      id: "off",
      label: "Turn Off the System",
      confirm: `Do you want to turn off the system?${appid ? " Any progress you haven't saved will be lost." : ""}`,
      run: () => void shutdown(),
    },
    ...(pad?.wireless
      ? [
          {
            id: "pad-off",
            label: "Turn Off the Controller",
            run: () => {
              close();
              turnOffController(pad.index);
            },
          },
        ]
      : []),
  ];
  const [sel, setSel] = useState(() =>
    Math.max(
      0,
      entries.findIndex((e) => resumed && e.id === lastSel),
    ),
  );
  const [asking, setAsking] = useState<{ entry: Entry; yes: boolean } | null>(null); // (in a game starting on No: what's not saved is lost)
  const at = Math.min(sel, entries.length - 1);

  const h = useGamepadHandlers({
    dir: (e: any) => {
      consume(e);
      const b = e.detail?.button;
      if (asking) {
        const yes = b === GamepadButton.DIR_LEFT ? true : b === GamepadButton.DIR_RIGHT ? false : asking.yes;
        if (yes === asking.yes) return;
        setAsking({ ...asking, yes });
        return playSound("move");
      }
      const next = at + (b === GamepadButton.DIR_DOWN ? 1 : b === GamepadButton.DIR_UP ? -1 : 0);
      if (next === at || next < 0 || next >= entries.length) return;
      setSel(next);
      playSound("move");
    },
    ok: (e: any) => {
      consume(e);
      if (asking) {
        const { entry, yes } = asking;
        setAsking(null);
        playSound(yes ? "open" : "back");
        if (yes) entry.run();
        return;
      }
      const entry = entries[at];
      lastSel = entry.id;
      playSound(entry.confirm ? "dialog" : "open");
      if (entry.confirm) setAsking({ entry, yes: !appid });
      else entry.run();
    },
    back: (e: any) => {
      consume(e);
      playSound("back");
      if (asking) setAsking(null);
      else close();
    },
    none: consume,
  });

  if (input) input.current = h;
  const frame = (children: ReactNode) =>
    input ? (
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#000" }}>{children}</div>
    ) : (
      <Focusable
        // @ts-ignore autoFocus exists at runtime
        autoFocus
        noFocusRing
        onGamepadDirection={h.dir}
        onOKButton={h.ok}
        onCancelButton={h.back}
        onOptionsButton={h.none}
        onSecondaryButton={h.none}
        onMenuButton={h.none}
        style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#000" }}
      >
        {children}
      </Focusable>
    );
  return frame(
      <div ref={rootRef} className="xmb-enter" style={{ position: "absolute", inset: 0, overflow: "hidden", fontFamily: FONT, color: "#fff" }}>
        <style>{BASE_CSS}</style>
        <Stage box={box}>
          {asking ? (
            <ConfirmScreen text={asking.entry.confirm!} yes={asking.yes} />
          ) : (
            <Page
              hints={[
                ["face-dn", "Enter", 476],
                ["face-rt", "Back", 696],
              ]}
            >
              {/* (the list in the middle between the rules, its names lined up on the left, as the PS3's) */}
              <div
                style={{
                  position: "absolute",
                  left: 0,
                  right: 0,
                  top: WAIT_RULE_TOP,
                  height: WAIT_RULE_BOTTOM - WAIT_RULE_TOP,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <div>
                  {entries.map((e, i) => (
                    <div
                      key={e.id}
                      className={i === at ? "xmb-text xmb-pulse" : "xmb-text"}
                      style={{ fontSize: 19, lineHeight: `${LIST_STEP}px`, whiteSpace: "nowrap", opacity: i === at ? 1 : 0.75 }}
                    >
                      {e.label}
                    </div>
                  ))}
                </div>
              </div>
              {pad && (
                <>
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="xmb-text"
                      style={{ position: "absolute", left: LIGHTS_X + (n - 1) * LIGHTS_STEP, top: STATUS_TOP + 4, width: 14, textAlign: "center", fontSize: 14, lineHeight: "16px" }}
                    >
                      {n}
                      <div style={{ marginTop: 3, height: 13, background: n === pad.number ? "#d8322a" : "#2c2c2c", boxShadow: n === pad.number ? "0 0 8px rgba(255,70,60,.8)" : undefined }} />
                    </div>
                  ))}
                  <div className="xmb-text" style={{ position: "absolute", left: STATUS_X, top: STATUS_TOP, fontSize: 18, lineHeight: "30px", whiteSpace: "nowrap" }}>
                    <div style={{ display: "flex", alignItems: "center" }}>
                      <span style={{ width: 104 }}>Controller</span>
                      <Icon name="game" size={24} />
                      <span style={{ marginLeft: 10 }}>
                        {pad.number}
                        {pad.name && ` (${pad.name})`}
                      </span>
                    </div>
                    {pad.battery !== null && (
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <span style={{ width: 129 }}>Charge Level</span>
                        <Battery level={pad.battery} charging={pad.charging} />
                        <span style={{ marginLeft: 10 }}>{pad.charging ? "Charging" : `${pad.battery}%`}</span>
                      </div>
                    )}
                  </div>
                </>
              )}
            </Page>
          )}
        </Stage>
      </div>,
  );
}
