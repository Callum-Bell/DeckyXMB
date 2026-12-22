import { createContext } from "react";

/** From the Store: the way to a game in the XMB's own columns, the Store closed; null if it isn't in one. */
export const ShowGame = createContext<(appid: number) => (() => void) | null>(() => null);
