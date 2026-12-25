import { isAllowedOutputUrl } from "./logic.js";

export const LEAP_API_BASE = "https://api.tryleap.ai";
export const ALLOWED_MODELS = new Set([
  "google/nano-banana-3",
  "black-forest-labs/flux-3.1-image",
]);

export const DEFINITE_UNCHARGED_STATUSES = new Set([400, 401, 402, 403, 404, 422]);

function validateModel(model) {
  if (!ALLOWED_MODELS.has(model)) {
    throw new Error(`Unsupported model "${model}".`);
  }
}

function validateApiKey(apiKey) {
  const trimmed = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!trimmed) {
    throw new Error("Add your Leap API key in Settings before generating.");
  }
  return trimmed;
}

async function leapRequest(
  path,
  { apiKey, method = "GET", body, headers = {}, fetchImpl = fetch, signal, timeoutMs = 75_000 },
) {
  const controller = new AbortController();
  const onParentAbort = () => controller.abort(signal?.reason);
  if (signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      signal.addEventListener("abort", onParentAbort, { once: true });
    }
  }
  const timer =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? setTimeout(() => controller.abort(new Error("Request timed out.")), timeoutMs)
      : null;

  let res;
  let data = null;
  try {
    res = await fetchImpl(`${LEAP_API_BASE}${path}`, {
      method,
      headers: {
        accept: "application/json",
        "x-api-key": apiKey,
        ...(body !== undefined ? { "content-type": "application/json" } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      redirect: "manual",
      signal: controller.signal,
    });

    if (res.type === "opaqueredirect" || (res.status >= 300 && res.status < 400)) {
      throw new Error("Refused redirect on authenticated Leap API request.");
    }

    try {
      data = await res.json();
    } catch {
      data = null;
    }
  } finally {
    if (timer) clearTimeout(timer);
    if (signal) signal.removeEventListener("abort", onParentAbort);
  }

  if (!res.ok) {
    const code = data?.error?.code;
    const message =
      code === "top_up_required"
        ? "Your Leap workspace needs paid credit before generating. Add credit at app.tryleap.ai/go/settings/billing."
        : data?.error?.message || `Leap API returned HTTP ${res.status}.`;
    const err = new Error(message);
    err.status = res.status;
    err.code = code || null;
    throw err;
  }

  return data;
}

/**
 * Request a free price quote from Leap before spending any credit.
 */
export async function quoteWallpaper({ apiKey, model, prompt, fetchImpl = fetch, signal }) {
  const key = validateApiKey(apiKey);
  validateModel(model);
  const request = {
    model,
    input: {
      prompt,
      aspect_ratio: "16:9",
    },
  };
  const quote = await leapRequest("/v1/quotes", {
    apiKey: key,
    method: "POST",
    body: request,
    fetchImpl,
    signal,
    timeoutMs: 30_000,
  });
  const costUsd = Number(quote?.cost_usd);
  if (!Number.isFinite(costUsd) || costUsd < 0) {
    throw new Error("Leap returned an unreadable price quote.");
  }
  return {
    model,
    prompt,
    costUsd: costUsd.toFixed(2),
    request,
  };
}

/**
 * Start a paid wallpaper generation after explicit user confirmation and wait for completion.
 */
export async function generateWallpaper({
  apiKey,
  model,
  prompt,
  idempotencyKey = crypto.randomUUID(),
  fetchImpl = fetch,
  timeoutMs = 120_000,
  signal,
}) {
  const key = validateApiKey(apiKey);
  validateModel(model);
  const deadline = Date.now() + timeoutMs;

  let generation;
  try {
    generation = await leapRequest("/v1/generations", {
      apiKey: key,
      method: "POST",
      headers: {
        "idempotency-key": idempotencyKey,
        prefer: "wait=60",
      },
      body: {
        model,
        input: {
          prompt,
          aspect_ratio: "16:9",
        },
      },
      fetchImpl,
      signal,
      timeoutMs: Math.min(75_000, timeoutMs),
    });
  } catch (err) {
    if (err && typeof err === "object" && DEFINITE_UNCHARGED_STATUSES.has(err.status)) {
      err.requiresFreshQuote = true;
    } else if (err && typeof err === "object") {
      err.requiresFreshQuote = false;
    }
    throw err;
  }

  while (generation.status === "queued" || generation.status === "running") {
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) {
      const timeoutErr = new Error(
        `Timed out waiting for generation ${generation.id}. You can retry safely with the same quote or check your Leap library.`,
      );
      timeoutErr.generationId = generation.id;
      timeoutErr.requiresFreshQuote = false;
      throw timeoutErr;
    }
    const waitSec = Math.max(1, Math.min(60, Math.floor(remainingMs / 1000)));
    try {
      generation = await leapRequest(`/v1/generations/${encodeURIComponent(generation.id)}`, {
        apiKey: key,
        method: "GET",
        headers: { prefer: `wait=${waitSec}` },
        fetchImpl,
        signal,
        timeoutMs: Math.min(75_000, remainingMs),
      });
    } catch (err) {
      if (err && typeof err === "object") {
        err.generationId = generation.id;
        err.requiresFreshQuote = false;
      }
      throw err;
    }
  }

  if (generation.status !== "succeeded") {
    const detail = generation.error?.message || `Generation ended with status "${generation.status}".`;
    const failedErr = new Error(`${detail} Failed runs on Leap cost $0. Check the price again to start a new run.`);
    failedErr.generationId = generation.id;
    failedErr.requiresFreshQuote = true;
    throw failedErr;
  }

  const outputUrl = generation.output?.[0]?.url;
  if (!outputUrl || !isAllowedOutputUrl(outputUrl)) {
    const outputErr = new Error("Leap finished without a valid image output URL.");
    outputErr.generationId = generation.id;
    outputErr.requiresFreshQuote = true;
    throw outputErr;
  }

  return {
    id: generation.id,
    model,
    prompt,
    imageUrl: outputUrl,
    costUsd: generation.usage?.cost_usd || null,
  };
}
