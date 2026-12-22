// What's told of the game selected, in a panel beside a grid or a list of them (measured from a capture of the PS3's).
import type { ReactNode } from "react";
import { has, StoreItem } from "../store";
import { DECK } from "../storeFacts";
import { FallbackImg } from "./common";
import { Snow } from "./Snow";
import { ABOUT_LOOK, DeckMark, OFF, Raised, Warnings, Was } from "./storeParts";

const ABOUT = { left: 195.5, top: 191, width: 436, height: 436 };
const BIG_ART = 149;

/** A game's art, as its icon. */
export const GameIcon = ({ item, size }: { item: StoreItem; size: number }) => (
  <Raised size={size}>
    <FallbackImg srcs={item.square} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: "50% 20%", display: "block" }} />
  </Raised>
);

/** The game selected, told of: what it is, who by, what it costs, when it's out, its rating, and a few lines about it. */
const About = ({ item }: { item: StoreItem }) => (
  <>
    <div style={{ position: "absolute", left: 20, top: 19 }}>
      <GameIcon key={item.id} item={item} size={BIG_ART} />
    </div>
    <div style={{ position: "absolute", left: 189, right: 14, top: 17, fontSize: 19, lineHeight: "20px" }}>
      <div style={{ display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden", marginBottom: 5 }}>{item.name}</div>
      <div style={{ color: "#b4d6f4", fontSize: 17 }}>
        <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item.by}</div>
        <div>
          {has(item) ? "In Library" : item.price}
          {!has(item) && item.discount > 0 && (
            <>
              <span style={{ margin: "0 8px", color: OFF }}>-{item.discount}%</span>
              {item.full && <Was>{item.full}</Was>}
            </>
          )}
        </div>
        <div>{item.date}</div>
      </div>
    </div>
    {item.rating && (
      <div style={{ position: "absolute", right: 14, top: 124, display: "flex", alignItems: "flex-end", gap: 5 }}>
        <Warnings of={item.rating.warns} />
        <FallbackImg key={item.id} srcs={[item.rating.image]} style={{ height: 45, display: "block" }} />
      </div>
    )}
    <div style={{ position: "absolute", left: 13, right: 20, top: 186, fontSize: 18, lineHeight: "21.3px", color: "#d8e8f7" }}>
      <div style={{ display: "-webkit-box", WebkitLineClamp: 8, WebkitBoxOrient: "vertical", overflow: "hidden" }}>{item.about}</div>
      <div style={{ marginTop: 12, fontSize: 16, color: "#b4d6f4" }}>
        {item.reviews}
        {DECK[item.deck] && (
          <div>
            <DeckMark deck={item.deck} size={15} />
            {DECK[item.deck]} on Steam Deck
          </div>
        )}
      </div>
    </div>
  </>
);

/** The panel; without a game, it says `children`. */
export const AboutPanel = ({ item, children }: { item: StoreItem | undefined; children?: ReactNode }) => (
  <div
    style={{
      position: "absolute",
      ...ABOUT,
      ...ABOUT_LOOK,
    }}
  >
    <Snow width={ABOUT.width + 4} left={-2} seed={41} hang={0.75} />
    {item ? <About item={item} /> : <div style={{ paddingTop: 190, textAlign: "center", fontSize: 20 }}>{children}</div>}
  </div>
);
