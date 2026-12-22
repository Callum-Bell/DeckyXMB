// The PS3 store's Download List (from a photo of one): all you've got, the last first, each with the button to download it.
import { GamepadButton } from "@decky/ui";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { formatDate } from "../datetime";
import { sizeOf, useDownloads, watchDownloads } from "../downloads";
import { gamesGot } from "../library";
import { playSound } from "../sound";
import { DownloadList, openLegal, readGame, readGames, StoreItem, useGamesRead } from "../store";
import { CART_PANEL } from "./cartParts";
import { consume } from "./common";
import { Downloading, DownloadOver, DownloadRow, downloadState, goingLabel, startDownloads } from "./DownloadOver";
import type { MenuInput } from "./GameMenu";
import { ShowGame } from "./showGame";
import { Snow } from "./Snow";
import { Button, firstOf, MoreArrow, PANEL_LOOK, StoreHint } from "./storeParts";
import { StorePage } from "./storePage";

const ROWS = 4;
const TOP = 70;
const STEP = 79;
const BAR = { left: 7, top: TOP + 4, width: 5, height: ROWS * STEP - 18 };
const LOOK_MS = 150; // stayed on, before what's there is asked for
const sizes = new Map<number, string>(); // (as last read)

interface Props {
  input: { current: MenuInput | undefined };
  page: DownloadList;
  depth: number;
  keep: (page: DownloadList) => void;
  open: (item: StoreItem) => void;
  back: () => void;
}

export function DownloadListScreen({ input, page, depth, keep, open, back }: Props) {
  const got = useMemo(gamesGot, []);
  const read = useGamesRead();
  useDownloads();
  useEffect(() => watchDownloads(), []);
  const sel = Math.max(0, Math.min(page.sel, got.length - 1));
  const from = Math.max(0, Math.min(firstOf(sel, ROWS, page.first), got.length - ROWS));
  const shown = got.slice(from, from + ROWS);
  const [onButton, setOnButton] = useState(!got.length);
  const [over, setOver] = useState<Downloading | null>(null); // downloading, over the page
  const [, again] = useState(0);
  const showGame = useContext(ShowGame);

  // (who they're by from the Store, a good many at a time; their sizes from your library, those on screen)
  useEffect(() => {
    let here = true;
    const t = setTimeout(() => {
      void readGames(got.slice(Math.max(0, from - ROWS), from + 40).map((g) => String(g.appid)));
      for (const { appid } of got.slice(from, from + 2 * ROWS))
        if (!sizes.has(appid))
          void sizeOf([appid]).then((size) => {
            if (!size) return;
            sizes.set(appid, size);
            if (here) again((n) => n + 1);
          });
    }, LOOK_MS);
    return () => {
      here = false;
      clearTimeout(t);
    };
  }, [from]);

  const opening = useRef(0); // the one whose page is being read: nothing else pressed since
  useEffect(() => () => void (opening.current = 0), []);
  const openPage = async (appid: number) => {
    opening.current = appid;
    const item = await readGame(String(appid));
    if (opening.current !== appid) return;
    opening.current = 0;
    if (item) open(item);
    else playSound("error"); // (not sold any more)
  };

  const go = (to: number) => {
    opening.current = 0;
    if (to < 0 || to >= got.length) {
      if (onButton) return;
      setOnButton(true);
    } else {
      if (to === sel && !onButton) return;
      setOnButton(false);
      keep({ ...page, sel: to, first: firstOf(to, ROWS, from) });
    }
    playSound("move");
  };
  if (!over)
    input.current = {
      dir: (e) => {
        consume(e);
        const b = e.detail?.button;
        if (!got.length) return;
        if (onButton) {
          if (b === GamepadButton.DIR_UP) go(sel);
        } else if (b === GamepadButton.DIR_UP) go(sel - 1);
        else if (b === GamepadButton.DIR_DOWN) go(sel + 1);
        // (◀ ▶ a page at a time)
        else if (b === GamepadButton.DIR_LEFT || b === GamepadButton.DIR_RIGHT) {
          const by = b === GamepadButton.DIR_LEFT ? -ROWS : ROWS;
          const to = Math.max(0, Math.min(got.length - 1, sel + by));
          if (to === sel) return;
          keep({ ...page, sel: to, first: firstOf(to, ROWS, Math.max(0, Math.min(got.length - ROWS, from + by))) });
          playSound("move");
        }
      },
      ok: (e) => {
        consume(e);
        opening.current = 0;
        if (onButton) {
          playSound("open");
          return back();
        }
        const g = got[sel];
        const { done } = downloadState([g.appid]);
        const to = done ? showGame(g.appid) : null;
        if (done && !to) return playSound("error");
        playSound("open");
        if (to) return to();
        startDownloads([g.appid]);
        const item = read(String(g.appid));
        setOver({ apps: [g.appid], name: g.name, art: item?.header ?? [...g.art].reverse() });
      },
      back: (e) => {
        consume(e);
        playSound("back");
        back();
      },
      options: (e) => {
        consume(e);
        if (onButton) return;
        playSound("open");
        void openPage(got[sel].appid);
      },
      down: (e) => {
        if (e.detail?.button !== GamepadButton.SELECT) return;
        consume(e);
        playSound("open");
        openLegal();
      },
    };

  const hints: StoreHint[] = [
    ["face-rt", "Back"],
    ["face-dn", "Enter"],
    ...(onButton ? [] : [["face-up", "View Its Page"] as StoreHint]),
  ];
  const thumb = Math.max(18, (BAR.height * ROWS) / got.length);
  return (
    <StorePage depth={depth} title="Download List" hints={hints} over={over ? <DownloadOver input={input} of={over} close={() => setOver(null)} /> : undefined}>
      <div style={{ position: "absolute", ...CART_PANEL, ...PANEL_LOOK }}>
        <Snow width={CART_PANEL.width + 4} left={-2} seed={31} high={0.5} hang={0.6} />
        {got.length > 0 ? (
          <div style={{ position: "absolute", left: 28, top: 36, fontSize: 20, lineHeight: "26px", letterSpacing: 0 }}>
            {sel + 1}/{got.length}
          </div>
        ) : (
          <div style={{ position: "absolute", left: 0, right: 0, top: 190, textAlign: "center", fontSize: 21 }}>There are no items to download.</div>
        )}
        {got.length > ROWS && (
          <>
            <div style={{ position: "absolute", ...BAR, borderRadius: 3, background: "rgba(120,170,225,.35)" }}>
              <div style={{ position: "absolute", left: 0, width: BAR.width, height: thumb, borderRadius: 3, background: "#dcebf8", top: ((BAR.height - thumb) * from) / (got.length - ROWS), transition: "top 120ms ease-out" }} />
            </div>
            {from > 0 && <MoreArrow up top={BAR.top - 11} left={BAR.left + 2.5} />}
            {from + ROWS < got.length && <MoreArrow top={BAR.top + BAR.height + 5} left={BAR.left + 2.5} />}
          </>
        )}
        {shown.map((g, i) => {
          const { going, done } = downloadState([g.appid]);
          const item = read(String(g.appid));
          return (
            <DownloadRow
              key={g.appid}
              n={from + i + 1}
              on={!onButton && !over && sel === from + i}
              top={TOP + i * STEP}
              art={item?.square ?? g.art}
              of={g.name}
              name={g.name}
              by={item?.by ?? ""}
              date={g.at ? formatDate(new Date(g.at * 1000)) : ""}
              size={sizes.get(g.appid) ?? ""}
              button={done ? "Go to Game" : going ? goingLabel(going) : "Download"}
              here={done}
              off={false}
            />
          );
        })}
        <Button on={onButton && !over} left={340} top={423} width={216}>
          Continue Shopping
        </Button>
      </div>
    </StorePage>
  );
}
