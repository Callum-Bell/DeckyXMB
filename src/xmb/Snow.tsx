// Snow on the Store in winter (December, to the sixth of January): lying along the tops of its panels and pictures, in a drift
// at the foot of the screen, and falling behind it all. Each bit of it's drawn from a number, so it's the same every time.
import { memo } from "react";
import { getSettings } from "../settings";

const isWinter = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 6);
const isSnowy = () => getSettings().seasonal && isWinter();

/** Numbers from 0 to 1, the same ones each time for a seed. */
function numbers(seed: number) {
  let n = (seed * 2654435761) >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), n | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
type Point = [number, number];
/** A soft line through between points (each is a corner rounded off). */
const through = (p: Point[]) => p.slice(1, -1).map(([x, y], i) => `Q${x.toFixed(1)} ${y.toFixed(1)} ${((x + p[i + 2][0]) / 2).toFixed(1)} ${((y + p[i + 2][1]) / 2).toFixed(1)}`).join("");

const EDGE = 18; // where what it lies on is, in its picture
const HEIGHT = 42;

/** The outline of some lying `width` long: humps over the edge, and where it hangs down over the front. */
function lying(width: number, seed: number, deep: number, high: number, hang: number): string {
  const next = numbers(seed);
  const low = (x: number) => Math.min(1, x / 16, (width - x) / 16); // (thinner to its ends)
  const top: Point[] = [[0, EDGE + 1]];
  for (let x = 5; x < width - 4; x += 16 + next() * 34) top.push([x, EDGE - (4.5 + next() * 8) * deep * high * Math.max(0.35, low(x))]);
  top.push([width - 3, EDGE - 2 * deep], [width, EDGE + 1]);
  const front: Point[] = [[width, EDGE + 1]];
  let hangs = false;
  for (let x = width - 5; x > 4; x -= 7 + next() * 13) {
    front.push([x, EDGE + (hangs ? 5 + next() ** 2 * 15 : 1.5 + next() * 2.5) * deep * hang * Math.max(0.3, low(x))]);
    hangs = !hangs;
  }
  front.push([0, EDGE + 1]);
  return `M0 ${EDGE + 1}L${top[1].map((n) => n.toFixed(1)).join(" ")}${through(top)}L${width} ${EDGE + 1}${through(front)}L0 ${EDGE + 1}Z`;
}

/** Snow lying on the top edge of what it's put in (`left` along it). `high`, `hang`: less of it above the edge, or over the front, where there's writing. */
export const Snow = memo(function Snow({ width, seed = 1, deep = 1, high = 1, hang = 1, left = 0 }: { width: number; seed?: number; deep?: number; high?: number; hang?: number; left?: number }) {
  if (!isSnowy()) return null;
  const id = `snow-${seed}-${Math.round(width)}`;
  const d = lying(width, seed, deep, high, hang);
  return (
    <svg width={width} height={HEIGHT} viewBox={`0 0 ${width} ${HEIGHT}`} style={{ position: "absolute", left, top: -EDGE, zIndex: 2, overflow: "visible", pointerEvents: "none", filter: "drop-shadow(0 2px 1.5px rgba(0,22,66,.55))" }}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" y1={EDGE - 11 * deep} x2="0" y2={EDGE + 13 * deep}>
          <stop offset="0" stopColor="#fff" />
          <stop offset=".45" stopColor="#f1f8ff" />
          <stop offset=".7" stopColor="#cfe3f8" />
          <stop offset="1" stopColor="#a3c5ea" />
        </linearGradient>
      </defs>
      <path d={d} fill={`url(#${id})`} />
    </svg>
  );
});

/** One sheet of flakes, repeated over the screen: each a soft dot. */
function flakes(size: number, count: number, seed: number, small: number, large: number): string {
  const next = numbers(seed);
  return Array.from({ length: count }, () => {
    const r = small + next() * (large - small);
    const at = () => (r + next() * (size - 2 * r)).toFixed(0); // (whole in the sheet)
    return `radial-gradient(circle at ${at()}px ${at()}px, rgba(255,255,255,${(0.45 + next() * 0.45).toFixed(2)}) 0, rgba(235,246,255,.3) ${(r * 0.55).toFixed(1)}px, rgba(235,246,255,0) ${r.toFixed(1)}px)`;
  }).join();
}
const SHEETS = [
  { size: 470, art: flakes(470, 20, 11, 1.6, 3.2), seconds: 34, sway: 11 },
  { size: 830, art: flakes(830, 20, 29, 3, 6), seconds: 33, sway: 8 },
];
const FALL_CSS = `
@keyframes xmbSnowFall { to { transform: translateY(var(--sheet)); } }
@keyframes xmbSnowSway { from { transform: translateX(-16px); } to { transform: translateX(16px); } }
`;

const DRIFT = (() => {
  const next = numbers(7);
  const hills = (from: number, by: number) => {
    const p: Point[] = [[-40, from]];
    for (let x = 0; x < 1040; x += 70 + next() * 90) p.push([x, from - next() * by]);
    p.push([1040, from], [1080, from]);
    return `M-40 100L-40 ${from}${through(p)}L1080 100Z`;
  };
  return [hills(52, 34), hills(76, 30)];
})();

/** Falling behind the Store, with what's settled at the foot of the screen. (Only moved, never drawn again.) */
export const Snowfall = () =>
  isSnowy() ? (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      <style>{FALL_CSS}</style>
      {SHEETS.map((s) => (
        <div key={s.size} style={{ position: "absolute", inset: "0 -20px", animation: `xmbSnowSway ${s.sway}s ease-in-out infinite alternate`, willChange: "transform" }}>
          <div style={{ position: "absolute", left: 0, right: 0, top: -s.size, bottom: 0, background: s.art, backgroundSize: `${s.size}px ${s.size}px`, ["--sheet" as string]: `${s.size}px`, animation: `xmbSnowFall ${s.seconds}s linear infinite`, willChange: "transform" }} />
        </div>
      ))}
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" style={{ position: "absolute", left: 0, bottom: 0, width: "100%", height: "10vh" }}>
        <defs>
          <linearGradient id="snow-drift" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#e4f1ff" />
            <stop offset="1" stopColor="#7fb2ec" />
          </linearGradient>
        </defs>
        <path d={DRIFT[0]} fill="#8fbdf0" opacity=".55" />
        <path d={DRIFT[1]} fill="url(#snow-drift)" opacity=".9" />
      </svg>
    </div>
  ) : null;
