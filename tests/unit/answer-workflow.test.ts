import { describe, expect, it } from "vitest";
import { DEFAULT_HOTKEYS, matchesHotkey, readHotkeys, transliterate } from "../../src/core/answer-workflow";
import { readSettings } from "../../src/core/settings";
import { GameStateEngine } from "../../src/core/game-state";
import { compareCandidates, rankAutoCandidates } from "../../src/translation/candidates";

describe("answer workflow", () => {
  it("transliterates all Russian letters, case, punctuation, mixed Latin and NFC", () => {
    expect(transliterate("абвгдеёжзийклмнопрстуфхцчшщъыьэюя")).toBe("abvgdeyozhziyklmnoprstufkhtschshshchyeyuya");
    expect(transliterate("ЩУКА, Ёж № 12 / ABC")).toBe("SHCHUKA, Yozh № 12 / ABC");
    expect(transliterate("е\u0308лка")).toBe("yolka");
    expect(transliterate("")).toBe("");
  });
  it("deduplicates comparison providers, validates modes and avoids duplicate hotkeys", () => {
    const settings = readSettings({schemaVersion:1, enabled:true, answerMode:"transliterate", providerStrategy:"compare", compareProviders:["google","google","invalid","deepl","yandex"], hotkeys:{mode:"Alt+Enter"}});
    expect(settings.compareProviders).toEqual(["google","deepl"]);
    expect(settings.answerMode).toBe("transliterate");
    expect(settings.hotkeys).toEqual(DEFAULT_HOTKEYS);
    expect(readHotkeys({mode:"Alt+Shift+R"}).mode).toBe("Alt+Shift+R");
    expect(matchesHotkey({key:"t",altKey:true,shiftKey:true,ctrlKey:false,metaKey:false}, DEFAULT_HOTKEYS.mode)).toBe(true);
    expect(matchesHotkey({key:"е",code:"KeyT",altKey:true,shiftKey:true,ctrlKey:false,metaKey:false}, DEFAULT_HOTKEYS.mode)).toBe(true);
    expect(matchesHotkey({key:"t",altKey:true,shiftKey:true,ctrlKey:true,metaKey:false}, DEFAULT_HOTKEYS.mode)).toBe(false);
  });
  it("requires manual choice for disagreements and does not rank by elapsed time alone", () => {
    const input = [{text:" Cat ",provider:"A",elapsedMs:78},{text:"cat",provider:"B",elapsedMs:50}];
    expect(compareCandidates(input,"auto")).toMatchObject({kind:"ready",equivalent:"Cat",candidates:[{source:"A,B"}]});
    expect(compareCandidates(input,"manual")).toMatchObject({kind:"ambiguous"});
    const disagreement = compareCandidates([...input,{text:"kitten",provider:"C",elapsedMs:5}],"auto");
    expect(disagreement.kind).toBe("ambiguous");
    const state = new GameStateEngine();
    state.observeRound({sequence:1,sessionKey:"test",roundKey:"1",question:"Synthetic category"});
    state.setDraft("кот");
    const ticket = state.startTranslation();
    if (!ticket) throw Error("No translation ticket");
    expect(state.finishTranslation(ticket,disagreement)).toBe(true);
    expect(state.selectEquivalent("dog")).toBe(false);
    expect(state.selectEquivalent("kitten")).toBe(true);
    expect(state.readyEquivalent()).toBe("kitten");
    state.setDraft("собака");
    expect(state.readyEquivalent()).toBeNull();
    expect(state.finishTranslation(ticket,disagreement)).toBe(false);
  });
  it("auto-selects best provider in Auto mode while showing all variants and non-default transliteration chip", () => {
    const ranked = rankAutoCandidates(
      [
        { text: "historic comedy", provider: "MyMemory", elapsedMs: 40 },
        { text: "historical comedy", provider: "DeepL", elapsedMs: 90 },
        { text: "historical comedy", provider: "Google", elapsedMs: 60 },
      ],
      ["DeepL", "Google", "MyMemory"],
      "istoricheskaya komediya",
    );
    expect(ranked.bestProvider).toBe("DeepL");
    expect(ranked.result.kind).toBe("ready");
    if (ranked.result.kind !== "ready") throw new Error("expected ready");
    expect(ranked.result.equivalent).toBe("historical comedy");
    expect(ranked.result.candidates?.map((c) => c.equivalent)).toEqual([
      "historical comedy",
      "historic comedy",
      "istoricheskaya komediya",
    ]);
    expect(ranked.result.candidates?.[2]?.source).toBe("transliterate");
  });
});
