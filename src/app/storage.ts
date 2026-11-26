// Small, versioned localStorage record. Never holds the room token.
export type Lang = "en" | "bn";
type Saved = { lang?: Lang; me?: Record<string, number> };

const KEY = "rs.v1";

function read(): Saved {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return v && typeof v === "object" ? (v as Saved) : {};
  } catch {
    return {};
  }
}

function write(s: Saved) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* private mode or full storage: the app still works, it just forgets */
  }
}

export const savedLang = (): Lang | undefined => {
  const l = read().lang;
  return l === "en" || l === "bn" ? l : undefined;
};
export const saveLang = (lang: Lang) => write({ ...read(), lang });

/** Which member this phone is, per room. The room is identified by name + creation time. */
export const savedMe = (room: string): number | undefined => read().me?.[room];
export function saveMe(room: string, id: number | undefined) {
  const s = read();
  const me = { ...s.me };
  if (id === undefined) delete me[room];
  else me[room] = id;
  write({ ...s, me });
}
