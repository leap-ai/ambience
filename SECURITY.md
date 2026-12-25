# Security Policy

## Reporting a vulnerability

Do not open a public GitHub issue for a security vulnerability.

Use GitHub's **Report a vulnerability** button under the **Security** tab of this repository, or email `support@mail.tryleap.ai`.

## Privacy and permissions model

- **Minimum permissions on install:** Ambience requests only `storage` on install and makes zero network requests out of the box.
- **Optional `topSites`:** Requested only when you toggle **Show most visited websites** on, and revoked if you toggle it off.
- **Optional `api.tryleap.ai` host access (BYOK):** Requested only when you add your own Leap API key in Settings. The key is stored only in `chrome.storage.local` on your device (never `chrome.storage.sync`) and can be removed in one click.
- **No silent spend:** Ambience never runs background or hourly paid generations. Every Leap generation calls `POST /v1/quotes` first, displays the exact USD price, and requires your explicit confirmation.
- **Strict redirect and output checks:** Authenticated API requests use `redirect: "manual"` and refuse 3xx redirects so your API key never forwards to another host. Generated image URLs are validated against `https://api.tryleap.ai` (Leap's API origin), while the extension CSP `img-src` allows Leap's storage hosts for large-file redirects.
