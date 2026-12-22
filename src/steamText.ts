/** Steam's own wording for something (its token, "#…"), in the language it's in; else the English given. */
export function steamText(token: string, english: string): string {
  try {
    const s = (globalThis as any).LocalizationManager?.LocalizeString?.(token);
    if (typeof s === "string" && s && !s.startsWith("#")) return s.trim();
  } catch {
    /* not there */
  }
  return english;
}
