import { generateWallpaper, quoteWallpaper } from "./leap-client.js";

/**
 * Manage quote requests and confirmed generations so:
 * 1. Editing prompt, model, or weather immediately aborts and ignores stale quote responses.
 * 2. Each accepted quote gets one idempotency key that is preserved across dialog closes/reopens
 *    and reused if the user retries after an ambiguous timeout or network error, preventing
 *    accidental double charges.
 * 3. Definite uncharged errors or terminal failed/canceled generations clear the quote so the
 *    next attempt uses a fresh quote and a fresh idempotency key.
 */
export function createQuoteController({
  quoteFn = quoteWallpaper,
  generateFn = generateWallpaper,
  createIdempotencyKey = () => crypto.randomUUID(),
} = {}) {
  let requestSeq = 0;
  let quoteAbortController = null;
  let pendingQuote = null;
  let isGenerating = false;
  let hasAmbiguousRetry = false;

  function invalidate({ force = false } = {}) {
    if (!force && (isGenerating || hasAmbiguousRetry)) {
      return false;
    }
    requestSeq += 1;
    if (quoteAbortController) {
      quoteAbortController.abort();
      quoteAbortController = null;
    }
    pendingQuote = null;
    hasAmbiguousRetry = false;
    return true;
  }

  async function requestQuote({ apiKey, model, prompt, fetchImpl }) {
    if (isGenerating || hasAmbiguousRetry) {
      return { blocked: true, stale: false, quote: pendingQuote };
    }
    invalidate({ force: true });
    const mySeq = requestSeq;
    const controller = new AbortController();
    quoteAbortController = controller;

    try {
      const quote = await quoteFn({
        apiKey,
        model,
        prompt,
        fetchImpl,
        signal: controller.signal,
      });
      if (mySeq !== requestSeq) {
        return { stale: true, quote: null };
      }
      quoteAbortController = null;
      pendingQuote = {
        ...quote,
        idempotencyKey: createIdempotencyKey(),
      };
      hasAmbiguousRetry = false;
      return { stale: false, quote: pendingQuote };
    } catch (error) {
      if (mySeq !== requestSeq || controller.signal.aborted) {
        return { stale: true, quote: null };
      }
      quoteAbortController = null;
      throw error;
    }
  }

  async function confirmGenerate({ apiKey, fetchImpl, timeoutMs }) {
    if (!pendingQuote || isGenerating) {
      return { skipped: true };
    }
    const activeQuote = pendingQuote;
    isGenerating = true;
    try {
      const result = await generateFn({
        apiKey,
        model: activeQuote.model,
        prompt: activeQuote.prompt,
        idempotencyKey: activeQuote.idempotencyKey,
        fetchImpl,
        timeoutMs,
      });
      pendingQuote = null;
      hasAmbiguousRetry = false;
      return { ok: true, result, idempotencyKey: activeQuote.idempotencyKey };
    } catch (error) {
      const requiresFreshQuote = Boolean(error && typeof error === "object" && error.requiresFreshQuote);
      if (requiresFreshQuote) {
        pendingQuote = null;
        hasAmbiguousRetry = false;
      } else {
        // Keep pendingQuote and its idempotencyKey intact for safe retry even if the dialog closed.
        pendingQuote = activeQuote;
        hasAmbiguousRetry = true;
      }
      return {
        ok: false,
        error,
        requiresFreshQuote,
        retrySafe: !requiresFreshQuote,
        idempotencyKey: activeQuote.idempotencyKey,
      };
    } finally {
      isGenerating = false;
    }
  }

  return {
    invalidate,
    requestQuote,
    confirmGenerate,
    getPendingQuote: () => pendingQuote,
    isGenerating: () => isGenerating,
    hasAmbiguousRetry: () => hasAmbiguousRetry,
  };
}
