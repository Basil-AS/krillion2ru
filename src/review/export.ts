// Safe JSON (v1) and UTF-8 BOM CSV export with spreadsheet formula-injection protection.

import type { CompletedRoundReview } from "./parser";

const FORMULA_PREFIX = /^[=+\-@\t\r]/u;

export function escapeCsvCell(value: string | null | undefined): string {
  const raw = value ?? "";
  const safe = FORMULA_PREFIX.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/u.test(safe)) {
    return `"${safe.replace(/"/gu, '""')}"`;
  }
  return safe;
}

export function serializeReviewJson(review: CompletedRoundReview): string {
  return JSON.stringify(review, null, 2);
}

export function serializeReviewCsv(review: CompletedRoundReview): string {
  const header = [
    "mode",
    "route",
    "prompt_en",
    "prompt_ru",
    "official_score",
    "answer_en",
    "answer_ru",
    "tier",
    "answer_score",
  ].join(",");

  const rows = review.answers.length > 0
    ? review.answers.map((answer) =>
        [
          review.mode,
          review.route,
          review.promptEn,
          review.promptRu,
          review.officialScore,
          answer.canonicalEn,
          answer.ruTitle,
          answer.tier,
          answer.score,
        ]
          .map(escapeCsvCell)
          .join(","),
      )
    : [
        [
          review.mode,
          review.route,
          review.promptEn,
          review.promptRu,
          review.officialScore,
          "",
          "",
          "",
          "",
        ]
          .map(escapeCsvCell)
          .join(","),
      ];

  // UTF-8 BOM for clean Cyrillic display in spreadsheet software.
  return `\uFEFF${[header, ...rows].join("\r\n")}\r\n`;
}
