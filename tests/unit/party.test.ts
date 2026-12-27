import { describe, expect, it } from "vitest";
import { classifyKrillionRoute, isSinglePlayerGameRoute } from "../../src/adapters/krillion/registry";
import { translatePartyAttribute, translatePartyText } from "../../src/adapters/krillion/party";
import { isKrillionGameSender } from "../../src/translation/remote-broker";

describe("route registry and Puffer Party translation", () => {
  it("classifies all Krillion routes accurately", () => {
    expect(classifyKrillionRoute("/")).toBe("daily");
    expect(classifyKrillionRoute("/unlimited/classic")).toBe("unlimited");
    expect(classifyKrillionRoute("/archive")).toBe("archive");
    expect(classifyKrillionRoute("/archive/2026-12-01")).toBe("archive");
    expect(classifyKrillionRoute("/packs")).toBe("packs");
    expect(classifyKrillionRoute("/packs/movies")).toBe("packs");
    expect(classifyKrillionRoute("/party")).toBe("party");
    expect(classifyKrillionRoute("/party/ABC123")).toBe("party");
    expect(classifyKrillionRoute("/faq")).toBe("other");

    expect(isSinglePlayerGameRoute("/")).toBe(true);
    expect(isSinglePlayerGameRoute("/unlimited/classic")).toBe(true);
    expect(isSinglePlayerGameRoute("/archive")).toBe(true);
    expect(isSinglePlayerGameRoute("/packs/movies")).toBe(true);
    expect(isSinglePlayerGameRoute("/party")).toBe(false);
    expect(isSinglePlayerGameRoute("/faq")).toBe(false);
  });

  it("allows single-player game routes in remote sender guard and blocks party/other", () => {
    expect(isKrillionGameSender({ id: "ext", frameId: 0, url: "https://krillion.io/unlimited/classic" }, "ext")).toBe(true);
    expect(isKrillionGameSender({ id: "ext", frameId: 0, url: "https://krillion.io/archive" }, "ext")).toBe(true);
    expect(isKrillionGameSender({ id: "ext", frameId: 0, url: "https://krillion.io/packs/cinema" }, "ext")).toBe(true);
    expect(isKrillionGameSender({ id: "ext", frameId: 0, url: "https://krillion.io/party/room1" }, "ext")).toBe(false);
    expect(isKrillionGameSender({ id: "ext", frameId: 0, url: "https://krillion.io/faq" }, "ext")).toBe(false);
  });

  it("localizes static room and chat controls, without interpreting messages or values", () => {
    for (const [source, expected] of [
      ["ROOM SETTINGS", "Настройки комнаты"], ["LIVES", "Жизни"], ["MIN. TURN", "Мин. время хода"],
      ["SEATS", "Места"], ["HEART CAP", "Макс. жизней"], ["POINTS / HEART", "Очки за жизнь"],
      ["ROOM", "Комната"], ["PRIVATE", "Приватная"], ["WAKE THE PUFFER ▼", "РАЗБУДИТЬ ФУГУ ▼"],
      ["AUTO-JOIN", "Автовход"], ["INVITE", "Пригласить"], ["CHAT", "Чат"],
      ["Turn chat off", "Выключить чат"], ["SEND", "Отправить"],
    ] as const) expect(translatePartyText(source)).toBe(expected);
    expect(translatePartyAttribute("say something…", "placeholder")).toBe("Напишите сообщение…");
    expect(translatePartyAttribute("Turn chat on", "aria-label")).toBe("Включить чат");
    expect(translatePartyAttribute("Your name", "placeholder")).toBe("Your name");
    for (const value of ["10S", "600", "PlayerExample joined", "Sample message"]) expect(translatePartyText(value)).toBe(value);
  });

  it("translates known Puffer Party labels, round indicators, and prompts", () => {
    expect(translatePartyText("Puffer Party")).toBe("Вечеринка Puffer");
    expect(translatePartyText("pass the puffer · don't let it pop on you")).toBe(
      "передавай фугу · не дай ей лопнуть у тебя",
    );
    expect(translatePartyText("GOT IT")).toBe("Понятно");
    expect(translatePartyText("3/4 · IN THE LOBBY")).toBe("3/4 · в лобби");
    expect(translatePartyText("4/6 · PLAYING")).toBe("4/6 · в игре");
    expect(translatePartyText("Waiting for host")).toBe("Ожидание ведущего");
    expect(translatePartyText("Round 2 of 5")).toBe("Раунд 2 из 5");
    expect(translatePartyText("Name a Pixar movie")).toBe("Назовите мультфильм Pixar");
    expect(translatePartyText("PlayerOne")).toBe("PlayerOne");
  });
});
