import { describe, expect, it } from "vitest";
import { escapeCsvCell, serializeReviewCsv, serializeReviewJson } from "../../src/review/export";
import type { CompletedRoundReview } from "../../src/review/parser";

describe("completed-round review export (JSON v1 & UTF-8 BOM CSV)", () => {
  it("escapes spreadsheet formula injection prefixes and quotes in CSV cells", () => {
    expect(escapeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(escapeCsvCell("+SUM(A1:A2)")).toBe("'+SUM(A1:A2)");
    expect(escapeCsvCell("-100")).toBe("'-100");
    expect(escapeCsvCell("@HYPERLINK")).toBe("'@HYPERLINK");
    expect(escapeCsvCell('Movie, "The"')).toBe('"Movie, ""The"""');
    expect(escapeCsvCell("Normal")).toBe("Normal");
  });

  it("serializes JSON schema v1 and UTF-8 BOM CSV preserving official score and canonical English", () => {
    const review: CompletedRoundReview = {
      schemaVersion: 1,
      mode: "daily",
      route: "/",
      exportedAt: "2026-12-22T00:00:00.000Z",
      promptEn: "Name a Pixar movie",
      promptRu: "Назовите мультфильм Pixar",
      officialScore: "840",
      answers: [
        { canonicalEn: "Brave", ruTitle: "Храбрая сердцем", tier: "Rare", score: "+120" },
        { canonicalEn: "=Evil", ruTitle: null, tier: "Common", score: "+10" },
      ],
    };

    const json = JSON.parse(serializeReviewJson(review)) as CompletedRoundReview;
    expect(json.schemaVersion).toBe(1);
    expect(json.officialScore).toBe("840");
    expect(json.answers[0]?.canonicalEn).toBe("Brave");

    const csv = serializeReviewCsv(review);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain("Brave,Храбрая сердцем,Rare,'+120");
    expect(csv).toContain("'=Evil,,Common,'+10");
  });
});
