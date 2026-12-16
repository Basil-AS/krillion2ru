// Candidate read-only contracts derived from public third-party documentation.
// Not a live API client. Never fabricate score/answer when a field is missing.
type ParseResult<T> = Readonly<{ ok: true; value: T }> |
  Readonly<{ ok: false; code: "shape" | "date" | "prompts" | "verdict" }>;

type Prompt = Readonly<{ id: string; text: string }>;
export type Daily = Readonly<{
  date: string;
  dayNumber: number;
  resetsAt: string;
  prompts: readonly Prompt[];
}>;

const TIERS = ["plankton", "tooclever", "schooler", "rare", "deepcut", "krillion"] as const;
type Tier = typeof TIERS[number];
export type Verdict =
  | Readonly<{ kind: "accepted"; answer: string | null; tier: Tier; score: number | null }>
  | Readonly<{ kind: "correction"; correction: string }>
  | Readonly<{ kind: "rejected" }>;

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown, limit: number): value is string {
  return typeof value === "string" && value.length <= limit && value.trim().length > 0;
}
function date(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}
function tier(value: unknown): value is Tier {
  return typeof value === "string" && TIERS.some((item) => item === value);
}

export function parseDaily(value: unknown): ParseResult<Daily> {
  if (!record(value)) return { ok: false, code: "shape" };
  if (!date(value.date) || typeof value.dayNumber !== "number" ||
      !Number.isSafeInteger(value.dayNumber) || value.dayNumber < 1 ||
      typeof value.resetsAt !== "string" || value.resetsAt.length > 64 ||
      !/(?:Z|[+-]\d{2}:\d{2})$/i.test(value.resetsAt) ||
      !Number.isFinite(Date.parse(value.resetsAt))) return { ok: false, code: "date" };
  if (!Array.isArray(value.prompts) || value.prompts.length !== 7) {
    return { ok: false, code: "prompts" };
  }
  const ids = new Set<string>();
  const prompts: Prompt[] = [];
  for (const prompt of value.prompts) {
    if (!record(prompt) || !text(prompt.id, 128) || !text(prompt.text, 4096) ||
        ids.has(prompt.id)) return { ok: false, code: "prompts" };
    ids.add(prompt.id);
    prompts.push({ id: prompt.id, text: prompt.text });
  }
  return { ok: true, value: {
    date: value.date, dayNumber: value.dayNumber, resetsAt: value.resetsAt, prompts,
  } };
}

export function parseVerdict(value: unknown): ParseResult<Verdict> {
  if (!record(value) || typeof value.accepted !== "boolean") {
    return { ok: false, code: "shape" };
  }
  if (value.correction !== undefined && value.correction !== null) {
    if (value.accepted || !text(value.correction, 1024)) return { ok: false, code: "verdict" };
    return { ok: true, value: { kind: "correction", correction: value.correction } };
  }
  if (!value.accepted) return { ok: true, value: { kind: "rejected" } };
  if (!tier(value.tier) ||
      (value.answer != null && !text(value.answer, 1024)) ||
      (value.score != null && (typeof value.score !== "number" ||
        !Number.isSafeInteger(value.score) || value.score < 0))) {
    return { ok: false, code: "verdict" };
  }
  return { ok: true, value: {
    kind: "accepted", tier: value.tier,
    answer: value.answer == null ? null : value.answer,
    score: value.score == null ? null : value.score,
  } };
}
