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
