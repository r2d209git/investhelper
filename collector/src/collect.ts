import type { Fetcher, Indicator, Observation } from "./types.ts";

export type Result =
  | { id: string; ok: true; observations: Observation[] }
  | { id: string; ok: false; error: string };

// Node가 기본으로 보내는 "Accept-Language: *"에 OECD 서버가 500을 돌려주므로 언어를 명시한다.
const HEADERS = { "User-Agent": "leading-indicator-collector/0.1", "Accept-Language": "en" };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** 연결이 끊기거나 5xx·429이면 간격을 늘려 다시 시도한다. 그 밖의 4xx는 바로 실패로 둔다. */
export const httpGet: Fetcher = async (url) => {
  let last: unknown;
  for (let i = 0; i < 5; i++) {
    if (i) await sleep(1500 * 2 ** (i - 1));
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(25_000), headers: HEADERS });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      last = new Error(`HTTP ${res.status} ${new URL(url).host}`);
      if (res.status < 500 && res.status !== 429) break;
    } catch (e) { last = e; }
  }
  throw last;
};

/** 같은 파일을 쓰는 지표는 한 번만 받고, 한 지표가 실패해도 나머지는 계속한다. */
export async function collectAll(list: Indicator[], get: Fetcher = httpGet): Promise<Result[]> {
  const cache = new Map<string, Promise<Uint8Array>>();
  const once: Fetcher = (url) => {
    if (!cache.has(url)) cache.set(url, get(url));
    return cache.get(url)!;
  };
  return Promise.all(list.map(async (i): Promise<Result> => {
    try { return { id: i.id, ok: true, observations: await i.collect(once) }; }
    catch (e) {
      const err = e as Error & { cause?: Error };
      return { id: i.id, ok: false, error: [err.message, err.cause?.message].filter(Boolean).join(": ") };
    }
  }));
}
