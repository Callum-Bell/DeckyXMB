// What the shopping cart and its Purchase Confirmation share.
import { BOLD, Button, RULE } from "./storeParts";

export const CART_PANEL = { left: 192, top: 151, width: 896, height: 462 };
export const CART_LIST = { left: 20, top: 41, width: 854 }; // (in the panel, as all in it are)

/** What's in the wallet, and the way to add to it. */
export const WalletBar = ({ has, on }: { has: string | null | undefined; on: boolean }) =>
  has ? (
    <>
      <div style={{ position: "absolute", right: 164, top: 9, fontSize: 20, lineHeight: "26px", whiteSpace: "nowrap" }}>
        Wallet
        <span style={{ marginLeft: 34 }}>{has}</span>
      </div>
      <Button on={on} left={744} top={7} width={126}>
        Add Funds
      </Button>
    </>
  ) : null;

/** A line under the list: what it comes to, and so on. `note`: said small, after what it is. */
export const Amount = ({ of, is, note, top, line = 44, rule = true }: { of: string; is: string; note?: string; top: number; line?: number; rule?: boolean }) => (
  <div style={{ position: "absolute", left: CART_LIST.left, width: CART_LIST.width, top, borderTop: rule ? `2px solid ${RULE}` : undefined, lineHeight: `${line}px`, fontSize: 21, whiteSpace: "nowrap" }}>
    <span style={{ position: "absolute", left: 12, ...BOLD, letterSpacing: "-.025em" }}>
      {of}
      {note && <span style={{ marginLeft: 14, fontSize: 17, WebkitTextStroke: ".5px", color: "#b4d6f4" }}>{note}</span>}
    </span>
    <span style={{ position: "absolute", right: 9, fontSize: 20 }}>{is}</span>
  </div>
);
