import { afterEach, describe, expect, it, vi } from "vitest";
import { NativeTextTranslator } from "../../src/translation/native";
import { QuestionPreviewController } from "../../src/translation/question-preview";

function fake() {
  const translate = vi.fn(async (_text: string, _options: { signal: AbortSignal }) => "Назовите пример");
  const destroy = vi.fn();
  const create = vi.fn(async () => ({ translate, destroy }));
  const model = new NativeTextTranslator({ create }, "en-ru");
  return { translate, destroy, create, model };
}

afterEach(() => vi.useRealTimers());

describe("native question preview", () => {
  it("uses a separate direction only after explicit activation", async () => {
    const f = fake();
    const controller = new QuestionPreviewController(() => {}, f.model);
    controller.setSource("Name an example");
    expect(controller.snapshot().outcome).toBe("idle");
    expect(f.create).not.toHaveBeenCalled();
    controller.activate();
    await vi.waitFor(() => expect(controller.snapshot().text).toBe("Назовите пример"));
    expect(f.create).toHaveBeenCalledWith(expect.objectContaining({ sourceLanguage: "en", targetLanguage: "ru" }));
    expect(f.translate).toHaveBeenCalledWith("Name an example", expect.any(Object));
    controller.setSource("Name another example");
    await vi.waitFor(() => expect(controller.snapshot().outcome).toBe("ready"));
    expect(f.create).toHaveBeenCalledTimes(1);
    expect(f.translate).toHaveBeenCalledTimes(2);
    controller.setSource("Name another example");
    expect(f.translate).toHaveBeenCalledTimes(2);
    controller.reset();
    expect(f.destroy).toHaveBeenCalledTimes(1);
  });

  it("rejects missing or changed numeric restrictions and non-Russian output", async () => {
    const f = fake();
    await f.model.prepare();
    const source = "Name a film with 2,000 votes before 1980";
    const signal = new AbortController().signal;
    for (const bad of ["Назовите фильм", "Назовите фильм с 200 голосами до 1980", "Name a film with 2,000 votes before 1980"]) {
      f.translate.mockResolvedValueOnce(bad);
      expect(await f.model.translate(source, "", signal)).toBeNull();
    }
    f.translate.mockResolvedValueOnce("Назовите фильм с 2,000 голосами до 1980");
    expect(await f.model.translate(source, "", signal)).toBe("Назовите фильм с 2,000 голосами до 1980");
    f.model.reset();
  });

  it("aborts an old question and never renders its late result after navigation", async () => {
    const f = fake();
    let complete: ((value: string) => void) | undefined;
    f.translate.mockImplementationOnce(() => new Promise((resolve) => { complete = resolve; }));
    const controller = new QuestionPreviewController(() => {}, f.model);
    controller.setSource("Name an example");
    controller.activate();
    await vi.waitFor(() => expect(f.translate).toHaveBeenCalledTimes(1));
    controller.setSource(null);
    expect(f.translate.mock.calls[0]?.[1].signal.aborted).toBe(true);
    complete?.("Старый вопрос");
    await Promise.resolve();
    expect(controller.snapshot()).toMatchObject({ source: null, outcome: "idle", text: null });
    controller.reset();
  });

  it("does not translate already-localized or overlong questions", () => {
    const f = fake();
    const controller = new QuestionPreviewController(() => {}, f.model);
    for (const source of ["Назовите фильм", "x".repeat(4097), "", null]) {
      controller.setSource(source);
      controller.activate();
      expect(controller.snapshot().source).toBeNull();
    }
    expect(f.create).not.toHaveBeenCalled();
    controller.reset();
  });
});
