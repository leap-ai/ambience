import { BUILTIN_QUOTES, BUILTIN_WALLPAPERS } from "./data.js";
import {
  buildAmbientPrompt,
  buildSettingsPatch,
  formatClock,
  formatGreeting,
  isAllowedOutputUrl,
  isSafeSiteUrl,
  pickQuote,
  pickWallpaper,
} from "./logic.js";
import { createQuoteController } from "./quote-controller.js";

const STORAGE_DEFAULTS = {
  userName: "",
  use24Hour: false,
  weather: "auto",
  showTopSites: false,
  leapApiKey: "",
  customWallpaper: null,
};

const els = {
  wallpaperImg: document.getElementById("wallpaper-img"),
  wallpaperTitle: document.getElementById("wallpaper-title"),
  wallpaperDownload: document.getElementById("wallpaper-download"),
  wallpaperReset: document.getElementById("wallpaper-reset"),
  clock: document.getElementById("clock"),
  greeting: document.getElementById("greeting"),
  weatherSelect: document.getElementById("weather-select"),
  refreshBtn: document.getElementById("refresh-btn"),
  quoteText: document.getElementById("quote-text"),
  quoteAuthor: document.getElementById("quote-author"),
  topSitesSection: document.getElementById("top-sites-section"),
  topSitesGrid: document.getElementById("top-sites-grid"),

  generateOpenBtn: document.getElementById("generate-open-btn"),
  generateDialog: document.getElementById("generate-dialog"),
  generateCloseBtn: document.getElementById("generate-close-btn"),
  generateForm: document.getElementById("generate-form"),
  generateKeyNote: document.getElementById("generate-key-note"),
  customPrompt: document.getElementById("custom-prompt"),
  modelSelect: document.getElementById("model-select"),
  promptPreview: document.getElementById("prompt-preview"),
  quoteBox: document.getElementById("quote-box"),
  quoteSummary: document.getElementById("quote-summary"),
  quoteCancelBtn: document.getElementById("quote-cancel-btn"),
  confirmGenerateBtn: document.getElementById("confirm-generate-btn"),
  checkPriceRow: document.getElementById("check-price-row"),
  checkPriceBtn: document.getElementById("check-price-btn"),
  generateStatus: document.getElementById("generate-status"),

  settingsOpenBtn: document.getElementById("settings-open-btn"),
  settingsDialog: document.getElementById("settings-dialog"),
  settingsCloseBtn: document.getElementById("settings-close-btn"),
  nameInput: document.getElementById("name-input"),
  clock24hToggle: document.getElementById("clock-24h-toggle"),
  topSitesToggle: document.getElementById("top-sites-toggle"),
  apiKeyInput: document.getElementById("api-key-input"),
  removeKeyBtn: document.getElementById("remove-key-btn"),
  saveSettingsBtn: document.getElementById("save-settings-btn"),
  settingsStatus: document.getElementById("settings-status"),
};

const state = {
  ...STORAGE_DEFAULTS,
  currentWallpaperId: null,
  currentQuoteIndex: -1,
  apiKeyDirty: false,
  nameDirty: false,
};

const quoteController = createQuoteController();

function hasChromeApi() {
  return typeof chrome !== "undefined" && Boolean(chrome?.storage?.local);
}

async function readStorage() {
  if (hasChromeApi()) {
    return chrome.storage.local.get(STORAGE_DEFAULTS);
  }
  try {
    const raw = localStorage.getItem("ambience_state_v2");
    return raw ? { ...STORAGE_DEFAULTS, ...JSON.parse(raw) } : { ...STORAGE_DEFAULTS };
  } catch {
    return { ...STORAGE_DEFAULTS };
  }
}

async function writeStorage(patch) {
  Object.assign(state, patch);
  if (hasChromeApi()) {
    await chrome.storage.local.set(patch);
    return;
  }
  try {
    const existing = await readStorage();
    localStorage.setItem("ambience_state_v2", JSON.stringify({ ...existing, ...patch }));
  } catch {
    // Ignore restricted storage environments
  }
}

function renderClockAndGreeting() {
  const now = new Date();
  els.clock.textContent = formatClock(now, state.use24Hour);
  els.greeting.textContent = formatGreeting(state.userName, now.getHours());
}

function showWallpaper(item) {
  state.currentWallpaperId = item.id;
  els.wallpaperImg.classList.remove("loaded");
  els.wallpaperImg.onload = () => els.wallpaperImg.classList.add("loaded");
  els.wallpaperImg.onerror = () => {
    // If an expired custom Leap URL fails to load after 24h, fall back gracefully to a built-in wallpaper.
    if (item.isCustom) {
      void writeStorage({ customWallpaper: null });
      const fallback = pickWallpaper(BUILTIN_WALLPAPERS, {
        hour: new Date().getHours(),
        weather: state.weather,
      });
      showWallpaper(fallback);
    }
  };
  els.wallpaperImg.src = item.src;
  els.wallpaperTitle.textContent = item.title;
  els.wallpaperDownload.href = item.src;
  els.wallpaperDownload.download = `${item.id || "ambience-wallpaper"}.jpg`;
  els.wallpaperReset.classList.toggle("hidden", !item.isCustom);
}

function showQuote(picked) {
  state.currentQuoteIndex = picked.index;
  els.quoteText.textContent = `"${picked.quote.text}"`;
  els.quoteAuthor.textContent = picked.quote.author ? `— ${picked.quote.author}` : "";
}

function cycleWallpaperAndQuote() {
  const nextWallpaper = pickWallpaper(BUILTIN_WALLPAPERS, {
    hour: new Date().getHours(),
    weather: state.weather,
    excludeId: state.currentWallpaperId,
  });
  const nextQuote = pickQuote(BUILTIN_QUOTES, { excludeIndex: state.currentQuoteIndex });
  showWallpaper(nextWallpaper);
  showQuote(nextQuote);
}

async function handleResetCustomWallpaper() {
  await writeStorage({ customWallpaper: null });
  const builtin = pickWallpaper(BUILTIN_WALLPAPERS, {
    hour: new Date().getHours(),
    weather: state.weather,
  });
  showWallpaper(builtin);
}

async function renderTopSites() {
  els.topSitesGrid.replaceChildren();
  if (!state.showTopSites || typeof chrome === "undefined" || !chrome.topSites) {
    els.topSitesSection.classList.add("hidden");
    return;
  }

  try {
    const granted = await chrome.permissions.contains({ permissions: ["topSites"] });
    if (!granted) {
      els.topSitesSection.classList.add("hidden");
      return;
    }
    const sites = await chrome.topSites.get();
    const safeSites = (sites || []).filter((s) => isSafeSiteUrl(s.url)).slice(0, 6);
    if (safeSites.length === 0) {
      els.topSitesSection.classList.add("hidden");
      return;
    }

    for (const site of safeSites) {
      const link = document.createElement("a");
      link.className = "site-chip";
      link.href = site.url;
      link.title = site.title || site.url;

      const label = document.createElement("span");
      const fallbackHost = new URL(site.url).hostname.replace(/^www\./, "");
      label.textContent = (site.title || fallbackHost).slice(0, 28);
      link.appendChild(label);
      els.topSitesGrid.appendChild(link);
    }
    els.topSitesSection.classList.remove("hidden");
  } catch {
    els.topSitesSection.classList.add("hidden");
  }
}

function updatePromptPreview() {
  const pending = quoteController.getPendingQuote();
  if (pending && (quoteController.isGenerating() || quoteController.hasAmbiguousRetry())) {
    els.promptPreview.textContent = `Prompt: ${pending.prompt}`;
    return;
  }
  const built = buildAmbientPrompt({
    customPrompt: els.customPrompt.value,
    hour: new Date().getHours(),
    weather: state.weather,
  });
  els.promptPreview.textContent = `Prompt: ${built}`;
}

function syncGenerateUi() {
  const hasKey = Boolean(state.leapApiKey);
  const pending = quoteController.getPendingQuote();
  const running = quoteController.isGenerating();
  const retryPending = quoteController.hasAmbiguousRetry();

  els.generateKeyNote.classList.toggle("hidden", hasKey);
  els.checkPriceBtn.disabled = !hasKey || running || retryPending;
  els.customPrompt.disabled = running || retryPending;
  els.modelSelect.disabled = running || retryPending;
  els.generateCloseBtn.disabled = running;

  if (pending) {
    els.quoteSummary.textContent = `Exact price: $${pending.costUsd} USD on ${pending.model}. Failed runs cost $0.`;
    els.quoteBox.classList.remove("hidden");
    els.checkPriceRow.classList.add("hidden");
    els.confirmGenerateBtn.disabled = running || !hasKey;
    els.quoteCancelBtn.disabled = running;
    els.quoteCancelBtn.textContent = retryPending ? "Discard retry" : "Cancel";
  } else {
    els.quoteBox.classList.add("hidden");
    els.checkPriceRow.classList.remove("hidden");
    els.quoteCancelBtn.textContent = "Cancel";
  }
  updatePromptPreview();
}

function resetQuoteUi({ force = false } = {}) {
  const cleared = quoteController.invalidate({ force });
  if (cleared) {
    els.generateStatus.textContent = "";
  }
  syncGenerateUi();
  return cleared;
}

async function ensureLeapHostPermission() {
  if (typeof chrome === "undefined" || !chrome.permissions) return true;
  const originPermission = { origins: ["https://api.tryleap.ai/*"] };
  const already = await chrome.permissions.contains(originPermission);
  if (already) return true;
  return chrome.permissions.request(originPermission);
}

function openGenerateModal() {
  // Never drop an active generation or an ambiguous retry key on reopen (e.g. after pressing Escape).
  if (!quoteController.isGenerating() && !quoteController.hasAmbiguousRetry()) {
    resetQuoteUi();
  } else {
    syncGenerateUi();
  }
  if (!els.generateDialog.open) {
    els.generateDialog.showModal();
  }
}

function openSettingsModal() {
  state.apiKeyDirty = false;
  state.nameDirty = false;
  els.nameInput.value = state.userName;
  els.clock24hToggle.checked = state.use24Hour;
  els.topSitesToggle.checked = state.showTopSites;
  els.apiKeyInput.value = state.leapApiKey;
  els.settingsStatus.textContent = "";
  els.settingsDialog.showModal();
}

async function handleTopSitesToggleChange() {
  const wantsOn = els.topSitesToggle.checked;
  if (typeof chrome !== "undefined" && chrome.permissions) {
    if (wantsOn) {
      const granted = await chrome.permissions.request({ permissions: ["topSites"] });
      if (!granted) {
        els.topSitesToggle.checked = false;
        els.settingsStatus.textContent = "Chrome did not grant topSites permission.";
        return;
      }
    } else {
      await chrome.permissions.remove({ permissions: ["topSites"] }).catch(() => {});
    }
  }
  await writeStorage({ showTopSites: wantsOn });
  await renderTopSites();
  els.settingsStatus.textContent = wantsOn ? "Most visited sites enabled." : "Most visited sites hidden.";
}

async function handleSaveSettings() {
  els.settingsStatus.textContent = "";
  const patch = buildSettingsPatch({
    userName: els.nameInput.value,
    use24Hour: els.clock24hToggle.checked,
    apiKey: els.apiKeyInput.value,
    apiKeyDirty: state.apiKeyDirty,
  });

  if (state.apiKeyDirty) {
    if (patch.leapApiKey) {
      const allowed = await ensureLeapHostPermission();
      if (!allowed) {
        els.settingsStatus.textContent = "Permission for api.tryleap.ai is required to use a Leap API key.";
        return;
      }
    } else if (typeof chrome !== "undefined" && chrome.permissions) {
      await chrome.permissions.remove({ origins: ["https://api.tryleap.ai/*"] }).catch(() => {});
    }
  }

  await writeStorage(patch);
  state.apiKeyDirty = false;
  state.nameDirty = false;
  renderClockAndGreeting();
  syncGenerateUi();
  els.settingsStatus.textContent = "Settings saved locally on this device.";
}

async function handleRemoveKey() {
  state.apiKeyDirty = false;
  els.apiKeyInput.value = "";
  if (typeof chrome !== "undefined" && chrome.permissions) {
    await chrome.permissions.remove({ origins: ["https://api.tryleap.ai/*"] }).catch(() => {});
  }
  await writeStorage({ leapApiKey: "" });
  resetQuoteUi({ force: true });
  els.settingsStatus.textContent = "Leap API key removed from local storage.";
}

async function handleCheckPrice(event) {
  event.preventDefault();
  if (quoteController.isGenerating() || quoteController.hasAmbiguousRetry()) {
    syncGenerateUi();
    return;
  }
  resetQuoteUi();
  if (!state.leapApiKey) {
    els.generateStatus.textContent = "Add your Leap API key in Settings first.";
    return;
  }
  const allowed = await ensureLeapHostPermission();
  if (!allowed) {
    els.generateStatus.textContent = "Permission for api.tryleap.ai is required.";
    return;
  }

  const prompt = buildAmbientPrompt({
    customPrompt: els.customPrompt.value,
    hour: new Date().getHours(),
    weather: state.weather,
  });
  const model = els.modelSelect.value;

  els.checkPriceBtn.disabled = true;
  els.generateStatus.textContent = "Checking exact price from Leap...";
  try {
    const outcome = await quoteController.requestQuote({
      apiKey: state.leapApiKey,
      model,
      prompt,
    });
    if (outcome.stale || outcome.blocked || !outcome.quote) {
      return;
    }
    els.generateStatus.textContent = "";
    syncGenerateUi();
  } catch (err) {
    els.generateStatus.textContent = err instanceof Error ? err.message : "Could not fetch price quote.";
  } finally {
    syncGenerateUi();
  }
}

async function handleConfirmGenerate() {
  if (!quoteController.getPendingQuote() || !state.leapApiKey || quoteController.isGenerating()) return;

  els.generateStatus.textContent = "Generating wallpaper with Leap...";
  // Lock controls immediately before awaiting confirmGenerate
  els.customPrompt.disabled = true;
  els.modelSelect.disabled = true;
  els.confirmGenerateBtn.disabled = true;
  els.quoteCancelBtn.disabled = true;
  els.generateCloseBtn.disabled = true;

  try {
    const outcome = await quoteController.confirmGenerate({
      apiKey: state.leapApiKey,
    });
    if (outcome.skipped) return;
    if (outcome.ok) {
      const result = outcome.result;
      const custom = {
        id: result.id,
        title: `Custom (${result.model})`,
        prompt: result.prompt,
        src: result.imageUrl,
        isCustom: true,
        createdAt: Date.now(),
      };
      await writeStorage({ customWallpaper: custom });
      showWallpaper(custom);
      resetQuoteUi({ force: true });
      if (els.generateDialog.open) {
        els.generateDialog.close();
      }
      return;
    }

    const message = outcome.error instanceof Error ? outcome.error.message : "Generation failed.";
    if (outcome.requiresFreshQuote) {
      els.generateStatus.textContent = message;
    } else {
      els.generateStatus.textContent = `${message} Select Confirm to retry safely with the same request key, or Discard retry (a new request could charge twice if the first reached Leap).`;
    }
  } finally {
    syncGenerateUi();
  }
}

function attachStorageSync() {
  if (typeof chrome === "undefined" || !chrome.storage?.onChanged) return;
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    let greetingChanged = false;
    for (const [key, change] of Object.entries(changes)) {
      if (!(key in STORAGE_DEFAULTS)) continue;
      state[key] = change.newValue !== undefined ? change.newValue : STORAGE_DEFAULTS[key];
      if (key === "userName" || key === "use24Hour") {
        greetingChanged = true;
      } else if (key === "weather") {
        els.weatherSelect.value = state.weather;
        resetQuoteUi();
        updatePromptPreview();
      } else if (key === "showTopSites") {
        els.topSitesToggle.checked = state.showTopSites;
        void renderTopSites();
      } else if (key === "leapApiKey") {
        if (!state.apiKeyDirty) {
          els.apiKeyInput.value = state.leapApiKey;
        }
        if (!state.leapApiKey) {
          resetQuoteUi({ force: true });
        } else {
          syncGenerateUi();
        }
      } else if (key === "customWallpaper" && !state.customWallpaper) {
        const builtin = pickWallpaper(BUILTIN_WALLPAPERS, {
          hour: new Date().getHours(),
          weather: state.weather,
        });
        showWallpaper(builtin);
      }
    }
    if (greetingChanged) {
      if (!state.nameDirty) {
        els.nameInput.value = state.userName;
      }
      els.clock24hToggle.checked = state.use24Hour;
      renderClockAndGreeting();
    }
  });
}

async function init() {
  const saved = await readStorage();
  Object.assign(state, saved);
  els.weatherSelect.value = state.weather;
  attachStorageSync();

  renderClockAndGreeting();
  setInterval(renderClockAndGreeting, 1000);

  // Use a recent custom generated wallpaper (< 23 hours old) if valid; otherwise pick built-in offline wallpaper.
  const custom = state.customWallpaper;
  const customStillFresh =
    custom &&
    typeof custom.src === "string" &&
    isAllowedOutputUrl(custom.src) &&
    typeof custom.createdAt === "number" &&
    Date.now() - custom.createdAt < 23 * 60 * 60 * 1000;

  if (customStillFresh) {
    showWallpaper(custom);
  } else {
    const initial = pickWallpaper(BUILTIN_WALLPAPERS, {
      hour: new Date().getHours(),
      weather: state.weather,
    });
    showWallpaper(initial);
  }

  showQuote(pickQuote(BUILTIN_QUOTES));
  await renderTopSites();

  els.refreshBtn.addEventListener("click", cycleWallpaperAndQuote);
  els.wallpaperReset.addEventListener("click", handleResetCustomWallpaper);
  els.weatherSelect.addEventListener("change", async () => {
    await writeStorage({ weather: els.weatherSelect.value });
    // Keep the matching wallpaper for the selected mood instead of excluding the current scene.
    const matched = pickWallpaper(BUILTIN_WALLPAPERS, {
      hour: new Date().getHours(),
      weather: state.weather,
    });
    showWallpaper(matched);
    resetQuoteUi();
    updatePromptPreview();
  });

  els.generateOpenBtn.addEventListener("click", openGenerateModal);
  els.generateDialog.addEventListener("cancel", (event) => {
    // Prevent Escape from closing the dialog while a paid generation is in flight.
    if (quoteController.isGenerating()) {
      event.preventDefault();
    }
  });
  els.generateCloseBtn.addEventListener("click", () => {
    if (quoteController.isGenerating()) return;
    resetQuoteUi();
    els.generateDialog.close();
  });
  els.generateDialog.addEventListener("close", () => {
    resetQuoteUi();
  });
  els.customPrompt.addEventListener("input", () => {
    resetQuoteUi();
    updatePromptPreview();
  });
  els.modelSelect.addEventListener("change", resetQuoteUi);
  els.generateForm.addEventListener("submit", handleCheckPrice);
  els.quoteCancelBtn.addEventListener("click", () => resetQuoteUi({ force: true }));
  els.confirmGenerateBtn.addEventListener("click", handleConfirmGenerate);

  els.settingsOpenBtn.addEventListener("click", openSettingsModal);
  els.settingsCloseBtn.addEventListener("click", () => els.settingsDialog.close());
  els.nameInput.addEventListener("input", () => {
    state.nameDirty = true;
  });
  els.apiKeyInput.addEventListener("input", () => {
    state.apiKeyDirty = true;
  });
  els.topSitesToggle.addEventListener("change", handleTopSitesToggleChange);
  els.saveSettingsBtn.addEventListener("click", handleSaveSettings);
  els.removeKeyBtn.addEventListener("click", handleRemoveKey);

  // Keyboard shortcut: press R (when not typing in a field or dialog) to refresh wallpaper and quote.
  window.addEventListener("keydown", (event) => {
    if (
      event.key.toLowerCase() === "r" &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey &&
      !els.generateDialog.open &&
      !els.settingsDialog.open &&
      document.activeElement?.tagName !== "INPUT" &&
      document.activeElement?.tagName !== "TEXTAREA" &&
      document.activeElement?.tagName !== "SELECT"
    ) {
      cycleWallpaperAndQuote();
    }
  });
}

void init();
