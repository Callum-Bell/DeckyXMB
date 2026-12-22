// The PS3's full pages, as several screens share them: a message or a question between two rules, the buttons under it.
import type { GlyphButton } from "../glyphs";
import { Hint, STAGE_W } from "./common";
import { Icon, IconName } from "./icons";

// The PS3's "Please wait..." screen (measured from it, scaled to the stage): the setting's
// name top-left over a full-width rule, the message in the middle, a second rule below.
export const WAIT_RULE_TOP = 148;
export const WAIT_RULE_BOTTOM = 655;

/** A full-width rule across the screen (not just the stage). */
const Rule = ({ top }: { top: number }) => (
  <div
    style={{
      position: "absolute",
      top,
      left: "calc(-1 * var(--xmb-edge, 0px))",
      right: "calc(-1 * var(--xmb-edge, 0px))",
      height: 1,
      background: "rgba(255,255,255,.5)",
    }}
  />
);

/**
 * The frame of the PS3's full-screen pages: their name top-left (if they have one) over a rule, a rule near the bottom,
 * and the buttons' hints under it (each at its own left). `open`: with no rule at the top (System Update's).
 */
export function Page({ title, hints = [], open, children }: { open?: boolean; title?: { text: string; icon: IconName }; hints?: [GlyphButton, string, number][]; children: any }) {
  return (
    <div className="xmb-wait" style={{ position: "absolute", inset: 0 }}>
      {title && (
        <div
          className="xmb-text"
          style={{ position: "absolute", left: 72, top: WAIT_RULE_TOP - 38, display: "flex", alignItems: "center", gap: 8, fontSize: 18 }}
        >
          <Icon name={title.icon} size={30} badge={title.icon !== "update"} plain />
          {title.text}
        </div>
      )}
      {!open && <Rule top={WAIT_RULE_TOP} />}
      {children}
      <Rule top={WAIT_RULE_BOTTOM} />
      {hints.map(([b, label, left]) => (
        <div key={b} className="xmb-text" style={{ position: "absolute", left, top: WAIT_RULE_BOTTOM + 8, fontSize: 18 }}>
          <Hint b={b}>{label}</Hint>
        </div>
      ))}
    </div>
  );
}

// The PS3's own full-screen question (Turn Off System): between the two rules, Yes and No side by side, the chosen one
// glowing; Enter and Back under them (measured from the PS3, its rules placed as the other screens' are).
const ASK_TEXT_TOP = 360;
const ASK_CHOICE_TOP = 415;
const ASK_CHOICE_GAP = 105; // between Yes's and No's centres

export function ConfirmScreen({ text, yes }: { text: string; yes: boolean }) {
  const choice = (label: string, on: boolean, cx: number) => (
    <div
      className={on ? "xmb-text xmb-pulse" : "xmb-text"}
      style={{ position: "absolute", left: cx - 100, width: 200, top: ASK_CHOICE_TOP, textAlign: "center", fontSize: 19, opacity: on ? 1 : 0.85 }}
    >
      {label}
    </div>
  );
  return (
    <Page
      hints={[
        ["face-dn", "Enter", 480],
        ["face-rt", "Back", 770],
      ]}
    >
      <div className="xmb-text" style={{ position: "absolute", left: 0, right: 0, top: ASK_TEXT_TOP, textAlign: "center", fontSize: 19 }}>
        {text}
      </div>
      {choice("Yes", yes, STAGE_W / 2 - ASK_CHOICE_GAP / 2)}
      {choice("No", !yes, STAGE_W / 2 + ASK_CHOICE_GAP / 2)}
    </Page>
  );
}
