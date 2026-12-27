// Route registry and deployment fingerprint for https://krillion.io/ modes.

export const KRILLION_ORIGIN = "https://krillion.io";
export const KRILLION_BUILD_FINGERPRINT = "dpl_5J1qGAmxRLxP9rmbwiu1VFPAyg53";

export type KrillionMode = "daily" | "unlimited" | "archive" | "packs" | "party" | "other";

export function classifyKrillionRoute(pathname: string): KrillionMode {
  const normalized = pathname.replace(/\/+$/u, "") || "/";
  if (normalized === "/") return "daily";
  if (normalized === "/unlimited" || normalized.startsWith("/unlimited/")) return "unlimited";
  if (normalized === "/archive" || normalized.startsWith("/archive/")) return "archive";
  if (["/lexicon", "/movies", "/sports", "/geography"].includes(normalized)) return "packs";
  if (normalized === "/packs" || normalized.startsWith("/packs/")) return "packs";
  if (normalized === "/party" || normalized.startsWith("/party/")) return "party";
  return "other";
}

export function isSinglePlayerGameRoute(pathname: string): boolean {
  const mode = classifyKrillionRoute(pathname);
  return mode === "daily" || mode === "unlimited" || mode === "archive" || mode === "packs";
}

export function isPlayableGameRoute(pathname: string): boolean {
  const mode = classifyKrillionRoute(pathname);
  return mode !== "other";
}

export function routeSessionKey(location: Pick<Location, "pathname" | "search">): string {
  return `${location.pathname}${location.search}`;
}
