// The shopping cart as the PS3's PlayStation Store showed it, measured from a photo of one (straightened, and scaled as the
// other pages are): the wallet above, room for three items, what they come to and what's left, and the ways on. The XMB
// keeps the controller and passes on what's pressed (`input`). Paying for it is CheckoutScreen.tsx's.
import { GamepadButton } from "@decky/ui";
import { useEffect, useRef, useState } from "react";
import { dropOrder, startOrder, useOrder } from "../checkout";
import { CartItem, refreshCart, removeFromCart, useCart } from "../cart";
import { playSound } from "../sound";
import { addFunds, keepStorePlace, openFromStore, openLegal, readSold, Shown, storeAway, StoreItem, storePlace, useStorePlace } from "../store";
import { Amount, CART_PANEL as PANEL, CART_LIST as LIST, WalletBar } from "./cartParts";
import { ConfirmPurchase, MethodBox, OrderEnd, PurchaseCompletion } from "./CheckoutScreen";
import { consume } from "./common";
import type { MenuInput } from "./GameMenu";
import { GamePages } from "./GamePages";
import { ConfirmScreen } from "./pages";
import { Searchable } from "./SearchBox";
import { Snow } from "./Snow";
import { AHEAD_MS, Button, firstOf, ItemRow, MoreArrow, PANEL_LOOK, ROW_STEP, RULE, StoreHint } from "./storeParts";
import { DEPTH, StorePage } from "./storePage";

const ROWS = 3; // shown at once: the rest are scrolled to
const TOTAL_TOP = 224;
const LEFT_TOP = 288;
const BUTTONS_TOP = 423;

// Where the selection is: Add Funds, an item, or one of the two buttons below.
type At = "funds" | "shop" | "pay" | number;

interface Props {
  input: { current: MenuInput | undefined };
  close: () => void;
  shop: () => void;
}

/** The cart, or the page of a game opened from it (and those opened from that): Back from the first is the cart again. */
export function CartScreen(props: Props) {
  const games = useStorePlace().cart?.games ?? [];
  const to = (next: Shown[]) => keepStorePlace({ ...storePlace(), cart: { alone: !!storePlace().cart?.alone, games: next } });
  const chosen = useState<At>("pay"); // (kept while a game's page is open)
  const rows = useState(0); // (likewise the first row shown)
  // Paying for it, over the cart and then in its place. (Left some other way than to a page of Steam's, it's let go of.)
  const order = useOrder();
  useEffect(() => () => void (storeAway() || dropOrder()), []);
  if (games.length)
    return (
      <Searchable input={props.input} pages={games} set={to}>
        {(input) => <GamePages input={input} pages={games} set={to} depth={DEPTH.cart} cart={() => to([])} />}
      </Searchable>
    );
  if (order?.step === "review" || order?.step === "buying") return <ConfirmPurchase input={props.input} order={order} close={props.close} />;
  if (order?.step === "done" && !order.pending) return <PurchaseCompletion input={props.input} order={order} shop={props.shop} />;
  return <Cart {...props} at={chosen} rows={rows} open={(item) => to([item])} />;
}

/** The page of what an item is. (An edition has its own: it isn't the game as the Store has it.) */
async function pageOf(item: CartItem): Promise<StoreItem | null> {
  const page = item.pack && (await readSold(item.pack));
  return page?.edition ? { ...page, price: item.price || page.price } : page;
}

function Cart({ input, close, shop, at: [chosen, setAt], rows: [kept, keepFirst], open }: Props & { at: [At, (at: At) => void]; rows: [number, (first: number) => void]; open: (item: StoreItem) => void }) {
  const { cart, state } = useCart();
  useEffect(() => void refreshCart(), []);
  const items = cart?.items ?? [];
  const canPay = items.length > 0;
  const [removing, setRemoving] = useState<{ item: CartItem; yes: boolean } | null>(null);
  const at: At = typeof chosen === "number" ? (items.length ? Math.min(chosen, items.length - 1) : "shop") : chosen === "pay" && !canPay ? "shop" : chosen;

  // (the rows scrolled so the selected one's among those shown)
  const from = Math.min(typeof at === "number" ? firstOf(at, ROWS, kept) : kept, Math.max(0, items.length - ROWS));
  const shown = items.slice(from, from + ROWS);

  // (the one selected's read once it's been stayed on, so its page opens at once)
  const pack = typeof at === "number" ? items[at].pack : null;
  useEffect(() => {
    if (!pack) return;
    const t = setTimeout(() => void readSold(pack), AHEAD_MS);
    return () => clearTimeout(t);
  }, [typeof at === "number" ? items[at].buys : ""]);
  const opening = useRef(""); // the item whose page is being read: nothing else pressed since
  useEffect(() => () => void (opening.current = ""), []);
  const openItem = async (item: CartItem) => {
    if (opening.current === item.id) return;
    opening.current = item.id;
    const game = await pageOf(item);
    if (opening.current !== item.id) return;
    opening.current = "";
    if (game) open(game);
    else if (item.page) openFromStore(item.page); // (it couldn't be read)
    else playSound("error");
  };

  const go = (to: At) => {
    if (to === at) return;
    opening.current = "";
    setAt(to);
    if (typeof to === "number") keepFirst(firstOf(to, ROWS, from));
    playSound("move");
  };
  const order = useOrder();
  const paying = order?.step === "opening" || order?.step === "method" || order?.step === "pricing";
  const ended = order?.step === "done" || order?.step === "failed";
  const over = paying && cart ? <MethodBox input={input} order={order} cart={cart} /> : ended ? <OrderEnd input={input} order={order} /> : undefined;
  const pressed: MenuInput = {
    dir: (e) => {
      consume(e);
      const b = e.detail?.button;
      if (removing) {
        const yes = b === GamepadButton.DIR_LEFT ? true : b === GamepadButton.DIR_RIGHT ? false : removing.yes;
        if (yes === removing.yes) return;
        setRemoving({ ...removing, yes });
        return playSound("move");
      }
      const last = items.length - 1;
      if (b === GamepadButton.DIR_UP) go(at === "funds" ? at : typeof at !== "number" ? (items.length ? last : cart?.wallet ? "funds" : at) : at > 0 ? at - 1 : cart?.wallet ? "funds" : at);
      else if (b === GamepadButton.DIR_DOWN) go(at === "funds" ? (items.length ? 0 : "shop") : typeof at !== "number" ? at : at < last ? at + 1 : canPay ? "pay" : "shop");
      else if (b === GamepadButton.DIR_LEFT && at === "pay") go("shop");
      else if (b === GamepadButton.DIR_RIGHT && at === "shop" && canPay) go("pay");
    },
    ok: (e) => {
      consume(e);
      if (removing) {
        const { item, yes } = removing;
        setRemoving(null);
        playSound(yes ? "open" : "back");
        if (yes) void removeFromCart(item.id);
        return;
      }
      if (typeof at === "number" && !items[at].page && !items[at].pack) return playSound("error");
      playSound("open");
      if (at === "funds") addFunds();
      else if (at === "shop") shop();
      else if (at === "pay") void startOrder();
      else void openItem(items[at]);
    },
    back: (e) => {
      consume(e);
      opening.current = "";
      playSound("back");
      if (removing) setRemoving(null);
      else close();
    },
    options: (e) => {
      consume(e);
      if (removing) return;
      if (typeof at !== "number") return playSound("error");
      opening.current = "";
      playSound("dialog");
      setRemoving({ item: items[at], yes: false });
    },
    down: (e) => {
      if (e.detail?.button !== GamepadButton.SELECT || removing) return;
      consume(e);
      playSound("open");
      openLegal();
    },
  };
  if (!over) input.current = pressed; // (what's over it takes it from there)

  if (removing) return <ConfirmScreen text={`Do you want to remove "${removing.item.name}" from the shopping cart?`} yes={removing.yes} />;
  const hints: StoreHint[] = [
    ["face-rt", "Back"],
    ["face-dn", "Enter"],
    ...(typeof at === "number" ? [["face-up", "Remove"] as StoreHint] : []),
  ];
  return (
    <StorePage depth={DEPTH.cart} title="Shopping Cart" hints={hints} over={over}>
      <div
        className={over ? "xmb-store-behind xmb-store-blur" : "xmb-store-behind"}
        style={{
          position: "absolute",
          ...PANEL,
          ...PANEL_LOOK,
        }}
      >
        <Snow width={PANEL.width + 4} left={-2} seed={31} high={0.5} hang={0.6} />
        <WalletBar has={cart?.wallet} on={at === "funds" && !over} />
        <div style={{ position: "absolute", left: LIST.left, top: LIST.top, width: LIST.width, borderTop: `2px solid ${RULE}` }}>
          {shown.map((item, i) => (
            <ItemRow
              key={item.id}
              item={item}
              art={item.art}
              n={from + i + 1}
              on={at === from + i && !over}
              top={2 + i * ROW_STEP}
              width={LIST.width}
              price={item.price}
              note={item.discount ? `-${item.discount}%` : ""}
            />
          ))}
          {!items.length && (
            <div style={{ paddingTop: 72, textAlign: "center", fontSize: 21 }}>
              {state === "loading" ? "Please wait..." : state === "failed" ? "The shopping cart couldn't be read." : "There are no items in the shopping cart."}
            </div>
          )}
        </div>
        {from > 0 && <MoreArrow up top={LIST.top - 11} />}
        {from + ROWS < items.length && <MoreArrow top={TOTAL_TOP - 9} />}
        <Amount of="Total Purchase Price" is={canPay ? cart!.total : ""} top={TOTAL_TOP} />
        <Amount of={cart?.left?.short ? "Still to Pay After Wallet" : "Remaining Wallet Amount"} is={canPay && cart!.left ? cart!.left.amount : ""} top={LEFT_TOP} line={34} />
        <Button on={at === "shop" && !over} left={225} top={BUTTONS_TOP} width={216}>
          Continue Shopping
        </Button>
        <Button on={at === "pay" && !over} off={!canPay} left={452} top={BUTTONS_TOP} width={214}>
          Proceed to Checkout
        </Button>
      </div>
    </StorePage>
  );
}
