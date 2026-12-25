# Ambience — AI Wallpapers & Quotes (Manifest V3)

Replace your Chrome new tab page with calm wallpapers matched to your local time of day and weather mood, paired with curated quotes and optional custom wallpaper generation using your own [Leap API](https://www.tryleap.ai/developers?utm_source=github&utm_medium=referral&utm_campaign=ambience&utm_content=readme_hero) key.

Works **100% offline without an API key** from a built-in set of 6 Leap wallpapers and 16 quotes. No build step is required to load the extension.

<p>
  <img src="extension/assets/wallpapers/morning-clear.jpg" width="49%" alt="Swiss alpine lake morning wallpaper bundled in Ambience" />
  <img src="extension/assets/wallpapers/evening-cloudy.jpg" width="49%" alt="Basalt cliff lighthouse evening wallpaper bundled in Ambience" />
</p>

## Load locally in Chrome (no build step)

1. Clone this repository:
   ```sh
   git clone https://github.com/leap-ai/ambience.git
   ```
2. Open `chrome://extensions` in Chrome and turn on **Developer mode**.
3. Select **Load unpacked** and choose the `ambience/extension` folder.
4. Open a new tab.

## What is included

- **Works offline without a key:** Six bundled Leap wallpapers and 16 curated quotes load immediately with zero network requests.
- **Accurate local greetings and clock** (resolves [#5](https://github.com/leap-ai/ambience/issues/5)): Correct morning, afternoon, evening, and night greetings across all 24 hours, with a 12-hour or 24-hour clock toggle.
- **One-click refresh** (resolves [#4](https://github.com/leap-ai/ambience/issues/4)): Select **New wallpaper & quote** (or press `R`) to switch both without repeating the current scene or quote.
- **Time of day and weather moods** (resolves [#6](https://github.com/leap-ai/ambience/issues/6)): Match wallpapers and custom prompts to morning, afternoon, evening, or night plus `Clear`, `Sunny`, `Cloudy`, or `Rain`.
- **Optional most visited sites** (resolves [#3](https://github.com/leap-ai/ambience/issues/3)): Off by default. Turn it on in **Settings** to grant Chrome's optional `topSites` permission, or turn it off to revoke it.
- **Optional BYOK Leap generation:** Add your own key from [app.tryleap.ai/go/api](https://app.tryleap.ai/go/api?utm_source=github&utm_medium=referral&utm_campaign=ambience&utm_content=readme_key) in **Settings** to generate widescreen wallpapers with **Nano Banana 3** (`google/nano-banana-3`, ~$0.15) or **FLUX 3.1 Image** (`black-forest-labs/flux-3.1-image`, ~$0.06). Ambience always checks the exact quote first and asks for confirmation before spending credit. Failed runs cost `$0`.

## Permissions and privacy

| Permission | Type | When it is used |
| --- | --- | --- |
| `storage` | Required | Saves your name, clock format, weather mood, and optional local API key in `chrome.storage.local` (never synced). |
| `topSites` | Optional | Requested only if you turn on **Show most visited websites** in Settings. |
| `https://api.tryleap.ai/*` | Optional host | Requested only if you save your own Leap API key for custom generation. |

## Tests

Requires Node.js 20 or later (zero runtime dependencies):

```sh
npm test
```

## History and credits

Ambience was originally created in 2023 by Claudio Fuentes and Ibrahim Ahmed (starting from Michael Xieyang Liu's Chrome extension boilerplate). The original 2023 code is preserved under the [`legacy-2023`](https://github.com/leap-ai/ambience/tree/legacy-2023) git tag. This 2026 rewrite removes the retired backend (`api.ambience.page`), drops webpack/React build overhead, and runs cleanly on Manifest V3 with zero runtime dependencies.

## Links

- [Leap TypeScript SDK (`@leap-ai/sdk`)](https://github.com/leap-ai/leap-js) · [Leap Python SDK (`leap-ai`)](https://github.com/leap-ai/leap-python)
- [Leap CLI (`@leap-ai/cli`)](https://github.com/leap-ai/cli) · [Homebrew tap](https://github.com/leap-ai/homebrew-tap)
- [App Templates (Next.js studio starter)](https://github.com/leap-ai/app-templates) · [Wallpapers AI (Next.js starter)](https://github.com/leap-ai/wallpapers-ai)
- [Leap Agent Skills (Claude Code, Codex, Cursor)](https://github.com/leap-ai/skills)
- [Leap (tryleap.ai)](https://www.tryleap.ai?utm_source=github&utm_medium=referral&utm_campaign=ambience&utm_content=readme_home) · [All Leap GitHub examples](https://www.tryleap.ai/docs/examples/github?utm_source=github&utm_medium=referral&utm_campaign=ambience&utm_content=readme_examples)
- [Security policy](SECURITY.md) · [MIT License](LICENSE)
