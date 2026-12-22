// A game's page in the Store, as the PS3's PlayStation Store had it (measured from photos of it, and a video of it moving):
// its name, rating and price across the top, its art over what can be done with it, all that's said of it beside them, and
// at the right edge the games recommended: gone to, they slide in over the page, which steps back and blurs. The XMB keeps
// the controller and passes on what's pressed (`input`). Buying goes by the shopping cart; paying is from there.
// An edition of a game, or a bundle, has a page as a game does.
import { GamepadButton } from "@decky/ui";
import { ReactNode, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addToCart, inCart, refreshCart, useCart } from "../cart";
import { downloadOf, installGame, useDownloads, watchDownloads } from "../downloads";
import { playSound } from "../sound";
import { AddOns, bareName, Choosing, FREE, has, endsIn, getDemo, getFree, haveOf, loadDetails, loadShelf, openFromStore, openLegal, owns, readGame, setWishlisted, StoreItem, useDetails, wishlisted } from "../store";
import { DECK } from "../storeFacts";
import { consume, FallbackImg, STAGE_W } from "./common";
import { EditionsBox, NEW_CHOICE, whatIn } from "./EditionsBox";
import { Downloading, DownloadOver, downloadState, goingLabel, isInstalled, startDownloads, toDownload } from "./DownloadOver";
import type { MenuInput } from "./GameMenu";
import { Preview } from "./Preview";
import { ShowGame } from "./showGame";
import { Snow } from "./Snow";
import { openTool, TOOLS } from "./storeHeader";
import { Button, DeckMark, GLASS, GLASS_EDGE, MoreArrow, OFF, RULE, StoreGlyph, StoreHint, useAhead, Warnings, Was } from "./storeParts";
import { StorePage } from "./storePage";

const PAGE = { left: 197, top: 191, width: 858, height: 416 };
// (in the page, as those below)
const BUTTONS = { left: 7, width: 178, top: 227, step: 38, art: 120 }; // (art: what's above them)
const SIX_BUTTONS = { ...BUTTONS, top: 208, step: 34.6, art: 102 };
const SEVEN_BUTTONS = { ...BUTTONS, top: 190, step: 32, art: 86 };
const TEXT = { left: 220, top: 103, width: 612, height: 281.2 };
const TEXT_INSET = 11; // from the line round it, when it's selected (twelve lines fit)
const SCROLL_STEP = 64.8; // three lines
const LIKE = { left: 1061, top: 191, height: 416, out: 397, strip: 25, row: 388, rowH: 74, step: 85.5, rows: 5 };
const PREVIEW_OUT_MS = 250; // (.xmb-store-preview-out)
const NAME_LEFT = 76; // of a game's name, in its row
const NAME_ROOM = 120; // for the names to be worth showing at the edge

const HINTS: StoreHint[] = [
  ["face-rt", "Back"],
  ["face-dn", "Enter"],
];

const FIRST = { button: "" }; // (the first of them)
type At = "text" | "like" | { button: string } | { tool: number };
interface Choice {
  id: string; // (what they say changes, and some come once more's been read)
  label: string;
  orange?: boolean;
  run?: () => void; // (none: there's nothing to do)
}

interface Props {
  input: { current: MenuInput | undefined };
  item: StoreItem;
  depth: number;
  open: (page: StoreItem | AddOns, left?: StoreItem) => void; // (`left`: this page as it's to be come back to)
  back: () => void;
  cart: () => void;
}

export function GameScreen({ input, item, depth, open, back, cart }: Props) {
  useCart(); // (whether it's in it)
  const { text, facts, media, more, options, addOns, loading, settled } = useDetails(item);
  useEffect(() => {
    void loadDetails(item);
    void loadShelf("wishlist"); // (whether it's on it)
    void refreshCart(60000);
  }, [item.id]);
  const [at, setAt] = useState<At>((item.was?.at as At) ?? FIRST);
  const [like, setLike] = useState(item.was?.like ?? { sel: 0, first: 0 });
  // What's said over the page: that it's being put in the cart, that it is (with where to go next), or that something failed.
  const [said, setSaid] = useState<Said | null>(null);
  const [choosing, setChoosing] = useState(item.was?.choosing); // its editions, over the page (as they're to be first)
  const [cameChoosing, setCameChoosing] = useState(!!choosing); // (come back to with them up: they come with the page)
  const choose = (c: Choosing | undefined) => {
    setCameChoosing(false);
    setChoosing(c);
  };
  const [downloading, setDownloading] = useState<Downloading | null>(null); // over the page
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true; // (it's set again should the page be mounted again)
    return () => void (alive.current = false);
  }, []);

  // Its trailers and screenshots, over the page (`closing`: fading out, the page already back).
  const [preview, setPreview] = useState<"open" | "closing" | null>(null);
  useEffect(() => {
    if (preview !== "closing") return;
    const t = setTimeout(() => setPreview(null), PREVIEW_OUT_MS);
    return () => clearTimeout(t);
  }, [preview]);

  const owned = has(item);
  useDownloads(); // (its own, as it goes)
  useEffect(() => (owned || item.demo ? watchDownloads() : undefined), [owned, item.demo]);
  // An edition's: what's in it, what you haven't got first.
  const have = haveOf(item);
  const inIt = item.edition
    ? [
        have.size > 0 && !owned && item.edition.rest ? `You have ${have.size} of the ${item.edition.inside.length}: the price is for the rest.\n` : "",
        `What's in it (${whatIn(item)}):`,
        ...[...item.edition.inside].sort((a, b) => Number(have.has(a.id)) - Number(have.has(b.id))).map((i) => `•  ${bareName(i.name, item.edition!.of)}${have.has(i.id) && !owned ? " (you have it)" : ""}`),
      ]
        .filter((l) => !!l)
        .join("\n")
    : "";
  // What there is to know of it: the most wanted over what's said of it, the rest under that.
  const fact = (label: string, is: string | undefined) =>
    is ? (
      <div key={label}>
        <span style={{ color: "#9cc8ee" }}>{label}:</span> {is}
      </div>
    ) : null;
  const offer = owned ? "" : endsIn(item.ends);
  const before = [
    item.reviews && <div key="reviews">{item.reviews}</div>,
    fact("Release date", item.date),
    offer && fact("Offer", `${item.discount}% off. ${offer}`),
    DECK[item.deck] && (
      <div key="deck">
        <span style={{ color: "#9cc8ee" }}>Steam Deck:</span> <DeckMark deck={item.deck} />
        {DECK[item.deck]}
      </div>
    ),
    fact("Players", facts?.players),
    fact("Controller", facts?.controller),
  ].filter((l) => !!l);
  const after = [fact("Languages", facts?.languages), fact("Spoken", facts?.voices), fact("Features", facts?.features)].filter((l) => !!l);
  // The text scrolls by lines, if there's more of it than fits.
  const textRef = useRef<HTMLDivElement>(null);
  const [scroll, setScroll] = useState({ top: item.was?.top ?? 0, most: 0 });
  useLayoutEffect(() => {
    const most = Math.max(0, (textRef.current?.offsetHeight ?? 0) - (TEXT.height - 2 * TEXT_INSET));
    setScroll((s) => ({ top: Math.min(s.top, most), most }));
  }, [text, inIt, facts, owned]);

  /** Opens a page from this one, to be come back to as it is. */
  const leave = (to: StoreItem | AddOns, c?: Choosing) => open(to, { ...item, was: { at, like, top: scroll.top, choosing: c } });

  const add = async (buys = item.buys) => {
    if (!buys) return;
    setSaid({ text: "Please wait...", busy: true });
    const added = await addToCart(buys);
    if (!alive.current) return;
    playSound(added ? "dialog" : "error");
    setSaid(added ? { text: "The item has been added to your cart.", added: true } : { text: "The item couldn't be added to your cart." });
  };
  const wish = async (on: boolean) => {
    setSaid({ text: "Please wait...", busy: true });
    const done = await setWishlisted(item, on);
    if (!alive.current) return;
    if (!done) playSound("error");
    setSaid(done ? null : { text: "Your wishlist couldn't be changed." });
  };
  // What's yours: downloaded from here if it isn't on this device (an add-on comes with its game).
  const apps = toDownload(item);
  const { going, done } = downloadState(apps);
  const showGame = useContext(ShowGame);
  const shown = useMemo(() => (owned && done ? showGame(apps[0]) : null), [owned, done, apps[0]]); // (in the XMB)
  const download = () => {
    startDownloads(apps);
    setDownloading({ apps, name: item.name, art: item.header });
  };
  // Its demo: tried without having the game.
  const demo = item.edition ? undefined : item.demo;
  const itself = demo === item.id; // (it's what the page is of)
  const demoId = Number(demo);
  const demoGoing = demo ? downloadOf(demoId) : undefined;
  const demoHere = !!demo && !demoGoing && isInstalled(demoId);
  const demoShown = useMemo(() => (demoHere ? showGame(demoId) : null), [demoHere, demoId]);
  const getDemoToo = async () => {
    if (demoGoing) startDownloads([demoId]);
    else {
      setSaid({ text: "Please wait...", busy: true });
      await getDemo(demo!);
      if (!alive.current) return;
      setSaid(null);
      installGame(demoId);
    }
    setDownloading({ apps: [demoId], name: itself ? item.name : `${item.name} Demo`, art: item.header });
  };
  const tryIt: Choice[] = demo
    ? [
        {
          id: "demo",
          orange: itself,
          label: demoGoing ? `Demo: ${goingLabel(demoGoing)}` : demoHere ? (demoShown ? "Go to Demo" : "Demo Installed") : "Download Demo",
          run: demoHere ? (demoShown ?? undefined) : () => void getDemoToo(),
        },
      ]
    : [];
  // Something free. An add-on's no use without its game: that's said, with the way to it, if it isn't yours.
  const get = async () => {
    setSaid({ text: "Please wait...", busy: true });
    if (item.parent && !owns(Number(item.parent))) {
      const game = await readGame(item.parent);
      if (!alive.current) return;
      playSound("dialog");
      return setSaid({
        text: `This is an add-on for ${game?.name ?? "another game"}, which isn't in your library.\n\nYou need the game before you can get this.`,
        ...(game ? { added: true, labels: ["OK", "View Game"], go: () => leave(game) } : {}),
      });
    }
    const got = await getFree(item);
    if (!alive.current) return;
    playSound(got ? "dialog" : "error");
    if (!got) return setSaid({ text: "Steam couldn't add this to your library.\n\nIt may not be available to you, or Steam may need to ask you something first.", added: true, labels: ["OK", "View on Steam"], go: steamPage.run });
    const appid = Number(item.id);
    if (item.parent) setSaid({ text: `${item.name} has been added to your library.\n\nSteam downloads it with the game.` });
    else if (!owns(appid) || isInstalled(appid)) setSaid({ text: `${item.name} has been added to your library.` });
    else
      setSaid({
        text: `${item.name} has been added to your library.`,
        added: true,
        labels: ["OK", "Download"],
        go: download,
      });
  };
  const steamPage: Choice = { id: "steam", label: "View on Steam", run: () => openFromStore(item.page) };
  const show: Choice = {
    id: "preview",
    label: "Preview",
    run: () => {
      if (!media && !loading) void loadDetails(item); // (they couldn't be read: again)
      setPreview("open");
    },
  };
  const free = !item.buys && item.price === FREE;
  const listed = wishlisted(item.id);
  const others = item.edition ? [] : options.filter((o) => o.edition);
  const ways: Choice[] = others.length ? [{ id: "ways", label: `${others.some((o) => o.edition?.named) ? "Editions" : "Bundles"} (${others.length})`, run: () => choose(NEW_CHOICE) }] : [];
  const extras: Choice[] =
    addOns.length && !item.edition ? [{ id: "add-ons", label: `Add-Ons (${addOns.length})`, run: () => leave({ addOnsOf: { ...item, was: undefined }, sel: 0, first: 0, sort: 0, ticked: [] }) }] : [];
  const added = inCart(item.buys) || others.some((o) => inCart(o.buys));
  const known: Choice[] = owned
    ? [
        done
          ? { id: "library", label: shown ? "Go to Game" : "Installed", orange: true, run: shown ?? undefined }
          : { id: "library", label: going ? (going.state === "downloading" ? `Downloading ${goingLabel(going)}` : goingLabel(going)) : "Download", orange: true, run: download },
        ...extras,
        ...ways,
        show,
        steamPage,
      ]
    : [
        // (sold more ways than one: which is chosen first; with one of them in the cart, the others are still there to see)
        ...(!item.buys
          ? []
          : added
            ? [{ id: "cart", label: "View Cart", orange: true, run: cart }, ...ways]
            : [{ id: "cart", label: "Add to Cart", orange: true, run: () => (ways.length ? choose(NEW_CHOICE) : void add()) }]),
        ...(free && !itself ? [{ id: "free", label: "Get It for Free", orange: true, run: () => void get() }] : []),
        ...(item.buys ? [] : ways),
        ...tryIt,
        ...extras,
        show,
        ...(item.edition ? [] : [{ id: "wish", label: listed ? "Remove from Wishlist" : "Add to Wishlist", run: () => void wish(!listed) }]),
        steamPage,
      ];
  const choices = settled ? known : []; // (none till they're all known: they'd shift as they came)
  const box = !!choosing && options.length > 0;

  const button = typeof at === "object" && "button" in at ? Math.max(0, choices.findIndex((c) => c.id === at.button)) : -1;
  const tool = typeof at === "object" && "tool" in at ? at.tool : -1;
  const liking = at === "like" && more.length > 0;
  useAhead(liking ? more[like.sel] : undefined);
  const go = (to: At) => {
    setAt(to);
    playSound(to === "like" ? "open" : "move");
  };
  const select = (sel: number) => {
    if (sel < 0 || sel >= more.length || sel === like.sel) return;
    setLike((l) => ({ sel, first: Math.max(0, Math.min(sel, Math.max(l.first, sel - LIKE.rows + 1))) }));
    playSound("move");
  };

  const move = (b: number | undefined) => {
    const up = b === GamepadButton.DIR_UP;
    const down = b === GamepadButton.DIR_DOWN;
    const left = b === GamepadButton.DIR_LEFT;
    const right = b === GamepadButton.DIR_RIGHT;
    if (liking) {
      if (up || down) select(like.sel + (up ? -1 : 1));
      else if (left) {
        setAt(scroll.most ? "text" : FIRST);
        playSound("back");
      }
    } else if (tool >= 0) {
      if (down) go(FIRST);
      else if (left && tool > 0) go({ tool: tool - 1 });
      else if (right && tool < TOOLS.length - 1) go({ tool: tool + 1 });
    } else if (at === "text") {
      if (up || down) {
        const top = Math.max(0, Math.min(scroll.most, scroll.top + (up ? -SCROLL_STEP : SCROLL_STEP)));
        if (top !== scroll.top) setScroll({ ...scroll, top });
        else if (up) go({ tool: 0 });
      } else if (left) go(FIRST);
      else if (right && more.length) go("like");
    } else {
      if (up) go(button > 0 ? { button: choices[button - 1].id } : { tool: 0 });
      else if (down && button < choices.length - 1) go({ button: choices[button + 1].id });
      else if (right && (scroll.most || more.length)) go(scroll.most ? "text" : "like");
    }
  };
  const pressed: MenuInput = {
    dir: (e) => {
      consume(e);
      move(e.detail?.button);
    },
    ok: (e) => {
      consume(e);
      if (at === "text" || (button >= 0 && !choices.length)) return;
      if (button >= 0 && !choices[button].run) return playSound("error");
      playSound("open");
      if (liking) leave(more[like.sel]);
      else if (tool >= 0) openTool(tool, cart);
      else choices[button]?.run?.();
    },
    back: (e) => {
      consume(e);
      playSound("back");
      if (liking) setAt(scroll.most ? "text" : FIRST);
      else back();
    },
    down: (e) => {
      if (e.detail?.button !== GamepadButton.SELECT) return;
      consume(e);
      playSound("open");
      openLegal();
    },
  };
  input.current = said ? saidInput(said, setSaid, cart) : pressed; // (the boxes over the page take it from there)

  const behind = liking || !!said || !!downloading || box || preview === "open";
  const buttons = choices.length > 6 ? SEVEN_BUTTONS : choices.length > 5 ? SIX_BUTTONS : BUTTONS;
  const rule = (top: number, strong = true) => <div style={{ position: "absolute", left: 7, right: 10, top, height: strong ? 1.5 : 1, background: RULE }} />;
  const view = TEXT.height - 2 * TEXT_INSET;
  return (
    <StorePage depth={depth} tool={tool} blurred={behind} hints={HINTS} over={
        said ? (
          <AddedDialog {...said} />
        ) : downloading ? (
          <DownloadOver input={input} of={downloading} close={() => setDownloading(null)} />
        ) : box ? (
          <EditionsBox
            input={input}
            game={item}
            options={options}
            start={choosing}
            still={cameChoosing}
            close={() => choose(undefined)}
            view={leave}
            add={(o) => {
              choose(undefined);
              void add(o.buys);
            }}
            cart={cart}
          />
        ) : (
          preview && <Preview input={input} media={media} loading={loading} closing={preview === "closing"} close={() => setPreview("closing")} />
        )
      }
      overGoing={!said && preview === "closing"}>
      <div className={`xmb-store-behind${behind ? " xmb-store-blur" : ""}${liking ? " xmb-store-back" : ""}`} style={{ position: "absolute", inset: 0 }}>
        <div
          style={{
            position: "absolute",
            ...PAGE,
            borderRadius: 5,
            background: "linear-gradient(rgba(20,56,106,.96) 0, rgba(17,50,98,.96) 10%, rgba(20,60,116,.95) 45%, rgba(23,68,128,.94) 78%, rgba(25,88,172,.92) 90%, rgba(27,104,210,.9) 100%)",
            boxShadow: "inset 2px 0 3px rgba(5,30,66,.5), inset -2px -1px 3px rgba(5,34,74,.5), 0 1px 3px rgba(0,16,50,.5)",
          }}
        >
          <Snow width={PAGE.width + 4} left={-2} seed={37} hang={0.65} />
          {rule(1)}
          {rule(10, false)}
          <div style={{ position: "absolute", left: 10, top: 15, width: item.full && !owned ? 465 : 515, whiteSpace: "nowrap" }}>
            <div style={{ fontSize: 24, lineHeight: "28px", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</div>
            <div style={{ fontSize: 20, lineHeight: "23px", color: "#b4d6f4", overflow: "hidden", textOverflow: "ellipsis" }}>{item.by}</div>
          </div>
          <div style={{ position: "absolute", right: 13, top: 25, display: "flex", alignItems: "flex-start", gap: 5 }}>
            {item.rating && (
              <>
                <FallbackImg srcs={[item.rating.image]} style={{ height: 45, display: "block" }} />
                <Warnings of={item.rating.warns} />
              </>
            )}
            <div style={{ minWidth: 86, marginLeft: 12, textAlign: "right", fontSize: 22, lineHeight: "26px", whiteSpace: "nowrap", paddingTop: item.discount && !owned ? 0 : 9 }}>
              {owned ? "In Library" : item.price || item.date}
              {item.discount > 0 && !owned && <div style={{ fontSize: 17, lineHeight: "20px", color: OFF }}>-{item.discount}%{item.full && <span style={{ marginLeft: 8 }}><Was>{item.full}</Was></span>}</div>}
            </div>
          </div>
          {rule(86)}

          {settled && (
            <div className="xmb-store-ready">
              <div style={{ position: "absolute", left: 96 - buttons.art / 2, top: 97, width: buttons.art, height: buttons.art, background: "rgba(0,20,60,.5)", boxShadow: "0 1px 3px rgba(0,12,40,.6)" }}>
                <FallbackImg srcs={item.square} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: item.edition ? "50% 0" : "50% 20%", display: "block" }} />
              </div>
              {choices.map((c, i) => (
                <Button key={i} on={button === i && !behind} orange={c.orange} left={buttons.left} top={buttons.top + i * buttons.step} width={buttons.width}>
                  {c.label}
                </Button>
              ))}
            </div>
          )}

          {scroll.most > 0 && (
            <>
              <div style={{ position: "absolute", left: 197, top: TEXT.top + 16, width: 6, height: view - 14, borderRadius: 3, background: "rgba(120,170,225,.4)" }}>
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    width: 6,
                    borderRadius: 3,
                    background: "#dcebf8",
                    height: `${(view / (view + scroll.most)) * 100}%`,
                    top: `${(scroll.top / (view + scroll.most)) * 100}%`,
                    transition: "top 120ms ease-out",
                  }}
                />
              </div>
              {scroll.top > 0 && <MoreArrow up top={TEXT.top + 4} left={200} />}
              {scroll.top < scroll.most && <MoreArrow top={TEXT.top + view + 8} left={200} />}
            </>
          )}
          <div className={at === "text" && !behind ? "xmb-store-on" : undefined} style={{ position: "absolute", ...TEXT, borderRadius: 4 }}>
            <div style={{ position: "absolute", inset: `${TEXT_INSET}px 8px ${TEXT_INSET}px 10px`, overflow: "hidden" }}>
              <div
                ref={textRef}
                style={{ whiteSpace: "pre-line", overflowWrap: "anywhere", fontSize: 18, lineHeight: "21.6px", color: "#e2edf8", transform: `translateY(${-scroll.top}px)`, transition: "transform 120ms ease-out" }}
              >
                {loading ? (
                  "Please wait..."
                ) : (
                  <>
                    {before}
                    <div style={{ margin: "21.6px 0" }}>{[inIt, text].filter((l) => !!l).join("\n\n")}</div>
                    {after}
                  </>
                )}
              </div>
            </div>
          </div>
          {more.length > 0 && (
            <svg className={behind ? undefined : "xmb-store-next"} viewBox="0 0 10 14" width={10} height={14} style={{ position: "absolute", right: 5, top: 203 }}>
              <path d="M1.5 1.5L8.5 7l-7 5.5z" fill="#cfe6fb" stroke="#cfe6fb" strokeLinejoin="round" />
            </svg>
          )}
        </div>
      </div>

      <div className={said || box || preview === "open" ? "xmb-store-behind xmb-store-blur" : "xmb-store-behind"} style={{ position: "absolute", inset: 0 }}>
        <Likes items={more} sel={like.sel} first={like.first} out={liking} />
      </div>
    </StorePage>
  );
}

/** The games recommended: at the right edge (their names too, where the screen's wide enough), or `out`, over the page. */
function Likes({ items, sel, first, out }: { items: StoreItem[]; sel: number; first: number; out: boolean }) {
  // (what there is of the screen past their art)
  const ref = useRef<HTMLDivElement>(null);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const edge = ref.current ? parseFloat(getComputedStyle(ref.current).getPropertyValue("--xmb-edge")) || 0 : 0;
    setRoom(STAGE_W + edge - (LIKE.left + LIKE.strip + 10 + NAME_LEFT) - 14);
  }); // (each time: the screen's size may not be known yet at first)
  const names = room >= NAME_ROOM;
  return (
    <div ref={ref} className="xmb-store-slide" style={{ position: "absolute", left: LIKE.left, top: LIKE.top, height: LIKE.height, transform: out ? `translateX(${-LIKE.out}px)` : undefined }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: LIKE.strip, height: LIKE.height, borderRadius: 6, background: GLASS, boxShadow: GLASS_EDGE }}>
        <div
          style={{ position: "absolute", left: 0, top: LIKE.height / 2 + 60, width: 140, height: LIKE.strip, lineHeight: `${LIKE.strip - 2}px`, textAlign: "center", fontSize: 19, letterSpacing: 0, transform: "rotate(-90deg)", transformOrigin: "0 0", whiteSpace: "nowrap", marginTop: 10 }}
        >
          You May Like
        </div>
      </div>
      {Array.from({ length: LIKE.rows }, (_, i) => {
        const item = items[first + i];
        const on = out && sel === first + i;
        return (
          <div
            key={item?.id ?? `empty-${i}`}
            className={on ? "xmb-store-on" : undefined}
            // (at the edge, they go on past the end of the screen)
            style={{ position: "absolute", left: LIKE.strip + 10, top: i * LIKE.step, width: out ? LIKE.row : 900, height: LIKE.rowH, borderRadius: 5, background: GLASS, boxShadow: GLASS_EDGE, zIndex: on ? 1 : undefined }}
          >
            {item && (
              <>
                <div style={{ position: "absolute", left: 7, top: 7, width: 60, height: 60, borderRadius: 4, overflow: "hidden", background: "rgba(0,20,60,.5)", boxShadow: "0 1px 3px rgba(0,12,40,.6)" }}>
                  <FallbackImg srcs={item.square} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />
                </div>
                {names && (
                  <div style={{ position: "absolute", left: NAME_LEFT, width: Math.min(room, LIKE.row - 86), top: 0, height: LIKE.rowH, display: "flex", flexDirection: "column", justifyContent: "center", opacity: out ? 0 : 1, transition: "opacity 120ms" }}>
                    <div style={{ fontSize: 17, lineHeight: "19px", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.name}</div>
                    <div style={{ fontSize: 15, lineHeight: "18px", color: "#b4d6f4", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{item.by}</div>
                  </div>
                )}
                <div style={{ position: "absolute", left: NAME_LEFT, width: LIKE.row - 86, top: 13, whiteSpace: "nowrap", opacity: out ? 1 : 0, transition: "opacity 120ms" }}>
                  <div style={{ fontSize: 21, lineHeight: "24px", overflow: "hidden", textOverflow: "ellipsis" }}>{item.name}</div>
                  <div style={{ fontSize: 18, lineHeight: "22px", overflow: "hidden", textOverflow: "ellipsis" }}>{item.by}</div>
                </div>
              </>
            )}
          </div>
        );
      })}
      {out && (
        <>
          <div
            style={{
              position: "absolute",
              left: 45,
              top: LIKE.height + 6,
              width: 73,
              height: 18,
              textAlign: "center",
              fontSize: 15,
              lineHeight: "18px",
              letterSpacing: 0,
              borderRadius: 2,
              background: "linear-gradient(#2c6da6, #1e64af 25%, #1f6bbd 60%, #1e76d5)",
            }}
          >
            {sel + 1}/{items.length}
          </div>
          {first > 0 && <MoreArrow up top={-11} left={215} />}
          {first + LIKE.rows < items.length && <MoreArrow top={LIKE.height + 4} left={215} />}
        </>
      )}
    </div>
  );
}

/** What's said over a page: `busy`, that something's being done; `added`, where to go from there, `right` being the second of the two. */
export interface Said {
  text: string;
  busy?: true;
  added?: true;
  right?: boolean;
  labels?: [string, string]; // of the two, if they're others,
  go?: () => void; // and where the second goes
}

/** What's pressed while something's said. */
export const saidInput = (said: Said, set: (said: Said | null) => void, cart: () => void): MenuInput => ({
  dir: (e) => {
    consume(e);
    const b = e.detail?.button;
    const right = b === GamepadButton.DIR_RIGHT ? true : b === GamepadButton.DIR_LEFT ? false : !!said.right;
    if (!said.added || right === !!said.right) return;
    set({ ...said, right });
    playSound("move");
  },
  ok: (e) => {
    consume(e);
    if (said.busy) return;
    set(null);
    playSound(said.right ? "open" : "back");
    if (said.right) (said.go ?? cart)();
  },
  back: (e) => {
    consume(e);
    if (said.busy) return;
    playSound("back");
    set(null);
  },
});

export function AddedDialog({ text, busy, added, right, labels = ["Continue Shopping", "View Cart"] }: Said): ReactNode {
  return (
    <div className="xmb-enter" style={{ position: "absolute", left: 288, top: 209, width: 731, height: 358, borderRadius: 4, background: "linear-gradient(rgba(44,84,136,.86), rgba(38,80,138,.84) 60%, rgba(50,104,178,.84))", boxShadow: GLASS_EDGE }}>
      <div style={{ position: "absolute", left: 56, right: 40, top: 42, fontSize: 21, lineHeight: "26px", whiteSpace: "pre-line" }}>{text}</div>
      {!busy && (
        <>
          {added ? (
            <>
              <Button on={!right} left={144} top={276} width={219}>
                {labels[0]}
              </Button>
              <Button on={!!right} left={371} top={276} width={213}>
                {labels[1]}
              </Button>
            </>
          ) : (
            <Button on left={256} top={276} width={219}>
              OK
            </Button>
          )}
          <div style={{ position: "absolute", left: 0, right: 0, top: 316, display: "flex", justifyContent: "center", alignItems: "center", gap: 10, fontSize: 18 }}>
            <StoreGlyph b="face-dn" />
            Enter
          </div>
        </>
      )}
    </div>
  );
}
