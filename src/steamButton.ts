// The Steam button held down. Steam tells of a press only once it's over, so its buttons are followed as its controller
// pages follow them (its controller service's state messages, sent as a button changes). Steam has a menu of its own for
// it held (Power, with Turn Off Controller), which it says it's opening: put away when the XMB's comes instead.
// (Names confirmed on device 2026-12.)
import { findExport, lookup } from "./webpack";

declare const SteamClient: any;

const HOLD_MS = 1000;
const RELEASE_MS = 400;
const BUTTONS_FLOW = { flow_mode: 0 }; // (the buttons alone: not the sticks, pads and gyro)
const HANDLED = 1; // (what a message's handler answers)

const service = lookup<any>(() =>
  findExport("StartControllerStateFlow", (v) => typeof v?.StartControllerStateFlow === "function" && typeof v.RegisterForNotifyControllerPowerMenu === "function"),
);
const store = lookup<any>(() =>
  findExport("GetControllerPowerMenuVisible", (v) => typeof v === "object" && typeof v.GetControllers === "function" && typeof v.GetControllerPowerMenuVisible === "function"),
);
const menus = lookup<any>(() => findExport("GetContextMenuManagerFromWindow", (v) => typeof v === "object" && typeof v.GetContextMenuManagerFromWindow === "function"));

export interface Pad {
  index: number;
  number: number; // which it is, from 1
  name: string;
  wireless: boolean; // (it can be turned off)
  battery: number | null; // percent, while it runs on one
  charging: boolean;
}

/** A controller, by Steam's index for it (not given: the one last used). */
export function controller(index?: number): Pad | null {
  try {
    const all: any[] = store()?.GetControllers() ?? [];
    const want = index ?? (globalThis as any).SteamUIStore?.MostRecentlyActiveControllerIndex;
    const at = Math.max(
      0,
      all.findIndex((c) => c.nControllerIndex === want),
    );
    const c = all[at];
    if (!c) return null;
    const wireless = !!(c.bWireless || c.bBluetooth);
    return {
      index: c.nControllerIndex,
      number: at + 1,
      name: String(c.strName ?? ""),
      wireless,
      battery: wireless && c.ucBatteryLevel > 0 ? Math.min(100, Number(c.ucBatteryLevel)) : null,
      charging: !!c.bCharging,
    };
  } catch {
    return null;
  }
}

export function turnOffController(index: number) {
  try {
    SteamClient.Input.TurnOffController(index);
  } catch (e) {
    console.warn("[DeckyXMB] controller not turned off", e);
  }
}

/** Puts away Steam's own menu for the button held, if that's what's open. */
function hidePowerMenu() {
  try {
    if (store()?.GetControllerPowerMenuVisible()) menus()?.GetContextMenuManagerFromWindow(null)?.ActiveMenu?.Hide();
  } catch (e) {
    console.warn("[DeckyXMB] Steam's power menu not put away", e);
  }
}

/** Whether a button besides the Steam one is down (a shortcut with it, then, not it held). */
const otherDown = (b: Record<string, unknown>) =>
  Object.keys(b).some((k) => b[k] === true && k !== "button_steam" && /^(button_|dpad_|[lr][45]$)|_(click|bumper|trigger)$/.test(k));

/**
 * Calls `held` once the Steam button's been held alone for a second, with the controller's index, while `wanted()`:
 * the controllers are followed only then. `check` is to be called now and then, for that and as controllers come and go.
 */
export function watchHold(wanted: () => boolean, held: (index: number) => void): { check(): void; heldNow(): boolean; stop(): void } {
  const followed = new Map<number, string>(); // by index: its serial number (another can take its place)
  const holding = new Map<number, ReturnType<typeof setTimeout> | "held" | null>(); // the button down ("held": long enough; null: a shortcut)
  const registered: { unregister?: () => void }[] = [];
  let releasedAt = 0;

  const stopTimer = (index: number) => {
    const h = holding.get(index);
    if (h && h !== "held") clearTimeout(h);
  };
  const letGo = (index: number) => {
    stopTimer(index);
    if (holding.get(index) === "held") releasedAt = Date.now();
    holding.delete(index);
  };
  const onButtons = (m: any) => {
    const b = m.Body().toObject();
    const index = b.controller_index ?? 0;
    if (!followed.has(index)) return HANDLED;
    if (!b.button_steam) letGo(index);
    else if (otherDown(b)) {
      if (holding.get(index) === "held") return HANDLED;
      stopTimer(index);
      holding.set(index, null);
    } else if (!holding.has(index)) {
      holding.set(
        index,
        setTimeout(() => {
          if (!wanted()) return void holding.set(index, null);
          holding.set(index, "held");
          held(index);
        }, HOLD_MS),
      );
    }
    return HANDLED;
  };
  const onPowerMenu = (m: any) => {
    if (!wanted()) return HANDLED;
    const index = m.Body().toObject().idx ?? 0;
    hidePowerMenu();
    setTimeout(hidePowerMenu, 0); // (told before Steam's own handler)
    if (!holding.has(index)) held(index); // (a controller whose buttons aren't told of: when Steam takes it as held)
    return HANDLED;
  };
  const register = () => {
    if (registered.length || !service()) return;
    try {
      registered.push(service().RegisterForNotifyButtonStateChanged(onButtons), service().RegisterForNotifyControllerPowerMenu(onPowerMenu));
    } catch (e) {
      console.warn("[DeckyXMB] Steam button held not followed", e);
    }
  };
  const unfollow = (index: number) => {
    followed.delete(index);
    letGo(index);
    try {
      void Promise.resolve(service()?.EndControllerStateFlow({ controller_index: index, ...BUTTONS_FLOW })).catch(() => {});
    } catch {
      /* gone */
    }
  };
  return {
    check() {
      const on = wanted();
      if (on) register();
      let now: any[] = [];
      try {
        now = on ? (store()?.GetControllers() ?? []) : [];
      } catch {
        /* none */
      }
      for (const [index, serial] of [...followed]) if (!now.some((c) => c.nControllerIndex === index && String(c.strSerialNumber) === serial)) unfollow(index);
      for (const c of now) {
        if (followed.has(c.nControllerIndex)) continue;
        followed.set(c.nControllerIndex, String(c.strSerialNumber));
        try {
          void Promise.resolve(service()?.StartControllerStateFlow({ controller_index: c.nControllerIndex, ...BUTTONS_FLOW })).catch(() => {});
        } catch {
          /* not followed */
        }
      }
    },
    /** It's still down from being held, or was let go of a moment ago (Steam tells of a press as it's let go: not another one). */
    heldNow: () => [...holding.values()].includes("held") || Date.now() - releasedAt < RELEASE_MS,
    stop() {
      [...followed.keys()].forEach(unfollow);
      registered.splice(0).forEach((r) => r?.unregister?.());
    },
  };
}
