import type { AmbiguousCandidate, TranslationResult } from "../core/game-state";
import type { SelectionPolicy } from "../core/answer-workflow";
export type MeasuredTranslation = Readonly<{ text: string; provider: string; elapsedMs: number }>;
export function compareCandidates(results: readonly MeasuredTranslation[], policy: SelectionPolicy): TranslationResult {
  const groups = new Map<string, { equivalent: string; providers: string[]; elapsed: number }>();
  for (const result of results) {
    const equivalent = result.text.trim();
    if (!equivalent || equivalent.length > 1024) continue;
    const key = equivalent.normalize("NFC").toLowerCase().replace(/\s+/gu, " ");
    const group = groups.get(key);
    if (group) {
      if (!group.providers.includes(result.provider)) group.providers.push(result.provider);
      group.elapsed = Math.min(group.elapsed, result.elapsedMs);
    } else groups.set(key, { equivalent, providers: [result.provider], elapsed: result.elapsedMs });
  }
  const candidates: AmbiguousCandidate[] = [...groups.values()].sort((a,b) => b.providers.length - a.providers.length || a.elapsed - b.elapsed).map((group) => ({
    equivalent: group.equivalent, label: `${group.equivalent} · ${group.providers.join(" + ")} · ${Math.round(group.elapsed)} мс`, source: group.providers.join(","),
  }));
  if (!candidates.length) return { kind: "unavailable" };
  // No automatic choice between conflicting translations, even if one is faster.
  if (policy === "auto" && candidates.length === 1 && candidates[0]) return { kind: "ready", equivalent: candidates[0].equivalent, candidates };
  return { kind: "ambiguous", candidates };
}

export function appendTransliterationCandidate(
  candidates: readonly AmbiguousCandidate[],
  translit: string | null | undefined,
): readonly AmbiguousCandidate[] {
  const clean = translit?.trim() ?? "";
  if (!clean || clean.length > 1024) return candidates;
  const key = clean.normalize("NFC").toLowerCase().replace(/\s+/gu, " ");
  if (candidates.some((c) => c.equivalent.normalize("NFC").toLowerCase().replace(/\s+/gu, " ") === key)) {
    return candidates;
  }
  return [
    ...candidates,
    { equivalent: clean, label: `Транслит: ${clean}`, source: "transliterate" },
  ];
}

export function rankAutoCandidates(
  results: readonly MeasuredTranslation[],
  preferredOrder: readonly string[],
  translit?: string | null,
): Readonly<{ result: TranslationResult; bestProvider: string }> {
  const rankOf = (provider: string): number => {
    const idx = preferredOrder.indexOf(provider);
    return idx >= 0 ? idx : preferredOrder.length + 10;
  };
  const groups = new Map<string, { equivalent: string; providers: string[]; bestRank: number; bestProvider: string; elapsed: number }>();
  for (const item of results) {
    const equivalent = item.text.trim();
    if (!equivalent || equivalent.length > 1024) continue;
    const key = equivalent.normalize("NFC").toLowerCase().replace(/\s+/gu, " ");
    const rank = rankOf(item.provider);
    const group = groups.get(key);
    if (group) {
      if (!group.providers.includes(item.provider)) group.providers.push(item.provider);
      if (rank < group.bestRank) {
        group.bestRank = rank;
        group.bestProvider = item.provider;
      }
      group.elapsed = Math.min(group.elapsed, item.elapsedMs);
    } else {
      groups.set(key, {
        equivalent,
        providers: [item.provider],
        bestRank: rank,
        bestProvider: item.provider,
        elapsed: item.elapsedMs,
      });
    }
  }
  const sorted = [...groups.values()].sort(
    (a, b) => a.bestRank - b.bestRank || b.providers.length - a.providers.length || a.elapsed - b.elapsed,
  );
  const baseCandidates: AmbiguousCandidate[] = sorted.map((group) => ({
    equivalent: group.equivalent,
    label: `${group.providers.join(" + ")}: ${group.equivalent}`,
    source: group.providers.join(","),
  }));
  const candidates = appendTransliterationCandidate(baseCandidates, translit);
  const winner = sorted[0];
  if (!winner) {
    return { result: { kind: "unavailable" }, bestProvider: "" };
  }
  return {
    result: { kind: "ready", equivalent: winner.equivalent, candidates },
    bestProvider: winner.bestProvider,
  };
}
