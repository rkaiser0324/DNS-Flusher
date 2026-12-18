# CLAUDE.md

Chrome extension (Manifest V3) that flushes Chrome's DNS cache and socket pools, removes AWS load balancer cookies (`AWSELB`, `AWSELBCORS`, `AWSALB`, `AWSALBCORS`), and reloads the tab with one click or `Ctrl+Shift+F`. It also overlays response info (IP, `X-Instance`, `X-PHP-Version`, `X-Proxycache`) on the page.

## Layout

- `background.js`: service worker. Handles the action click and keyboard command, cookie removal, tab reload, and header capture via `webRequest`. Injects the overlay with `chrome.scripting.executeScript`.
- `offscreen.html` / `offscreen.js`: hidden offscreen document that makes the actual `chrome.benchmarking` calls.
- `options.html` / `options.js`: options page. Shows a warning if `chrome.benchmarking` is unavailable.
- `css/`: Bulma, plus `style.css` for the overlay.

No build step, no dependencies, no tests. Plain JS.

## chrome.benchmarking (important)

- It is not a documented extension API. Chrome adds it to page contexts only when launched with `--enable-net-benchmarking`. In current Chromium it lives in `chrome/renderer/benchmarking_bindings.cc` and exposes `clearCache`, `clearHostResolverCache`, `clearPredictorCache` and `closeConnections`.
- Never call it from the service worker. Doing so crashed the worker in testing. All calls go through the offscreen document: the service worker sends `{target: "offscreen", action: "flush"}` and gets back `{success, error?}`.
- The flush must happen before the tab reload, so the reload uses fresh DNS on a new connection.
- If the flush fails, the extension opens the options page, which explains the flag.

## Development

- Load unpacked from `chrome://extensions` (Developer mode), with Chrome launched with `--enable-net-benchmarking`. See README.md for per-OS launch instructions.
- To debug, use the "service worker" link on the extension card for background logs. To check a flush worked, look at `chrome://net-internals/#dns`.
- Bump `version` in `manifest.json` for releases. The `*.zip` files in the repo root are local release packages and stay uncommitted.
- Commit messages use conventional prefixes (`feat:`, `fix:`, `doc:`).
