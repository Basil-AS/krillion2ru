// Read-only parser for completed round review containers (.ds-done, .ds-reveal).
// Never extracts data while an active editable input.ds-input is present in the container.

import { lookupLocalRussianTitle } from "../entities/local";
import { translateQuestion } from "../i18n/questions";
import { classifyKrillionRoute, type KrillionMode } from "../adapters/krillion/registry";

export type CompletedAnswerEntry = Readonly<{
  canonicalEn: string;
  ruTitle: string | null;
  tier: string | null;
  score: string | null;
}>;

export type CompletedRoundReview = Readonly<{
  schemaVersion: 1;
  mode: KrillionMode;
  route: string;
  exportedAt: string;
  promptEn: string;
  promptRu: string | null;
  officialScore: string | null;
  answers: readonly CompletedAnswerEntry[];
}>;

export function hasEditableActiveInput(container: Element): boolean {
  const inputs = container.querySelectorAll<HTMLInputElement>("input.ds-input");
  for (const input of inputs) {
    if (!input.disabled && !input.readOnly && !input.closest("[hidden], .gone")) {
      return true;
    }
  }
  return false;
}

export function extractCompletedReview(
  container: Element,
  location: Pick<Location, "pathname" | "search">,
  nowIso = new Date().toISOString(),
): CompletedRoundReview | null {
  if (hasEditableActiveInput(container)) return null;

  const promptEl = container.querySelector(".prompt, .ds-prompt");
  const promptEn = (promptEl?.getAttribute("data-kr2-orig-prompt") ?? promptEl?.textContent ?? "").trim();
  const promptRu = promptEn ? (translateQuestion(promptEn)?.text ?? null) : null;

  const scoreEl = container.querySelector(".ds-score, .ds-total-score, [data-score]");
  const officialScore = scoreEl?.textContent?.trim() || null;

  const rowEls = container.querySelectorAll(".ds-reveal-item, .ds-answer-row, li[data-answer], .ds-row");
  const answers: CompletedAnswerEntry[] = [];
  const seen = new Set<string>();

  for (const row of rowEls) {
    const answerEl = row.querySelector(".ds-answer-text, .ds-canonical, [data-answer-text]") ?? row;
    const rawText = (answerEl.getAttribute("data-kr2-orig") ?? answerEl.textContent ?? "").trim();
    if (!rawText || rawText.length > 200) continue;
    const key = rawText.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const tierEl = row.querySelector(".ds-tier, .ds-rarity");
    const rowScoreEl = row.querySelector(".ds-points, .ds-row-score");
    answers.push({
      canonicalEn: rawText,
      ruTitle: lookupLocalRussianTitle(rawText),
      tier: tierEl?.textContent?.trim() || null,
      score: rowScoreEl?.textContent?.trim() || null,
    });
  }

  if (!promptEn && answers.length === 0) return null;

  return {
    schemaVersion: 1,
    mode: classifyKrillionRoute(location.pathname),
    route: `${location.pathname}${location.search}`,
    exportedAt: nowIso,
    promptEn,
    promptRu,
    officialScore,
    answers,
  };
}
