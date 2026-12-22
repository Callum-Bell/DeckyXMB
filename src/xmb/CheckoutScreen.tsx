// Paying for what's in the cart: how, in a box over it, then the PS3's Purchase Confirmation (from a video of one): the cart
// again, with what Steam has to say of buying it, and its Purchase Completion. What's done is checkout.ts's. The XMB keeps the controller and passes on
// what's pressed (`input`).
import { GamepadButton } from "@decky/ui";
import { useEffect, useState } from "react";
import { Cart, moneyLike, useCart } from "../cart";
import { buyOnSteam, choosePayment, confirmOrder, dropOrder, fundsForOrder, Method, openBank, openHistory, Order, WALLET } from "../checkout";
import { formatDate } from "../datetime";
import { sizeOf, useDownloads, watchDownloads } from "../downloads";
import { playSound } from "../sound";
import { openLegal, owns, readSold, StoreItem } from "../store";
import { Amount, CART_LIST, CART_PANEL, WalletBar } from "./cartParts";
import { consume } from "./common";
import { Downloading, DownloadOver, DownloadRow, downloadState, goingLabel, startDownloads, toDownload } from "./DownloadOver";
import type { MenuInput } from "./GameMenu";
import { AddedDialog } from "./GameScreen";
import { Snow } from "./Snow";
import { Button, firstOf, GLASS_EDGE, ItemRow, MoreArrow, PANEL_LOOK, ROW_STEP, RULE, StoreGlyph, StoreHint } from "./storeParts";
import { DEPTH, StorePage } from "./storePage";

type Input = { current: MenuInput | undefined };
type At<S extends Order["step"]> = Extract<Order, { step: S }>;

const BOX = { left: 340, width: 600 };
const METHODS = 4; // shown at once
const METHOD_STEP = 54;
const OTHER: Method = { id: "", name: "Another Payment Method" };

/** How to pay: what Steam has saved, or any other way on its own page. */
export function MethodBox({ input, order, cart }: { input: Input; order: At<"opening" | "method" | "pricing">; cart: Cart }) {
  const [{ sel, first }, setAt] = useState({ sel: 0, first: 0 });
  const methods = order.step === "opening" ? [] : [...order.methods, OTHER];
  const chosen = methods[sel];
  const short = order.step !== "opening" && order.short;
  const busy = order.step !== "method";

  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      const to = sel + (b === GamepadButton.DIR_UP ? -1 : b === GamepadButton.DIR_DOWN ? 1 : 0);
      if (busy || to === sel || !methods[to]) return;
      setAt({ sel: to, first: firstOf(to, METHODS, first) });
      playSound("move");
    },
    ok: (e) => {
      consume(e);
      if (busy) return;
      playSound("open");
      if (!chosen.id || (chosen.id === WALLET && short)) buyOnSteam();
      else void choosePayment(chosen, cart, (n) => moneyLike(cart.wallet ?? "", n));
    },
    back: (e) => {
      consume(e);
      playSound("back");
      dropOrder();
    },
  };

  const rows = Math.min(METHODS, Math.max(3, methods.length));
  const height = 62 + rows * METHOD_STEP + 118;
  const about = !chosen ? "" : !chosen.id ? "Opens Steam's own checkout. A card's details are only ever given there." : chosen.id === WALLET && short ? "There isn't enough in your wallet for this. Steam's own checkout will ask how to pay the rest." : "You can look over your order before anything is paid for.";
  return (
    <div className="xmb-store-preview-in" style={{ position: "absolute", inset: 0 }}>
      <div style={{ position: "absolute", ...BOX, top: 382 - height / 2, height, borderRadius: 5, background: "linear-gradient(rgba(30,66,116,.97), rgba(22,56,108,.97) 60%, rgba(34,88,164,.97))", boxShadow: `${GLASS_EDGE}, 0 4px 22px rgba(0,8,34,.7)` }}>
        <div style={{ position: "absolute", left: 22, top: 12, fontSize: 23, lineHeight: "29px" }}>Payment Method</div>
        <div style={{ position: "absolute", left: 16, right: 16, top: 48, height: 1.5, background: RULE }} />
        {busy ? (
          <div style={{ position: "absolute", left: 0, right: 0, top: 48 + (rows * METHOD_STEP) / 2, textAlign: "center", fontSize: 21 }}>Please wait...</div>
        ) : (
          methods.slice(first, first + METHODS).map((m, i) => {
            const on = first + i === sel;
            return (
              <div
                key={m.id}
                className={on ? "xmb-store-on" : undefined}
                style={{ position: "absolute", left: 20, right: 20, top: 62 + i * METHOD_STEP, height: 46, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 20, padding: "0 14px", zIndex: on ? 1 : 0, whiteSpace: "nowrap", background: on ? "linear-gradient(#2489b8, #17729f 50%, #1d7eab)" : "linear-gradient(#2a708f, #17648a 12%, #135f86 60%, #1a6a90)" }}
              >
                <span style={{ fontSize: 21, overflow: "hidden", textOverflow: "ellipsis" }}>{m.name}</span>
                <span style={{ fontSize: 18, color: "#cfe6f5" }}>{!m.id ? "On Steam" : m.id === WALLET ? (cart.wallet ?? "") : "Saved"}</span>
              </div>
            );
          })
        )}
        {!busy && first > 0 && <MoreArrow up top={52} />}
        {!busy && first + METHODS < methods.length && <MoreArrow top={62 + METHODS * METHOD_STEP - 5} />}
        <div style={{ position: "absolute", left: 22, right: 22, bottom: 50, height: 44, fontSize: 18, lineHeight: "22px", color: "#b9dcee" }}>{!busy && about}</div>
        <div style={{ position: "absolute", left: 22, bottom: 14, display: "flex", gap: 24, fontSize: 18, lineHeight: "22px" }}>
          <span style={{ display: "flex", gap: 9 }}>
            <StoreGlyph b="face-rt" />
            Back
          </span>
          {!busy && (
            <span style={{ display: "flex", gap: 9 }}>
              <StoreGlyph b="face-dn" />
              Enter
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

const ROWS = 2;
const TOTAL_TOP = 163;
const BY_TOP = 207;
const LEFT_TOP = 239;
const TERMS_TOP = 278;
const POINTS_TOP = 382;
const BUTTONS_TOP = 423;

/** "I agree to the terms of...", as what pressing it says. */
const agreed = (terms: string[]) => `By selecting [Confirm Purchase]: ${terms.map((t) => `"${t}"`).join(" ")}`.replace(/^(By selecting \[Confirm Purchase\]): "I agree to ([^"]*?)\.?\s*(\)?)"/, (_all, by, what, end) => `${by}, you agree to ${what}${end}.`);

/** The order, as Steam has it, to be confirmed. `close`: leaves the cart. */
export function ConfirmPurchase({ input, order, close }: { input: Input; order: At<"review" | "buying">; close: () => void }) {
  const { review, method } = order;
  const { lines } = review;
  const { cart } = useCart();
  const [at, setAt] = useState<"funds" | "back" | "pay" | number>("back");
  const [first, setFirst] = useState(0);
  const listed = lines.length > ROWS; // (its rows are gone to only to see the rest)
  const buying = order.step === "buying";
  const bank = buying && !!order.bank;

  const go = (to: typeof at) => {
    if (to === at) return;
    setAt(to);
    if (typeof to === "number") setFirst(firstOf(to, ROWS, first));
    playSound("move");
  };
  input.current = {
    dir: (e) => {
      consume(e);
      if (buying) return;
      const b = e.detail?.button;
      const last = lines.length - 1;
      const top = cart?.wallet ? "funds" : null;
      if (b === GamepadButton.DIR_UP) go(at === "funds" ? at : typeof at !== "number" ? (listed ? last : (top ?? at)) : at > 0 ? at - 1 : (top ?? at));
      else if (b === GamepadButton.DIR_DOWN) go(at === "funds" ? (listed ? 0 : "back") : typeof at !== "number" ? at : at < last ? at + 1 : "back");
      else if (b === GamepadButton.DIR_LEFT && at === "pay") go("back");
      else if (b === GamepadButton.DIR_RIGHT && at === "back") go("pay");
    },
    ok: (e) => {
      consume(e);
      if (buying) {
        if (bank) openBank();
        return;
      }
      if (typeof at === "number") return playSound("error");
      playSound(at === "back" ? "back" : "open");
      if (at === "funds") fundsForOrder();
      else if (at === "back") dropOrder();
      else void confirmOrder();
    },
    back: (e) => {
      consume(e);
      if (buying && !bank) return;
      playSound("back");
      if (buying)
        close(); // (it goes on: how it ends is said in the cart)
      else dropOrder();
    },
    down: (e) => {
      if (e.detail?.button !== GamepadButton.SELECT || buying) return;
      consume(e);
      playSound("open");
      openLegal();
    },
  };

  const hints: StoreHint[] = [
    ["face-rt", "Back"],
    ["face-dn", "Enter"],
  ];
  const over = buying && <AddedDialog busy text={bank ? "Your bank asks you to approve this purchase.\n\nOnce you have, please wait here: it can take a little while to come through.\n\nEnter opens your bank's page again. Back leaves it to finish by itself." : "Processing your purchase. Please wait..."} />;
  return (
    <StorePage depth={DEPTH.cart + 1} title="Purchase Confirmation" hints={hints} over={over || undefined}>
      <div className={`xmb-store-behind${over ? " xmb-store-blur" : ""}`} style={{ position: "absolute", inset: 0 }}>
        <div style={{ position: "absolute", ...CART_PANEL, ...PANEL_LOOK }}>
          <Snow width={CART_PANEL.width + 4} left={-2} seed={31} high={0.5} hang={0.6} />
          <WalletBar has={cart?.wallet} on={at === "funds" && !over} />
          <div style={{ position: "absolute", ...CART_LIST, borderTop: `2px solid ${RULE}` }}>
            {lines.slice(first, first + ROWS).map((l, i) => (
              <ItemRow key={l.id} item={{ id: l.id, name: l.name, by: l.item?.by ?? "", rating: l.item?.rating ?? null }} art={l.item?.art ?? []} n={first + i + 1} on={at === first + i && !over} top={2 + i * ROW_STEP} width={CART_LIST.width} price={l.price} note={l.item?.discount ? `-${l.item.discount}%` : ""} />
            ))}
          </div>
          {first > 0 && <MoreArrow up top={CART_LIST.top - 11} />}
          {first + ROWS < lines.length && <MoreArrow top={TOTAL_TOP - 9} />}
          <Amount of="Total Purchase Price" is={review.total} note={review.tax && `including ${review.tax} tax`} top={TOTAL_TOP} />
          <Amount of="Payment Method" is={method.name} top={BY_TOP} line={34} />
          {review.left && <Amount of="Remaining Wallet Amount" is={review.left} top={LEFT_TOP} line={34} rule={false} />}
          <div style={{ position: "absolute", left: 32, width: 830, top: TERMS_TOP, fontSize: 17, lineHeight: "20px", color: "#e0b795" }}>
            {agreed(review.agree)}
            {review.notes.map((n) => (
              <div key={n}>{n}</div>
            ))}
          </div>
          {review.points && (
            <div style={{ position: "absolute", left: 32, top: POINTS_TOP, fontSize: 18, lineHeight: "24px", color: "#b4d6f4", whiteSpace: "nowrap" }}>
              Earn Steam Points for this purchase
              <span style={{ marginLeft: 14, color: "#5fd0ff", fontSize: 20 }}>{review.points}</span>
            </div>
          )}
          <Button on={at === "back" && !over} left={225} top={BUTTONS_TOP} width={216}>
            Back To Cart
          </Button>
          <Button on={at === "pay" && !over} left={452} top={BUTTONS_TOP} width={214}>
            Confirm Purchase
          </Button>
        </div>
      </div>
    </StorePage>
  );
}

const DONE_ROWS = 3;
const DONE_TOP = 114;
const DONE_STEP = 77.5;

interface Bought {
  item: StoreItem | null; // as the Store has it
  apps: number[];
  size: string;
}

/** The PS3's Purchase Completion (from a video of one): what was bought, each with the way to download it. `shop`: on to the Store. */
export function PurchaseCompletion({ input, order, shop }: { input: Input; order: At<"done">; shop: () => void }) {
  const { lines } = order.review;
  const [at, setAt] = useState<"all" | "shop" | number>(0);
  const [first, setFirst] = useState(0);
  const [bought, setBought] = useState<Record<string, Bought>>({});
  const [shown, setShown] = useState<Downloading | null>(null); // downloading, over the page
  useDownloads();
  useEffect(() => watchDownloads(), []);
  const [, again] = useState(0);

  useEffect(() => {
    let here = true;
    for (const l of lines) {
      void (l.item?.pack ? readSold(l.item.pack) : Promise.resolve(null)).then((item) => here && setBought((b) => ({ ...b, [l.id]: { item, apps: toDownload(item), size: "" } })));
    }
    return () => void (here = false);
  }, []);
  // (what's bought takes Steam a moment to put in the library: looked for till it's there, and its size asked for then)
  const missing = lines.some((l) => bought[l.id] && !bought[l.id].size && bought[l.id].apps.length > 0);
  useEffect(() => {
    if (!missing) return;
    let here = true;
    const asked = new Set<string>();
    const look = () => {
      again((n) => n + 1);
      for (const l of lines) {
        const b = bought[l.id];
        if (!b || b.size || asked.has(l.id) || !b.apps.length || !b.apps.every(owns)) continue;
        asked.add(l.id);
        void sizeOf(b.apps).then((size) => here && size && setBought((all) => ({ ...all, [l.id]: { ...all[l.id], size } })));
      }
    };
    look();
    const id = setInterval(look, 1000);
    return () => {
      here = false;
      clearInterval(id);
    };
  }, [missing, Object.keys(bought).length]);

  const every = [...new Set(lines.flatMap((l) => bought[l.id]?.apps ?? []))];
  const all = downloadState(every);

  const download = (apps: number[], name: string, art: string[]) => {
    const { going, left } = downloadState(apps);
    if (!going && !left.length) return playSound("error");
    playSound("open");
    startDownloads(apps);
    setShown({ apps, name, art });
  };
  const leave = () => {
    dropOrder();
    shop();
  };
  const go = (to: typeof at) => {
    if (to === at) return;
    setAt(to);
    if (typeof to === "number") setFirst(firstOf(to, DONE_ROWS, first));
    playSound("move");
  };
  if (!shown)
    input.current = {
      dir: (e) => {
        consume(e);
        const b = e.detail?.button;
        const last = lines.length - 1;
        if (b === GamepadButton.DIR_UP) go(typeof at !== "number" ? last : Math.max(0, at - 1));
        else if (b === GamepadButton.DIR_DOWN) go(typeof at !== "number" ? at : at < last ? at + 1 : all.done ? "shop" : "all");
        else if (b === GamepadButton.DIR_LEFT && at === "shop") go("all");
        else if (b === GamepadButton.DIR_RIGHT && at === "all") go("shop");
      },
      ok: (e) => {
        consume(e);
        if (at === "shop") {
          playSound("open");
          return leave();
        }
        const l = typeof at === "number" ? lines[at] : lines[0];
        const several = at === "all" && lines.length > 1;
        download(at === "all" ? every : (bought[l.id]?.apps ?? []), several ? `${lines.length} items` : l.name, l.item?.art ?? []);
      },
      back: (e) => {
        consume(e);
        playSound("back");
        leave();
      },
      down: (e) => {
        if (e.detail?.button !== GamepadButton.SELECT) return;
        consume(e);
        playSound("open");
        openLegal();
      },
    };

  const over = shown && <DownloadOver input={input} of={shown} close={() => setShown(null)} />;
  const hints: StoreHint[] = [
    ["face-rt", "Back"],
    ["face-dn", "Enter"],
  ];
  const today = formatDate(new Date());
  return (
    <StorePage depth={DEPTH.cart + 2} title="Purchase Completion" hints={hints} over={over || undefined}>
      <div style={{ position: "absolute", ...CART_PANEL, ...PANEL_LOOK }}>
        <Snow width={CART_PANEL.width + 4} left={-2} seed={31} high={0.5} hang={0.6} />
        <div style={{ position: "absolute", left: 32, top: 19, fontSize: 20, lineHeight: "26px", color: "#e0b795" }}>
          Thank you.
          <br />
          Your purchase has been completed.
        </div>
        <div style={{ position: "absolute", left: 32, top: 79, fontSize: 20, lineHeight: "26px" }}>
          {typeof at === "number" ? at + 1 : lines.length}/{lines.length}
        </div>
        {lines.slice(first, first + DONE_ROWS).map((l, i) => {
          const b = bought[l.id];
          const { going, ready, done } = downloadState(b?.apps ?? []);
          const on = at === first + i && !over;
          return (
            <DownloadRow
              key={l.id}
              n={first + i + 1}
              on={on}
              top={DONE_TOP + i * DONE_STEP}
              art={l.item?.art ?? []}
              of={b?.item?.edition?.of ?? l.name}
              name={l.name}
              by={l.item?.by || b?.item?.by || ""}
              date={today}
              size={b?.size ?? ""}
              button={done ? "Installed" : going ? goingLabel(going) : "Download"}
              here={done}
              off={!ready}
            />
          );
        })}
        {first > 0 && <MoreArrow up top={DONE_TOP - 11} />}
        {first + DONE_ROWS < lines.length && <MoreArrow top={DONE_TOP + DONE_ROWS * DONE_STEP - 1} />}
        <Button on={at === "all" && !over} orange off={all.done || !every.some(owns)} left={225} top={BUTTONS_TOP} width={216}>
          Download All
        </Button>
        <Button on={at === "shop" && !over} left={452} top={BUTTONS_TOP} width={214}>
          Continue Shopping
        </Button>
      </div>
    </StorePage>
  );
}

/** That it wasn't bought, or may not have been, or not yet: over the cart. */
export function OrderEnd({ input, order }: { input: Input; order: At<"done" | "failed"> }) {
  const [right, setRight] = useState(false);
  const failed = order.step === "failed" ? order : null;
  const second = !failed ? "" : failed.unsure ? "Purchase History" : "Checkout on Steam";

  input.current = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      const to = b === GamepadButton.DIR_RIGHT ? true : b === GamepadButton.DIR_LEFT ? false : right;
      if (!second || to === right) return;
      setRight(to);
      playSound("move");
    },
    ok: (e) => {
      consume(e);
      playSound(right ? "open" : "back");
      dropOrder();
      if (right) failed?.unsure ? openHistory() : buyOnSteam();
    },
    back: (e) => {
      consume(e);
      playSound("back");
      dropOrder();
    },
  };
  const text = !failed ? "Your purchase is pending. Steam will let you know when it's completed." : failed.unsure ? `${failed.text}\n\nIt may have been paid for: please look in your purchase history before trying again.` : failed.text;
  return <AddedDialog text={text} added={second ? true : undefined} right={right} labels={["OK", second]} />;
}
