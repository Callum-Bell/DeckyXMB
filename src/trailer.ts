// Plays one of Steam's trailers in a video element. They're only given as streams (MPEG-DASH: a list of what there is, and
// its picture and sound apart, in pieces of a few seconds), which the browser doesn't play by itself: the pieces are fetched
// and handed to it here, a little ahead of where it's got to. (The same for every trailer looked at, 2026-12: pieces all of
// one length, numbered.)
const AHEAD_S = 12; // kept ready
const LOOK_MS = 400; // how often it's seen whether more's wanted
const SLOW = 0.7; // a piece that took this much of its own length to come: a smaller picture from then on

interface Level {
  type: string; // as the browser's told it
  height: number;
  rate: number;
  first: string; // what's needed before any piece,
  piece: (n: number) => string; // and each piece
  from: number;
  seconds: number;
}

/** "PT1M25.5S", in seconds. */
function secondsOf(length: string | null): number {
  const m = /^PT(?:([\d.]+)H)?(?:([\d.]+)M)?(?:([\d.]+)S)?$/.exec(length ?? "");
  return m ? Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0) : 0;
}

/** What a trailer's list says there is of it: how long it is, and its pictures and sounds, the best first. */
function readList(xml: string, url: string): { seconds: number; picture: Level[]; sound: Level[] } {
  const doc = new DOMParser().parseFromString(xml, "text/xml");
  const levels = (kind: string): Level[] => {
    const set = [...doc.getElementsByTagName("AdaptationSet")].find((s) => s.getAttribute("contentType") === kind);
    return [...(set?.getElementsByTagName("Representation") ?? [])]
      .flatMap((r): Level[] => {
        const t = r.getElementsByTagName("SegmentTemplate")[0] ?? set!.getElementsByTagName("SegmentTemplate")[0];
        const seconds = Number(t?.getAttribute("duration")) / Number(t?.getAttribute("timescale") ?? 1);
        const type = `${r.getAttribute("mimeType")}; codecs="${r.getAttribute("codecs")}"`;
        if (!(seconds > 0) || !MediaSource.isTypeSupported(type)) return [];
        const at = (name: string, n = 0) =>
          new URL(
            t.getAttribute(name)!.replace(/\$RepresentationID\$/g, r.getAttribute("id")!).replace(/\$Number(?:%0(\d+)d)?\$/g, (_, w) => String(n).padStart(Number(w ?? 1), "0")),
            url,
          ).href;
        const height = Number(r.getAttribute("height")) || 0;
        return [{ type, height, rate: Number(r.getAttribute("bandwidth")) || 0, first: at("initialization"), piece: (n) => at("media", n), from: Number(t.getAttribute("startNumber") ?? 1), seconds }];
      })
      .sort((a, b) => b.rate - a.rate);
  };
  return { seconds: secondsOf(doc.documentElement.getAttribute("mediaPresentationDuration")), picture: levels("video"), sound: levels("audio") };
}

/** Starts a trailer (its picture no taller than `height`, if there's one that isn't), which can be gone about in by its `currentTime`; `failed` if it can't go on. Returns what stops it. */
export function playTrailer(video: HTMLVideoElement, url: string, height: number, failed: () => void): () => void {
  const stopping = new AbortController();
  const { signal } = stopping;
  const get = async (from: string, by = signal) => {
    const r = await fetch(from, { signal: by });
    if (!r.ok) throw new Error(`${r.status} for ${from}`);
    return r;
  };

  const source = new MediaSource();
  const src = URL.createObjectURL(source);
  const opened = new Promise((done) => source.addEventListener("sourceopen", done, { once: true }));
  video.src = src;

  let unfinished = 0; // of its picture and sound, those not had to the end yet
  const fill = async (buffer: SourceBuffer, levels: Level[], seconds: number) => {
    const settled = (start: () => void) =>
      new Promise<void>((done, bad) => {
        buffer.onupdateend = () => done();
        buffer.onerror = () => bad(new Error("not taken by the browser"));
        start();
      });
    const add = async (data: ArrayBuffer) => {
      try {
        await settled(() => buffer.appendBuffer(data));
      } catch (e: any) {
        if (e?.name !== "QuotaExceededError" || video.currentTime < 6) throw e;
        await settled(() => buffer.remove(0, video.currentTime - 5)); // (no room: what's been seen makes way)
        await settled(() => buffer.appendBuffer(data));
      }
    };
    const length = levels[0].seconds;
    const pieces = Math.ceil(seconds / length - 0.01);
    /** Till what there is from where it's at (null: nothing). */
    const readyTo = () => {
      const t = video.currentTime;
      for (let i = 0; i < buffer.buffered.length; i++) if (buffer.buffered.start(i) - 0.3 <= t && t <= buffer.buffered.end(i) + 0.05) return buffer.buffered.end(i);
      return null;
    };

    // (moved to where there's nothing yet: what was being fetched is dropped for what's there)
    let fetching: AbortController | null = null;
    let wake = () => {};
    const moved = () => {
      if (readyTo() === null) fetching?.abort();
      wake();
    };
    video.addEventListener("seeking", moved);
    signal.addEventListener("abort", () => (video.removeEventListener("seeking", moved), fetching?.abort(), wake()));
    const rest = () =>
      new Promise<void>((done) => {
        const t = setTimeout(done, LOOK_MS);
        wake = () => (clearTimeout(t), done());
      });

    let level = 0;
    let begun = -1;
    let last = -1; // the piece added last
    let whole = false;
    while (!signal.aborted) {
      const to = readyTo();
      let n = to === null ? Math.min(pieces - 1, Math.floor(video.currentTime / length)) : Math.round(to / length);
      if (to !== null && n === last) n++; // (it ended a little short)
      if (to !== null && n >= pieces) {
        if (!whole) {
          whole = true;
          if (!--unfinished && source.readyState === "open") source.endOfStream();
        }
        await rest();
        continue;
      }
      if (to !== null && to - video.currentTime > AHEAD_S) {
        await rest();
        continue;
      }
      if (whole) {
        whole = false; // (gone back to where it's been dropped since)
        unfinished++;
      }
      const l = levels[level];
      fetching = new AbortController();
      const by = fetching.signal;
      try {
        const first = begun === level ? null : await (await get(l.first, by)).arrayBuffer();
        const asked = Date.now();
        const data = await (await get(l.piece(l.from + n), by)).arrayBuffer();
        if (Date.now() - asked > l.seconds * 1000 * SLOW && level < levels.length - 1) level++;
        if (signal.aborted) return;
        if (first) {
          if (begun >= 0 && levels[begun].type !== l.type) buffer.changeType(l.type);
          await add(first);
          begun = levels.indexOf(l);
        }
        await add(data);
        last = n;
      } catch (e) {
        if (!by.aborted || signal.aborted) throw e;
      }
    }
  };

  (async () => {
    const list = readList(await (await get(url)).text(), url);
    await opened;
    if (signal.aborted) return;
    const fitting = list.picture.filter((l) => l.height <= height);
    const picture = fitting.length ? fitting : list.picture.slice(-1);
    if (!picture.length || !list.seconds) throw new Error("nothing in it to play");
    source.duration = list.seconds;
    // (both made before either's given anything, as the browser wants)
    const tracks = [picture, list.sound.slice(0, 1)].filter((l) => l.length).map((l) => ({ levels: l, buffer: source.addSourceBuffer(l[0].type) }));
    unfinished = tracks.length;
    await Promise.all(tracks.map((t) => fill(t.buffer, t.levels, list.seconds)));
  })().catch((e) => {
    if (signal.aborted) return;
    console.warn("[DeckyXMB] trailer not played", e);
    stopping.abort();
    failed();
  });

  return () => {
    stopping.abort();
    video.pause();
    video.removeAttribute("src");
    video.load(); // (lets go of what it had)
    URL.revokeObjectURL(src);
  };
}
