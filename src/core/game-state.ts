// Independent, in-memory state engine. A future adapter must supply ordered,
// authorized observations. No DOM, network, storage, timer or submission here.
export type RoundObservation = Readonly<{
  sequence: number;
  sessionKey: string;
  roundKey: string;
  question: string;
}>;

export type AmbiguousCandidate = Readonly<{
  equivalent: string;
  label: string;
  year?: number;
  source: string;
}>;

export type TranslationResult =
  | Readonly<{ kind: "ready"; equivalent: string; candidates?: readonly AmbiguousCandidate[] }>
  | Readonly<{ kind: "ambiguous"; candidates?: readonly AmbiguousCandidate[] }>
  | Readonly<{ kind: "unavailable" }>;

export type TranslationTicket = Readonly<{
  generation: number;
  draftRevision: number;
  attempt: number;
  draft: string;
  signal: AbortSignal;
}>;

type TranslationState =
  | Readonly<{ kind: "idle" | "pending" }>
  | TranslationResult;

export type GameSnapshot = Readonly<{
  phase: "idle" | "active" | "ended";
  generation: number;
  round: RoundObservation | null;
  draft: string;
  draftRevision: number;
  composing: boolean;
  translation: TranslationState;
}>;

const MAX_DRAFT = 1024;
const MAX_QUESTION = 4096;
const MAX_KEY = 256;

function validText(value: string, limit: number): boolean {
  return typeof value === "string" && value.trim().length > 0 && value.length <= limit;
}

export class GameStateEngine {
  private generation = 0;
  private sequence = -1;
  private revision = 0;
  private attempt = 0;
  private phase: GameSnapshot["phase"] = "idle";
  private round: RoundObservation | null = null;
  private draft = "";
  private composing = false;
  private translation: TranslationState = { kind: "idle" };
  private pending?: { ticket: TranslationTicket; controller: AbortController };

  snapshot(): GameSnapshot {
    return {
      phase: this.phase, generation: this.generation,
      round: this.round ? { ...this.round } : null,
      draft: this.draft, draftRevision: this.revision, composing: this.composing,
      translation: { ...this.translation },
    };
  }

  observeRound(observation: RoundObservation): boolean {
    if (!this.isNewSequence(observation.sequence) ||
        !validText(observation.sessionKey, MAX_KEY) ||
        !validText(observation.roundKey, MAX_KEY) ||
        !validText(observation.question, MAX_QUESTION)) return false;
    this.sequence = observation.sequence;
    const previous = this.round;
    if (previous?.sessionKey === observation.sessionKey &&
        previous.roundKey === observation.roundKey &&
        previous.question === observation.question) {
      // Duplicate updates cannot revive an ended round or clear a draft.
      return true;
    }
    this.clearDraft();
    this.generation += 1;
    this.round = { ...observation };
    this.phase = "active";
    return true;
  }

  setDraft(draft: string, composing = false): boolean {
    if (this.phase !== "active" || typeof draft !== "string" ||
        draft.length > MAX_DRAFT || typeof composing !== "boolean") return false;
    if (draft === this.draft && composing === this.composing) return true;
    this.invalidateTranslation();
    this.draft = draft;
    this.composing = composing;
    this.revision += 1;
    return true;
  }

  startTranslation(): TranslationTicket | null {
    if (this.phase !== "active" || this.composing || !this.draft.trim()) return null;
    this.invalidateTranslation();
    const controller = new AbortController();
    const ticket: TranslationTicket = Object.freeze({
      generation: this.generation, draftRevision: this.revision,
      attempt: ++this.attempt, draft: this.draft, signal: controller.signal,
    });
    this.pending = { ticket, controller };
    this.translation = { kind: "pending" };
    return ticket;
  }

  finishTranslation(ticket: TranslationTicket, result: TranslationResult): boolean {
    if (this.phase !== "active" || this.composing ||
        this.pending?.ticket !== ticket || ticket.signal.aborted ||
        ticket.generation !== this.generation || ticket.draftRevision !== this.revision) return false;
    if (result.kind === "ready" && !validText(result.equivalent, MAX_DRAFT)) {
      this.invalidateTranslation();
      this.translation = { kind: "unavailable" };
      return false;
    }
    this.pending = undefined;
    if (result.kind === "ready") {
      this.translation = { kind: "ready", equivalent: result.equivalent, ...(result.candidates ? { candidates: result.candidates.slice(0,4).map((item) => ({ ...item })) } : {}) };
    } else if (result.kind === "ambiguous") {
      const candidates = result.candidates
        ?.filter((item) => validText(item.equivalent, MAX_DRAFT) && validText(item.label, MAX_DRAFT))
        .slice(0, 4)
        .map((item) => ({ ...item }));
      this.translation = candidates && candidates.length > 0
        ? { kind: "ambiguous", candidates }
        : { kind: "ambiguous" };
    } else {
      this.translation = { kind: "unavailable" };
    }
    return true;
  }

  selectEquivalent(equivalent: string): boolean {
    const result = this.translation;
    if (this.phase !== "active" || this.composing ||
        (result.kind !== "ready" && result.kind !== "ambiguous") ||
        !result.candidates?.some((candidate) => candidate.equivalent === equivalent)) return false;
    this.translation = { kind: "ready", equivalent, candidates: result.candidates };
    return true;
  }

  readyEquivalent(): string | null {
    return this.phase === "active" && !this.composing &&
      this.translation.kind === "ready" ? this.translation.equivalent : null;
  }

  endRound(sequence: number, generation: number): boolean {
    if (!this.isNewSequence(sequence) || this.phase !== "active" ||
        generation !== this.generation) return false;
    this.sequence = sequence;
    this.invalidateTranslation();
    this.composing = false;
    this.phase = "ended";
    return true;
  }

  reset(sequence: number): boolean {
    if (!this.isNewSequence(sequence)) return false;
    this.sequence = sequence;
    this.clearDraft();
    this.generation += 1;
    this.round = null;
    this.phase = "idle";
    return true;
  }

  private isNewSequence(sequence: number): boolean {
    return Number.isSafeInteger(sequence) && sequence >= 0 && sequence > this.sequence;
  }

  private invalidateTranslation(): void {
    this.pending?.controller.abort();
    this.pending = undefined;
    this.translation = { kind: "idle" };
  }

  private clearDraft(): void {
    this.invalidateTranslation();
    this.draft = "";
    this.composing = false;
    this.revision += 1;
  }
}
