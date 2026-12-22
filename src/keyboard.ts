// Steam's own on-screen keyboard, for the XMB's fields: it takes the controller while it's up and gives it back once it's put
// away (as from its preview in Steam's settings, which has no text field either). (Names confirmed on device 2026-12.)
const LOOK_MS = 150;
const STRIP_LOOK_MS = 30;
const STRIP_MOST_MS = 3000; // (its code's fetched the first time it's opened)

interface Asked {
  typed: (key: string) => void; // a character, or a key's name ("Backspace")
  enter: () => void;
  enterLabel: string;
  closed: () => void; // put away, by you or by `enter`
}

/** What's at the foot of Big Picture's layout, where the keyboard is put (ids of Steam's own, which stay the same). */
function laidOut(doc: Document | undefined): Element[] {
  const main = doc?.getElementById("MainNavMenu-Rest");
  return main ? [...main.children, ...(main.parentElement?.children ?? [])] : [];
}

/**
 * Steam darkens and blurs a strip the width of the screen behind its keyboard, once that's fully up: over the XMB, which goes
 * on behind it, that's a line across the screen. It's hidden: the one empty, blurring thing in what's been put there since
 * `before`. (All of it goes with the keyboard: there's nothing to put back.)
 */
function hideStrip(doc: Document | undefined, before: Set<Element>): () => void {
  const win = doc?.defaultView;
  const since = Date.now();
  const look = setInterval(() => {
    if (!win || Date.now() - since > STRIP_MOST_MS) return clearInterval(look);
    for (const added of laidOut(doc).filter((e) => !before.has(e)))
      for (const e of added.children) {
        const s = win.getComputedStyle(e);
        if (e.childElementCount || s.position !== "absolute" || !s.backdropFilter || s.backdropFilter === "none") continue;
        (e as HTMLElement).style.visibility = "hidden";
        return clearInterval(look);
      }
  }, STRIP_LOOK_MS);
  return () => clearInterval(look);
}

/** Opens it; what's returned puts it away. Null if it can't be opened. */
export function openKeyboard({ typed, enter, enterLabel, closed }: Asked): (() => void) | null {
  try {
    const big = (globalThis as any).SteamUIStore?.WindowStore?.GamepadUIMainWindowInstance;
    const manager = big?.VirtualKeyboardManager;
    const keyboard = manager?.CreateVirtualKeyboardRef?.({
      onTextEntered: typed,
      onEnterKeyPress: () => void enter(), // (nothing given back: Enter goes no further)
      strEnterKeyLabel: enterLabel,
      BIsElementValidForInput: () => true,
    });
    if (typeof keyboard?.ShowVirtualKeyboard !== "function" || typeof keyboard.BIsActive !== "function") return null;
    const doc: Document | undefined = big.BrowserWindow?.document;
    const before = new Set(laidOut(doc));
    keyboard.ShowVirtualKeyboard();
    if (!keyboard.BIsActive()) return null;
    const stopLooking = hideStrip(doc, before);
    // (it doesn't say when it's put away)
    const look = setInterval(() => {
      if (keyboard.BIsActive()) return;
      clearInterval(look);
      stopLooking();
      closed();
    }, LOOK_MS);
    return () => {
      clearInterval(look);
      stopLooking();
      if (keyboard.BIsActive()) keyboard.HideVirtualKeyboard();
    };
  } catch (e) {
    console.warn("[DeckyXMB] keyboard not opened", e);
    return null;
  }
}

/** Text and where its cursor is, once a key's been pressed. */
export function typeInto({ text, at }: { text: string; at: number }, key: string, most: number): { text: string; at: number } {
  const chars = [...text]; // (whole characters)
  const put = (from: number, to: number, what: string) => {
    const added = [...what];
    const next = [...chars.slice(0, from), ...added, ...chars.slice(to)];
    return next.length > most ? { text, at } : { text: next.join(""), at: from + added.length };
  };
  if (key === "Backspace") return at > 0 ? put(at - 1, at, "") : { text, at };
  if (key === "Delete") return put(at, at + 1, "");
  if (key === "ArrowLeft") return { text, at: Math.max(0, at - 1) };
  if (key === "ArrowRight") return { text, at: Math.min(chars.length, at + 1) };
  if (key === "Home" || key === "ArrowUp") return { text, at: 0 };
  if (key === "End" || key === "ArrowDown") return { text, at: chars.length };
  if (key === "Space") return put(at, at, " ");
  return /^[A-Z][A-Za-z]+\d*$/.test(key) ? { text, at } : put(at, at, key); // (Shift, Tab and so on)
}
