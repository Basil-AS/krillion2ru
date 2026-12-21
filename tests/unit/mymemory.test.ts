import { describe, expect, it, vi } from "vitest";
import { fetchMyMemory, myMemoryPermissions, MyMemoryBudget, parseMyMemory, validRemoteDraft } from "../../src/translation/mymemory";

const success = { responseStatus: 200, responseDetails: "", quotaFinished: false,
  responseData: { translatedText: "Example &amp; test" } };
const signal = () => new AbortController().signal;

describe("MyMemory provider boundary", () => {
  it("requests only the fixed origin and Gecko optional data permission", () => {
    expect(myMemoryPermissions(false)).toEqual({ origins: ["https://api.mymemory.translated.net/*"] });
    expect(myMemoryPermissions(true)).toEqual({
      origins: ["https://api.mymemory.translated.net/*"], data_collection: ["websiteContent"],
    });
  });
  it("limits UTF-8 bytes and rejects empty, already English or control-bearing input", () => {
    expect(validRemoteDraft("я".repeat(250))).toBe(true);
    for (const value of ["я".repeat(251), "abc", "", "я\nя", null]) expect(validRemoteDraft(value)).toBe(false);
  });
  it("decodes a plain translation and rejects provider errors or quota warnings", () => {
    expect(parseMyMemory(success)).toBe("Example & test");
    expect(parseMyMemory({ ...success, responseStatus: "200" })).toBe("Example & test");
    for (const value of [
      null, { ...success, responseStatus: 429 }, { ...success, quotaFinished: true },
      { ...success, responseDetails: "warning" }, { ...success, responseData: { translatedText: "MYMEMORY WARNING" } },
      { ...success, responseData: { translatedText: "пример" } },
      { ...success, responseData: { translatedText: "x".repeat(1025) } },
    ]) expect(parseMyMemory(value)).toBeNull();
  });
  it("uses only the documented GET endpoint with no credentials, redirects or context", async () => {
    const fetcher = vi.fn(async () => new Response(JSON.stringify(success)));
    expect(await fetchMyMemory("пример", signal(), fetcher)).toBe("Example & test");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      "https://api.mymemory.translated.net/get?q=%D0%BF%D1%80%D0%B8%D0%BC%D0%B5%D1%80&langpair=ru%7Cen&mt=1",
      expect.objectContaining({ method: "GET", credentials: "omit", redirect: "error", cache: "no-store" }),
    );
  });
  it("does not make requests for invalid or cancelled input", async () => {
    const fetcher = vi.fn(async () => new Response("{}"));
    const c = new AbortController();
    c.abort();
    expect(await fetchMyMemory("пример", c.signal, fetcher)).toBeNull();
    expect(await fetchMyMemory("already English", signal(), fetcher)).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("fails safely on malformed, oversized, non-200 or unavailable responses", async () => {
    const fetcher = vi.fn<typeof fetch>();
    for (const response of [new Response("invalid"), new Response("x".repeat(131073)),
      new Response("{}", { status: 429 }), new Response("{}", { headers: { "content-length": "999999" } })]) {
      fetcher.mockResolvedValueOnce(response);
      expect(await fetchMyMemory("пример", signal(), fetcher)).toBeNull();
    }
    fetcher.mockRejectedValueOnce(Error("offline"));
    expect(await fetchMyMemory("пример", signal(), fetcher)).toBeNull();
  });
  it("bounds anonymous requests and never exceeds its local byte budget", () => {
    const budget = new MyMemoryBudget();
    const day = Date.UTC(2026, 0, 1);
    const draft = "я".repeat(250);
    expect(budget.allow(draft, day)).toBe(true);
    expect(budget.allow(draft, day + 100)).toBe(false);
    for (let i = 1; i < 10; i++) expect(budget.allow(draft, day + i * 500)).toBe(true);
    expect(budget.allow(draft, day + 5000)).toBe(false);
    expect(budget.allow(draft, day + 86400000)).toBe(true);
  });
});
