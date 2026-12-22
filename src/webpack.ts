// Steam's UI modules aren't exported, so they are found inside its webpack
// bundle by *content* (minified names change between client updates).
// Newer Steam clients (late 2026) aren't built with webpack: their code is a few large scripts, whose own variables Decky
// Loader gives (moduleScopes). There things are found by what they are alone, so a test passed here has to tell them apart.
// Adapted from Spindeck (BSD-3-Clause).
import { timeout } from "./async";

let req: any;

function getRequire(): any {
  if (req) return req;
  try {
    (globalThis as any).webpackChunksteamui?.push([[Math.random()], {}, (r: any) => (req = r)]);
  } catch {
    /* bundle layout changed */
  }
  return req;
}

/** Everything the newer clients' scripts hold, each once: their own variables, and what they export. */
function* values(): Generator<any> {
  const decky = (globalThis as any).DFL;
  const seen = new Set<any>();
  for (const map of [decky?.moduleScopes, decky?.modules]) {
    if (typeof map?.values !== "function") continue;
    for (const scope of map.values()) {
      if (!scope || typeof scope !== "object" || scope === globalThis) continue;
      for (const name of Object.keys(scope)) {
        let v: any;
        try {
          v = scope[name];
        } catch {
          continue; // not made yet
        }
        if (!v || (typeof v !== "object" && typeof v !== "function") || seen.has(v)) continue;
        seen.add(v);
        yield v;
      }
    }
  }
}

/** The first of those that passes `test` (nothing in an older client, which is searched by its modules' code). */
export function findValue(test: (v: any) => boolean): any {
  if (getRequire()) return null;
  for (const v of values()) {
    try {
      if (test(v)) return v;
    } catch {
      /* getter threw */
    }
  }
  return null;
}

/** A function's code ("" for anything else). */
export function codeOf(f: any): string {
  try {
    return typeof f === "function" ? Function.prototype.toString.call(f) : "";
  } catch {
    return "";
  }
}

/** Exports of every module whose source contains all of `needles`, lazily. */
function* modulesWith(needles: string[]): Generator<Record<string, any>> {
  const r = getRequire();
  if (!r?.m) return;
  for (const id of Object.keys(r.m)) {
    let exports: any;
    try {
      const src = String(r.m[id]);
      if (!needles.every((n) => src.includes(n))) continue;
      exports = r(id);
    } catch {
      continue; // unreadable / failed to load
    }
    if (exports) yield exports;
  }
}

/** Exports of the first module whose source contains every one of `needles`. */
export function findModuleExports(...needles: string[]): Record<string, any> | null {
  for (const exports of modulesWith(needles)) return exports;
  return null;
}

/**
 * First export (of any module whose source contains `needle`) that passes `test`. In a newer client, whose code can't be
 * narrowed down by `needle`, the first thing that passes `alone`: a stricter test, where `test` could be passed by others.
 */
export function findExport(needle: string, test: (v: any) => boolean, alone = test): any {
  if (!getRequire()) return findValue(alone);
  for (const exports of modulesWith([needle])) {
    for (const v of Object.values(exports)) {
      try {
        if (v && test(v)) return v;
      } catch {
        /* getter threw */
      }
    }
  }
  return null;
}

const AGAIN_MS = 5000;

/**
 * Something of Steam's, found in its code the first time it's wanted (a search of all of it). A miss is remembered too in
 * an older client; in a newer one it may just not be made yet, and a search is quick: looked for again, now and then.
 */
export function lookup<T>(find: () => T | null | undefined): () => T | null {
  let lookedAt = 0;
  let found: T | null = null;
  return () => {
    if (found || (lookedAt && (getRequire() || Date.now() - lookedAt < AGAIN_MS))) return found;
    lookedAt = Date.now();
    found = find() ?? null;
    return found;
  };
}

/** One of Steam's services (found by one of its method's names, "Player.GetOwnedGames#1"), looked for once. */
export const steamService = (needle: string, has: (v: any) => boolean) => lookup<any>(() => findExport(needle, has));

/**
 * Calls a Steam service's method over Steam's signed-in connection, as Steam's own pages do: the reply's body (snake_case
 * fields), or null if it isn't OK (a private profile, say). Throws if Steam isn't connected or doesn't answer in time.
 */
export async function callService(service: any, method: string, body: Record<string, unknown>, ms = 15000): Promise<any> {
  const transport = (globalThis as any).App?.m_cm?.m_ServiceTransport;
  if (!transport || typeof service?.[method] !== "function") throw new Error(`${method} not available`);
  const r: any = await timeout(Promise.resolve(service[method](transport, body)), ms, method);
  return r?.GetEResult?.() === 1 ? r.Body().toObject() : null;
}
