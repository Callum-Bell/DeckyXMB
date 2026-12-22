// Takes a 1920x1080 screenshot of Big Picture into screenshots/, over Steam's remote debugging (Decky's Developer mode
// turns it on, at port 8081). It only watches: nothing on the device is changed.
//
//   npm run screenshot -- <device ip> [name = xmb-<date and time>]
//
// (The ip can be set in DECK_IP instead.)
//
// With the XMB open over a game, the game itself can't be seen this way: the last screenshot Steam took of it is put
// behind. So take one in the game first (Steam + R1, or F12), then open the XMB. (This needs ffmpeg, on PATH or its path
// in FFMPEG: winget install Gyan.FFmpeg)
import { execFileSync } from "child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "fs";
import { tmpdir } from "os";
import { join } from "path";

const [ip = process.env.DECK_IP, name = `xmb-${new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-")}`] = process.argv.slice(2);
if (!ip) {
  console.log("Usage: npm run screenshot -- <device ip> [name = xmb-<date and time>]");
  process.exit(1);
}

const pages = await (await fetch(`http://${ip}:8081/json`)).json();

/** One of Steam's pages, to ask things of. */
async function connect(page) {
  const ws = new WebSocket(page.webSocketDebuggerUrl.replace("localhost", ip));
  let next = 0;
  await new Promise((resolve, reject) => {
    ws.onopen = resolve;
    ws.onerror = () => reject(new Error("Couldn't connect to the device."));
  });
  const send = (method, params) =>
    new Promise((resolve, reject) => {
      const id = ++next;
      ws.addEventListener("message", function on(m) {
        const r = JSON.parse(m.data);
        if (r.id !== id) return;
        ws.removeEventListener("message", on);
        r.error ? reject(new Error(r.error.message)) : resolve(r.result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const ask = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true })).result?.value;
  return { send, ask, close: () => ws.close() };
}

/** The last screenshot Steam has of the game that's running. */
async function gamePicture() {
  const shared = pages.find((p) => p.title === "SharedJSContext");
  if (!shared) return null;
  const steam = await connect(shared);
  const got = await steam.ask(`(async () => {
    const appid = SteamUIStore.MainRunningAppID;
    const mine = ((await SteamClient.Screenshots.GetAllLocalScreenshots()) ?? []).filter((s) => s.nAppID === appid);
    const last = mine.sort((a, b) => b.nCreated - a.nCreated)[0];
    if (!last) return null;
    const res = await fetch("https://steamloopback.host/" + last.strUrl);
    if (!res.ok) return null;
    const url = await new Promise(async (done) => {
      const r = new FileReader();
      r.onload = () => done(r.result);
      r.readAsDataURL(await res.blob());
    });
    return { at: last.nCreated, data: url.slice(url.indexOf(",") + 1) };
  })()`);
  steam.close();
  return got;
}

/** Whether Big Picture's at its clear page over a game (Game Mode's). */
async function gameShown() {
  const shared = pages.find((p) => p.title === "SharedJSContext");
  if (!shared) return false;
  const steam = await connect(shared);
  const is = await steam.ask(`!!SteamUIStore.MainRunningAppID && SteamUIStore.WindowStore.GamepadUIMainWindowInstance.m_history.location.pathname === "/apprunning"`);
  steam.close();
  return !!is;
}

// Big Picture's page (its id changes each time Steam starts); or, outside Game Mode, the game's own overlay with the XMB on it.
const XMB_OVER = `!!document.querySelector(".xmb-text")`;
let page;
let over = false;
for (const p of pages.filter((p) => p.title.startsWith("SP Overlay"))) {
  const c = await connect(p);
  if (await c.ask(XMB_OVER)) {
    page = c;
    over = true;
    break;
  }
  c.close();
}
if (!page) {
  const main = pages.find((p) => p.title === "Steam Big Picture Mode");
  if (!main) {
    console.error("Big Picture wasn't found on the device. Is it on, with Decky's Developer mode?");
    process.exit(1);
  }
  page = await connect(main);
  over = !!(await page.ask(XMB_OVER)) && (await gameShown());
}

// The page in CSS pixels, drawn at whatever scale makes it 1920 wide (1080 high on a 16:9 screen).
// (The clip's scale is on top of the screen's own: Big Picture is drawn at 4K, 2.56x its 1500x844 CSS pixels.)
const { cssLayoutViewport: v, layoutViewport: px } = await page.send("Page.getLayoutMetrics");
const scale = 1920 / px.clientWidth;
const height = Math.round((1080 / 1920) * v.clientWidth);
const { data } = await page.send("Page.captureScreenshot", {
  format: "png",
  clip: { x: 0, y: 0, width: v.clientWidth, height, scale },
});
page.close();

mkdirSync("screenshots", { recursive: true });
const out = `screenshots/${name}.png`;
const shot = Buffer.from(data, "base64");
const game = over ? await gamePicture() : null;
if (game) {
  const dir = mkdtempSync(join(tmpdir(), "deckyxmb-shot-"));
  try {
    writeFileSync(join(dir, "game.jpg"), Buffer.from(game.data, "base64"));
    writeFileSync(join(dir, "xmb.png"), shot);
    const fit = "[0]scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2[g];[1]scale=1920:1080[x];[g][x]overlay=format=rgb";
    execFileSync(process.env.FFMPEG || "ffmpeg", ["-v", "error", "-y", "-i", join(dir, "game.jpg"), "-i", join(dir, "xmb.png"), "-filter_complex", fit, "-frames:v", "1", join(dir, "both.png")], { stdio: ["ignore", "ignore", "pipe"] });
    writeFileSync(out, readFileSync(join(dir, "both.png"))); // (not by ffmpeg: it can't write over a picture that's open in a viewer)
    console.log(`(The game behind is Steam's screenshot of it from ${new Date(game.at * 1000).toLocaleString()}.)`);
  } catch (e) {
    writeFileSync(out, shot);
    console.error(e.code === "ENOENT" ? "ffmpeg wasn't found, so the game isn't behind it. Install it (winget install Gyan.FFmpeg), or set FFMPEG to its path." : e.message);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} else {
  writeFileSync(out, shot);
  if (over) console.log("The XMB is over a game Steam has no screenshot of, so it's on its own. Take one in the game first (Steam + R1, or F12), then open the XMB.");
}
console.log(`Saved ${out}`);
