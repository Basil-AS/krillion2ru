import type { OnlineProvider } from "../core/answer-workflow";
import type { OnlineTranslationBroker, LangCode } from "./providers";
type Sample = Readonly<{ text: string; sourceLang: LangCode; targetLang: LangCode; accepted: readonly string[] }>;
const RU = (text: string, ...accepted: string[]): Sample => ({text, sourceLang:"ru", targetLang:"en", accepted});
const EN = (text: string, ...accepted: string[]): Sample => ({text, sourceLang:"en", targetLang:"ru", accepted});
// Independent language examples, not an inventory of game prompts or answers.
export const QUICK_SAMPLES: readonly Sample[] = [
  RU("инженерное дело","engineering"), RU("тёртая морковь","grated carrot","grated carrots"),
  RU("плавающее окно","floating window"), EN("a civil engineer","инженер-строитель","гражданский инженер"),
  EN("a grated carrot","тёртая морковь","тертая морковь"), EN("at least 12","не менее 12","как минимум 12","по крайней мере 12"),
];
export const EXTENDED_SAMPLES: readonly Sample[] = [...QUICK_SAMPLES,
  RU("северное сияние","northern lights","aurora borealis"), RU("медный провод","copper wire"),
  RU("электрический ток","electric current","electrical current"), RU("лёгкая атлетика","athletics","track and field"),
  RU("клавиатура","keyboard"), RU("кухонные весы","kitchen scales","kitchen scale"),
  RU("сухой лёд","dry ice"), RU("морская капуста","seaweed","kelp"),
  RU("зубчатое колесо","gear","gear wheel","cogwheel"), EN("north-east","северо-восток"),
  EN("an electric motor","электродвигатель","электрический двигатель"), EN("a floating window","плавающее окно"),
  EN("except copper","кроме меди","за исключением меди"), EN("a flightless bird","нелетающая птица"),
  EN("even number","чётное число","четное число"), EN("a copper wire","медный провод","медная проволока"),
  EN("a decimal point","десятичная точка","десятичный разделитель"), EN("two distinct items","два разных предмета","два отдельных предмета"),
];
export type BenchmarkResult = Readonly<{
  provider: OnlineProvider; direction: string; attempts: number; successful: number; matches: number;
  p50: number | null; p95: number | null;
  examples: readonly { source: string; output: string | null; accepted: readonly string[]; elapsedMs: number }[];
}>;
const normalize = (v: string) => v.normalize("NFC").trim().toLowerCase().replace(/ё/gu, "е").replace(/\s+/gu, " ").replace(/[.!?]$/u, "");
function percentile(values: number[], p: number): number | null {
  const sorted = values.slice().sort((a,b) => a-b);
  return sorted[Math.ceil(sorted.length * p) - 1] ?? null;
}
export async function runBenchmark(broker: OnlineTranslationBroker, providers: readonly OnlineProvider[], extended: boolean, signal: AbortSignal): Promise<BenchmarkResult[]> {
  const samples = extended ? EXTENDED_SAMPLES : QUICK_SAMPLES;
  const results: BenchmarkResult[] = [];
  for (const provider of providers.slice(0,2)) {
    if (signal.aborted) break;
    for (const direction of ["ru-en","en-ru"]) {
      const examples: BenchmarkResult["examples"][number][] = [];
      for (const sample of samples.filter((entry) => `${entry.sourceLang}-${entry.targetLang}` === direction)) {
        if (signal.aborted) break;
        const start = performance.now();
        const result = await broker.translate({...sample, compareProvider:provider}, signal, true);
        examples.push({source: sample.text, output: result.provider === provider ? result.text : null, accepted: sample.accepted, elapsedMs: Math.round(performance.now()-start)});
      }
      const successful = examples.filter((example) => example.output !== null);
      const latencies = successful.map((example) => example.elapsedMs);
      results.push({provider,direction,attempts:examples.length,successful:successful.length,
        matches:successful.filter((example) => example.accepted.some((accepted) => normalize(accepted) === normalize(example.output ?? ""))).length,
        p50:percentile(latencies,.5), p95:percentile(latencies,.95), examples});
    }
  }
  return results;
}
