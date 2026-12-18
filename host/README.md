# VB open-source host

`host/` replaces the proprietary VirtualBrowser runtime with open-source
components:

- a local Node.js HTTP server (bound to `127.0.0.1`) that serves the built
  `server` control UI and `worker` page, and implements the `chrome.send`
  bridge the UI expects;
- an open-source Chromium binary (Chrome for Testing) launched for the control
  UI and for every browser environment.

## Run

```bash
cd host
npm install
npm start            # uses ../server/dist/server and ../worker/dist/worker
```

Environment variables:

| Variable | Meaning |
| --- | --- |
| `VB_DATA_DIR` | Data directory (default `%LOCALAPPDATA%\VB` / `~/.local/share/VB`) |
| `VB_PORT` | Local port (default `17888`; origin is tied to it) |
| `VB_CHROME` | Chromium executable path |
| `VB_SERVER_DIST`, `VB_WORKER_DIST` | Override UI dist directories |
| `VB_LEGACY_DIR` | Extra original-VirtualBrowser data directory to scan |
| `VB_NO_UI=1` | Start the server only (tests/headless) |
| `VB_UI_TOKEN` | Fixed UI token (tests only) |

CLI flags: `--data-dir`, `--legacy-dir`, `--port`, `--no-ui`, `--import-legacy`.

## Data safety

- `state.json` is written atomically (temp file + fsync + rename) with one
  rolling `.bak`.
- Legacy VirtualBrowser data is only ever read. Since Chromium holds a LOCK on
  its LevelDB while running, the LevelDB directory is copied to a temp folder
  inside our data dir before reading.
- Imported values are snapshotted to `migration/legacy-snapshot-*.json`; a
  bootstrap payload is injected once before the UI bundle and removed after the
  UI acknowledges it.
- Legacy per-environment Chromium profiles are copied (never moved) into our
  own `profiles/env-<id>` on first use, excluding lock/singleton files.
- Legacy credentials/tokens (`Admin-Token`, `*token*`, `*session*`, `vb_local*`)
  are excluded from snapshots and bootstrap exports.

## Fingerprint overrides

When launching an environment the host applies overrides through Chromium
command-line flags and CDP before the first navigation:

- proxy (`--proxy-server`, proxy auth via `Fetch.authRequired`), User-Agent,
  Accept-Language, locale, timezone;
- geolocation (`Emulation.setGeolocationOverride`);
- screen size, hardwareConcurrency, deviceMemory, WebGL vendor/renderer,
  `navigator.webdriver=false`, languages and platform via an injected document
  script (`Page.addScriptToEvaluateOnNewDocument`);
- new tabs/popups are wired with `Target.setAutoAttach` so the same overrides
  apply before their first script runs.

## Tests

```bash
VB_CHROME=/path/to/chrome npm test
```

The suite builds a real legacy LevelDB fixture, checks read-only import,
snapshots, bridge responses, restart persistence, UI bootstrap in Chromium,
worker bridge context, and a real headless Chromium launch verifying the
overrides.
