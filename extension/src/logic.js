const ALLOWED_OUTPUT_ORIGIN = "https://api.tryleap.ai";

/**
 * Map local hour (0..23) to time-of-day bucket.
 */
export function getTimeOfDay(hour) {
  const normalized = ((Math.floor(hour) % 24) + 24) % 24;
  if (normalized >= 5 && normalized < 12) return "morning";
  if (normalized >= 12 && normalized < 18) return "afternoon";
  if (normalized >= 18 && normalized < 22) return "evening";
  return "night";
}

/**
 * Format local clock display in 12-hour or 24-hour style.
 */
export function formatClock(date, use24Hour = false) {
  const hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, "0");
  if (use24Hour) {
    return `${String(hours).padStart(2, "0")}:${minutes}`;
  }
  const h12 = hours % 12 || 12;
  const suffix = hours >= 12 ? "PM" : "AM";
  return `${h12}:${minutes} ${suffix}`;
}

/**
 * Format accurate local greeting for any hour (fixes Issue #5).
 */
export function formatGreeting(name, hour) {
  const bucket = getTimeOfDay(hour);
  const labels = {
    morning: "Good morning",
    afternoon: "Good afternoon",
    evening: "Good evening",
    night: "Good night",
  };
  const cleanName = typeof name === "string" ? name.trim().slice(0, 40) : "";
  return cleanName ? `${labels[bucket]}, ${cleanName}.` : `${labels[bucket]}.`;
}

/**
 * Pick a built-in wallpaper matching time of day and weather mood (Issue #6),
 * avoiding repeating the current wallpaper when cycling (Issue #4).
 */
export function pickWallpaper(
  wallpapers,
  { hour = 12, weather = "auto", excludeId = null, rng = Math.random } = {},
) {
  if (!Array.isArray(wallpapers) || wallpapers.length === 0) {
    throw new Error("At least one wallpaper is required.");
  }

  const timeOfDay = getTimeOfDay(hour);
  const hasWeather = weather && weather !== "auto";

  const exactMatches = hasWeather
    ? wallpapers.filter((w) => w.timeOfDay === timeOfDay && w.weather === weather)
    : wallpapers.filter((w) => w.timeOfDay === timeOfDay);
  const weatherMatches = hasWeather ? wallpapers.filter((w) => w.weather === weather) : [];
  const timeMatches = wallpapers.filter((w) => w.timeOfDay === timeOfDay);

  const chooseFrom = (pool) => {
    if (pool.length === 0) return null;
    const filtered = excludeId ? pool.filter((w) => w.id !== excludeId) : pool;
    const candidates = filtered.length > 0 ? filtered : pool;
    const idx = Math.floor(rng() * candidates.length) % candidates.length;
    return candidates[idx];
  };

  if (excludeId) {
    // When explicitly cycling (excludeId set), try matching pools that have another option before falling back to all wallpapers.
    for (const pool of [exactMatches, weatherMatches, timeMatches, wallpapers]) {
      const fresh = pool.filter((w) => w.id !== excludeId);
      if (fresh.length > 0) return chooseFrom(fresh);
    }
  }

  return (
    chooseFrom(exactMatches) ||
    chooseFrom(weatherMatches) ||
    chooseFrom(timeMatches) ||
    chooseFrom(wallpapers)
  );
}

/**
 * Pick a quote without repeating the current index (Issue #4).
 */
export function pickQuote(quotes, { excludeIndex = -1, rng = Math.random } = {}) {
  if (!Array.isArray(quotes) || quotes.length === 0) {
    return { index: 0, quote: { text: "", author: "" } };
  }
  if (quotes.length === 1) {
    return { index: 0, quote: quotes[0] };
  }
  const indices = [];
  for (let i = 0; i < quotes.length; i += 1) {
    if (i !== excludeIndex) indices.push(i);
  }
  const pickedIndex = indices[Math.floor(rng() * indices.length) % indices.length];
  return { index: pickedIndex, quote: quotes[pickedIndex] };
}

/**
 * Build a descriptive landscape prompt tuned to local time of day and weather mood (Issue #6).
 */
export function buildAmbientPrompt({ customPrompt = "", hour = 12, weather = "auto" } = {}) {
  const timeOfDay = getTimeOfDay(hour);
  const timeHints = {
    morning: "soft morning sun and fresh dawn light",
    afternoon: "crisp afternoon daylight and open sky",
    evening: "warm golden hour twilight and long shadows",
    night: "quiet deep night sky with calm moonlit glow",
  };
  const weatherHints = {
    auto: "",
    clear: "clear tranquil sky",
    sunny: "bright warm sunshine",
    cloudy: "soft atmospheric overcast clouds",
    rain: "gentle rainfall with reflective wet surfaces",
  };

  const subject = customPrompt
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 160);

  const base = subject || "a calm natural landscape scene";
  const weatherPart = weatherHints[weather] || "";
  return [base, timeHints[timeOfDay], weatherPart, "clean widescreen desktop wallpaper, no text"]
    .filter(Boolean)
    .join(", ");
}

/**
 * Allow only safe http/https URLs for Top Sites shortcuts.
 */
export function isSafeSiteUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

/**
 * Allow only HTTPS output URLs served from Leap's API origin.
 * Chrome may follow 302 redirects for large images using the manifest img-src CSP.
 */
export function isAllowedOutputUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.origin !== ALLOWED_OUTPUT_ORIGIN) return false;
    if (parsed.username || parsed.password) return false;
    return parsed.pathname.length > 1;
  } catch {
    return false;
  }
}

/**
 * Build a minimal storage patch when saving settings so untouched fields (such as an API key
 * removed in another tab) are never overwritten with stale values.
 */
export function buildSettingsPatch({ userName, use24Hour, apiKey, apiKeyDirty }) {
  const patch = {
    userName: typeof userName === "string" ? userName.trim().slice(0, 40) : "",
    use24Hour: Boolean(use24Hour),
  };
  if (apiKeyDirty) {
    patch.leapApiKey = typeof apiKey === "string" ? apiKey.trim() : "";
  }
  return patch;
}
