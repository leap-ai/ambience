import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";
import { BUILTIN_QUOTES, BUILTIN_WALLPAPERS, LEAP_MODELS } from "../extension/src/data.js";
import { generateWallpaper, quoteWallpaper } from "../extension/src/leap-client.js";
import {
  buildAmbientPrompt,
  buildSettingsPatch,
  formatClock,
  formatGreeting,
  getTimeOfDay,
  isAllowedOutputUrl,
  isSafeSiteUrl,
  pickQuote,
  pickWallpaper,
} from "../extension/src/logic.js";
import { createQuoteController } from "../extension/src/quote-controller.js";

const ROOT = resolve(import.meta.dirname, "..");
const EXT_DIR = resolve(ROOT, "extension");

test("manifest.json is valid MV3 with minimal permissions and all bundled assets exist", () => {
  const manifest = JSON.parse(readFileSync(resolve(EXT_DIR, "manifest.json"), "utf8"));
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.deepEqual(manifest.optional_permissions, ["topSites"]);
  assert.deepEqual(manifest.optional_host_permissions, ["https://api.tryleap.ai/*"]);
  assert.equal(manifest.host_permissions, undefined, "no mandatory host_permissions on install");
  assert.equal(manifest.chrome_url_overrides?.newtab, "newtab.html");

  assert.ok(existsSync(resolve(EXT_DIR, "newtab.html")));
  assert.ok(existsSync(resolve(EXT_DIR, "styles.css")));
  assert.ok(existsSync(resolve(EXT_DIR, manifest.icons["128"])));
  assert.ok(existsSync(resolve(EXT_DIR, manifest.icons["34"])));

  for (const wp of BUILTIN_WALLPAPERS) {
    assert.ok(existsSync(resolve(EXT_DIR, wp.src)), `missing bundled wallpaper ${wp.src}`);
  }
  assert.ok(BUILTIN_WALLPAPERS.length >= 6);
  assert.ok(BUILTIN_QUOTES.length >= 12);
  assert.deepEqual(
    LEAP_MODELS.map((m) => m.id),
    ["google/nano-banana-3", "black-forest-labs/flux-3.1-image"],
  );
});

test("greetings and clock are accurate across all 24 hours (Issue #5)", () => {
  for (let h = 0; h < 24; h += 1) {
    const bucket = getTimeOfDay(h);
    const greeting = formatGreeting("Ada", h);
    if (h >= 5 && h < 12) {
      assert.equal(bucket, "morning");
      assert.equal(greeting, "Good morning, Ada.");
    } else if (h >= 12 && h < 18) {
      assert.equal(bucket, "afternoon");
      assert.equal(greeting, "Good afternoon, Ada.");
    } else if (h >= 18 && h < 22) {
      assert.equal(bucket, "evening");
      assert.equal(greeting, "Good evening, Ada.");
    } else {
      assert.equal(bucket, "night");
      assert.equal(greeting, "Good night, Ada.");
    }
  }
  assert.equal(formatGreeting("", 9), "Good morning.");
  assert.equal(formatClock(new Date(2026, 0, 1, 0, 5), false), "12:05 AM");
  assert.equal(formatClock(new Date(2026, 0, 1, 0, 5), true), "00:05");
  assert.equal(formatClock(new Date(2026, 0, 1, 15, 30), false), "3:30 PM");
  assert.equal(formatClock(new Date(2026, 0, 1, 15, 30), true), "15:30");
});

test("weather mood selection keeps the matching scene even when already shown (Issue #6)", () => {
  // Choosing a weather mood must NOT pass excludeId, so matching scenes remain selected.
  const cases = [
    { hour: 14, weather: "sunny", expectedId: "afternoon-sunny" },
    { hour: 23, weather: "rain", expectedId: "night-rain" },
    { hour: 19, weather: "cloudy", expectedId: "evening-cloudy" },
    { hour: 9, weather: "clear", expectedId: "morning-clear" },
  ];

  for (const { hour, weather, expectedId } of cases) {
    const selected = pickWallpaper(BUILTIN_WALLPAPERS, { hour, weather, rng: () => 0.99 });
    assert.equal(selected.id, expectedId, `hour=${hour} weather=${weather}`);
  }

  // Verify weatherSelect change handler in newtab.js omits excludeId
  const newtabSource = readFileSync(resolve(EXT_DIR, "src/newtab.js"), "utf8");
  const weatherHandler = newtabSource.slice(
    newtabSource.indexOf('els.weatherSelect.addEventListener("change"'),
    newtabSource.indexOf('els.generateOpenBtn.addEventListener("click"'),
  );
  assert.doesNotMatch(weatherHandler, /excludeId/, "weather mood change handler must not exclude current wallpaper");
});

test("refresh cycles wallpaper and quote without repeats (Issue #4)", () => {
  const morningAuto = pickWallpaper(BUILTIN_WALLPAPERS, { hour: 8, weather: "auto", rng: () => 0 });
  assert.equal(morningAuto.timeOfDay, "morning");

  const nextWp = pickWallpaper(BUILTIN_WALLPAPERS, {
    hour: 8,
    weather: "auto",
    excludeId: morningAuto.id,
    rng: () => 0,
  });
  assert.notEqual(nextWp.id, morningAuto.id);

  const q1 = pickQuote(BUILTIN_QUOTES, { excludeIndex: -1, rng: () => 0 });
  const q2 = pickQuote(BUILTIN_QUOTES, { excludeIndex: q1.index, rng: () => 0 });
  assert.notEqual(q2.index, q1.index);

  const prompt = buildAmbientPrompt({ customPrompt: "Pine valley", hour: 6, weather: "rain" });
  assert.match(prompt, /Pine valley/);
  assert.match(prompt, /morning/);
  assert.match(prompt, /rainfall/);
});

test("URL safety blocks javascript:/data: topSites and restricts output URLs to api.tryleap.ai", () => {
  assert.equal(isSafeSiteUrl("https://www.tryleap.ai"), true);
  assert.equal(isSafeSiteUrl("http://localhost:3000"), true);
  assert.equal(isSafeSiteUrl("javascript:alert(1)"), false);
  assert.equal(isSafeSiteUrl("chrome://settings"), false);

  assert.equal(isAllowedOutputUrl("https://api.tryleap.ai/files/abc123"), true);
  assert.equal(isAllowedOutputUrl("http://api.tryleap.ai/files/abc123"), false);
  assert.equal(isAllowedOutputUrl("https://api.tryleap.ai/"), false);
  assert.equal(isAllowedOutputUrl("https://attacker.public.blob.vercel-storage.com/out.jpg"), false);
  assert.equal(isAllowedOutputUrl("https://evil.example.com/out.jpg"), false);
});

test("BYOK Leap client quotes, generates with UUID idempotency-key, polls, and refuses redirects", async () => {
  let pollCount = 0;
  const mockFetch = async (url, init) => {
    if (url.endsWith("/v1/quotes")) {
      return new Response(JSON.stringify({ cost_usd: "0.15" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.endsWith("/v1/generations") && init.method === "POST") {
      assert.equal(init.redirect, "manual");
      assert.equal(init.headers["idempotency-key"], "fixed-key-1");
      assert.equal(init.headers["prefer"], "wait=60");
      return new Response(JSON.stringify({ id: "gen_amb_1", status: "running", output: [] }), {
        status: 201,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.endsWith("/v1/generations/gen_amb_1")) {
      pollCount += 1;
      return new Response(
        JSON.stringify({
          id: "gen_amb_1",
          status: "succeeded",
          usage: { cost_usd: "0.15" },
          output: [{ url: "https://api.tryleap.ai/files/amb_1" }],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }
    return new Response("not found", { status: 404 });
  };

  const quote = await quoteWallpaper({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "Calm lake at dawn",
    fetchImpl: mockFetch,
  });
  assert.equal(quote.costUsd, "0.15");

  const gen = await generateWallpaper({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "Calm lake at dawn",
    idempotencyKey: "fixed-key-1",
    fetchImpl: mockFetch,
  });
  assert.equal(gen.id, "gen_amb_1");
  assert.equal(gen.imageUrl, "https://api.tryleap.ai/files/amb_1");
  assert.equal(pollCount, 1);

  const redirectFetch = async () =>
    new Response(null, { status: 302, headers: { location: "https://evil.example.com" } });
  await assert.rejects(
    () =>
      quoteWallpaper({
        apiKey: "leap_test_local_key",
        model: "google/nano-banana-3",
        prompt: "Test",
        fetchImpl: redirectFetch,
      }),
    /Refused redirect/,
  );

  await assert.rejects(
    () => quoteWallpaper({ apiKey: "leap_test_local_key", model: "evil/model", prompt: "x", fetchImpl: mockFetch }),
    /Unsupported model/,
  );
});

test("quote controller aborts and ignores stale quotes when inputs change", async () => {
  let resolveOld;
  let abortedOld = false;
  const oldFetch = (_url, init) =>
    new Promise((resolve) => {
      init.signal.addEventListener("abort", () => {
        abortedOld = true;
      });
      resolveOld = () =>
        resolve(
          new Response(JSON.stringify({ cost_usd: "0.15" }), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        );
    });

  const controller = createQuoteController({ createIdempotencyKey: () => "idem-stale-test" });

  // Start quoting "OLD" on Nano Banana 3
  const oldPromise = controller.requestQuote({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "OLD prompt",
    fetchImpl: oldFetch,
  });

  // User edits prompt/model before the old quote resolves
  controller.invalidate();
  assert.equal(abortedOld, true, "in-flight quote must be aborted on edit");

  // Old response arrives late and must be ignored
  resolveOld();
  const outcome = await oldPromise;
  assert.equal(outcome.stale, true);
  assert.equal(controller.getPendingQuote(), null);
});

test("quote controller reuses idempotency key on ambiguous retry and resets on definite failure", async () => {
  let keyCounter = 0;
  const controller = createQuoteController({
    createIdempotencyKey: () => `idem-${++keyCounter}`,
  });

  const seenKeys = [];
  let attempt = 0;
  const flakyFetch = async (url, init) => {
    if (url.endsWith("/v1/quotes")) {
      return new Response(JSON.stringify({ cost_usd: "0.15" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (url.endsWith("/v1/generations") && init.method === "POST") {
      seenKeys.push(init.headers["idempotency-key"]);
      attempt += 1;
      if (attempt === 1) {
        throw new Error("Simulated dropped connection");
      }
      return new Response(
        JSON.stringify({
          id: "gen_retry_ok",
          status: "succeeded",
          usage: { cost_usd: "0.15" },
          output: [{ url: "https://api.tryleap.ai/files/retry_ok" }],
        }),
        { status: 201, headers: { "content-type": "application/json" } },
      );
    }
    return new Response("not found", { status: 404 });
  };

  await controller.requestQuote({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "Misty valley",
    fetchImpl: flakyFetch,
  });

  // First confirm hits a dropped connection -> keeps pendingQuote with same key
  const first = await controller.confirmGenerate({
    apiKey: "leap_test_local_key",
    fetchImpl: flakyFetch,
  });
  assert.equal(first.ok, false);
  assert.equal(first.retrySafe, true);
  assert.equal(controller.getPendingQuote()?.idempotencyKey, "idem-1");

  // Retry sends the EXACT same idempotency key -> no double charge
  const second = await controller.confirmGenerate({
    apiKey: "leap_test_local_key",
    fetchImpl: flakyFetch,
  });
  assert.equal(second.ok, true);
  assert.deepEqual(seenKeys, ["idem-1", "idem-1"]);
  assert.equal(controller.getPendingQuote(), null);

  // Definite failure (status: "failed") clears pendingQuote so next quote gets a fresh key
  const failedFetch = async (url) => {
    if (url.endsWith("/v1/quotes")) {
      return new Response(JSON.stringify({ cost_usd: "0.06" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        id: "gen_fail_1",
        status: "failed",
        error: { message: "Safety check failed." },
        output: [],
      }),
      { status: 201, headers: { "content-type": "application/json" } },
    );
  };

  await controller.requestQuote({
    apiKey: "leap_test_local_key",
    model: "black-forest-labs/flux-3.1-image",
    prompt: "Storm clouds",
    fetchImpl: failedFetch,
  });
  assert.equal(controller.getPendingQuote()?.idempotencyKey, "idem-2");

  const failed = await controller.confirmGenerate({
    apiKey: "leap_test_local_key",
    fetchImpl: failedFetch,
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.requiresFreshQuote, true);
  assert.equal(controller.getPendingQuote(), null);
});

test("quote controller preserves idempotency key across Escape/close/reopen during active run and ambiguous retry", async () => {
  let keyCounter = 0;
  const controller = createQuoteController({
    createIdempotencyKey: () => `idem-escape-${++keyCounter}`,
  });

  const seenKeys = [];
  let rejectInFlight;
  let attempt = 0;
  const mockFetch = (url, init) => {
    if (url.endsWith("/v1/quotes")) {
      return Promise.resolve(
        new Response(JSON.stringify({ cost_usd: "0.15" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      );
    }
    if (url.endsWith("/v1/generations") && init.method === "POST") {
      seenKeys.push(init.headers["idempotency-key"]);
      attempt += 1;
      if (attempt === 1) {
        return new Promise((_resolve, reject) => {
          rejectInFlight = () => reject(new Error("Simulated mid-run network drop"));
        });
      }
      return Promise.resolve(
        new Response(
          JSON.stringify({
            id: "gen_escape_ok",
            status: "succeeded",
            usage: { cost_usd: "0.15" },
            output: [{ url: "https://api.tryleap.ai/files/escape_ok" }],
          }),
          { status: 201, headers: { "content-type": "application/json" } },
        ),
      );
    }
    return Promise.resolve(new Response("not found", { status: 404 }));
  };

  await controller.requestQuote({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "Calm dawn sea",
    fetchImpl: mockFetch,
  });

  // Start generation
  const runPromise = controller.confirmGenerate({
    apiKey: "leap_test_local_key",
    fetchImpl: mockFetch,
  });
  assert.equal(controller.isGenerating(), true);

  // Simulate Escape closing dialog and user reopening modal mid-run -> non-forced invalidate is ignored!
  assert.equal(controller.invalidate(), false);
  assert.equal(controller.getPendingQuote()?.idempotencyKey, "idem-escape-1");

  // Mid-run network drop happens -> ambiguous retry stays pending with the SAME idempotency key
  rejectInFlight();
  const firstOutcome = await runPromise;
  assert.equal(firstOutcome.ok, false);
  assert.equal(firstOutcome.retrySafe, true);
  assert.equal(controller.hasAmbiguousRetry(), true);
  assert.equal(controller.getPendingQuote()?.idempotencyKey, "idem-escape-1");

  // Reopen / close / background weather sync must NOT clear the pending retry key
  assert.equal(controller.invalidate(), false);
  const blockedQuote = await controller.requestQuote({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "Calm dawn sea",
    fetchImpl: mockFetch,
  });
  assert.equal(blockedQuote.blocked, true);
  assert.equal(controller.getPendingQuote()?.idempotencyKey, "idem-escape-1");

  // Retry sends the EXACT same idempotency key (no double charge)
  const retryOutcome = await controller.confirmGenerate({
    apiKey: "leap_test_local_key",
    fetchImpl: mockFetch,
  });
  assert.equal(retryOutcome.ok, true);
  assert.deepEqual(seenKeys, ["idem-escape-1", "idem-escape-1"]);
  assert.equal(controller.hasAmbiguousRetry(), false);
  assert.equal(controller.getPendingQuote(), null);

  // Explicit force invalidation (e.g. clicking "Discard retry" or "Remove key") clears retry state
  await controller.requestQuote({
    apiKey: "leap_test_local_key",
    model: "google/nano-banana-3",
    prompt: "Second test",
    fetchImpl: mockFetch,
  });
  assert.equal(controller.invalidate({ force: true }), true);
  assert.equal(controller.getPendingQuote(), null);

  // Verify newtab.js wires cancel prevention on generateDialog
  const newtabSource = readFileSync(resolve(EXT_DIR, "src/newtab.js"), "utf8");
  assert.match(newtabSource, /generateDialog\.addEventListener\("cancel"/);
});

test("buildSettingsPatch omits leapApiKey unless the key field was edited", () => {
  const untouched = buildSettingsPatch({
    userName: "Ada",
    use24Hour: true,
    apiKey: "stale_key_from_other_tab",
    apiKeyDirty: false,
  });
  assert.deepEqual(untouched, { userName: "Ada", use24Hour: true });
  assert.equal("leapApiKey" in untouched, false);

  const edited = buildSettingsPatch({
    userName: "Ada",
    use24Hour: false,
    apiKey: "  leap_new_key  ",
    apiKeyDirty: true,
  });
  assert.deepEqual(edited, { userName: "Ada", use24Hour: false, leapApiKey: "leap_new_key" });
});

test("extension source has zero dead ambience.page references and zero innerHTML", () => {
  const files = [
    "extension/manifest.json",
    "extension/newtab.html",
    "extension/styles.css",
    "extension/src/data.js",
    "extension/src/logic.js",
    "extension/src/leap-client.js",
    "extension/src/quote-controller.js",
    "extension/src/newtab.js",
  ];
  for (const rel of files) {
    const content = readFileSync(resolve(ROOT, rel), "utf8");
    assert.doesNotMatch(content, /ambience\.page/i, `dead domain in ${rel}`);
    assert.doesNotMatch(content, /innerHTML/i, `innerHTML forbidden in ${rel}`);
  }
});
