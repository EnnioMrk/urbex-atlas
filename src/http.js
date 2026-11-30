import { setTimeout as delay } from "node:timers/promises";

export const USER_AGENT =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 urbex-atlas/0.1 (+research; contact: local)";

export class HttpError extends Error {
  constructor(message, status, url, body) {
    super(message);
    this.status = status;
    this.url = url;
    this.body = body;
  }
}

export async function getText(url, opts = {}) {
  const {
    timeout = 45000,
    retries = 3,
    headers = {},
    minDelay = 350,
    maxDelay = 900,
  } = opts;

  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const res = await fetch(url, {
        signal: controller.signal,
        redirect: "follow",
        headers: {
          "user-agent": USER_AGENT,
          "accept-language": "en,de;q=0.9",
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          ...headers,
        },
      });
      const text = await res.text();
      if (!res.ok) {
        throw new HttpError(`HTTP ${res.status}`, res.status, url, text.slice(0, 500));
      }
      await delay(minDelay + Math.random() * (maxDelay - minDelay));
      return text;
    } catch (err) {
      lastError = err;
      if (err?.name === "AbortError") {
        lastError = new HttpError("timeout", 0, url, "");
      }
      if (attempt < retries) {
        await delay(800 * Math.pow(2, attempt) + Math.random() * 400);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

export async function getJson(url, opts = {}) {
  const text = await getText(url, {
    ...opts,
    headers: { accept: "application/json, text/plain, */*", ...(opts.headers || {}) },
  });
  return JSON.parse(text);
}

export function sleep(ms) {
  return delay(ms);
}
