<p align="center">
  <img src="assets/logo.png" alt="VB" width="120">
</p>

<p align="center">English | <a href="README.md">简体中文</a></p>

# VB

VB is an open-source fork of [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser). The upstream open UI code is kept, and the author's **proprietary host/kernel is replaced with open-source code**: `host/` is a Node.js + open-source Chromium (Chrome for Testing) host implementing the `chrome.send` / `cr.webUIResponse` bridge the UI uses. No proprietary binaries are included.

## Layout

| Dir | Purpose | License |
| --- | --- | --- |
| `server/` | Environment manager console (Vue 2 + Element UI) | MIT (`server/LICENSE`) |
| `worker/` | Fingerprint / network self-check page (Vue 3 + Element Plus) | BSD-3-Clause |
| `host/` | Open-source host: local bridge server, environment launch, fingerprint overrides, legacy data import | MIT |

## Replaced / removed proprietary parts

- **Proprietary host & kernel**: no `VirtualBrowser.exe` / `VirtualBrowser.Runtime.exe`. `host/` serves the UI locally and launches open-source Chromium (Chrome for Testing) for the console and each environment.
- **Automation examples** that depended on the closed binary (`automation/`) are deleted.
- **Closed online services**: `api.virtualbrowser.cc`, official API-key channel, update endpoints removed; production `mockjs` XHR hijack removed.
- **Branding / community assets** removed and renamed to VB.
- **Non-open-source dependency**: `@fingerprintjs/fingerprintjs` (BSL) replaced by MIT `@thumbmarkjs/thumbmarkjs`, with logging/beacons disabled.
- **IP lookup dependency**: no author API link required; `worker` defaults to the key-free `https://ipwho.is/` endpoint, and the console setting can still override it.

## Run (open-source host)

Requires Node.js 20+ and an open-source Chromium (Chrome for Testing).

```bash
cd server && npm install && NODE_OPTIONS=--openssl-legacy-provider npm run build && cd ..
cd worker && npm install && NODE_OPTIONS=--openssl-legacy-provider npm run build && cd ..
cd host && npm install && npm start
```

Place Chrome for Testing under `host/runtime/` (`runtime/chrome-win64/chrome.exe` on Windows, `runtime/chrome-linux64/chrome` on Linux) or set `VB_CHROME`.

Data defaults to `%LOCALAPPDATA%\VB` (Linux: `~/.local/share/VB`). The console is served on `127.0.0.1:17888` with a per-run token. Each environment gets an isolated Chromium profile and proxy, User-Agent, language, timezone, geolocation, screen, CPU/memory and WebGL vendor/renderer overrides applied before first navigation.

### Windows package

The GitHub Actions workflow **Build Windows release** produces `VB-win64.zip` (UIs + host + Node runtime + Chrome for Testing + installer scripts). Unzip and run `安装 VB.cmd` (install.cmd): it installs to `%LOCALAPPDATA%\Programs\VB`, creates shortcuts, and leaves any original VirtualBrowser installation and data untouched.

## Seamless replacement (data preserved)

VB installs side by side and imports original data on first launch. The original data directory is **read-only**:

1. Scans original user data locations (`%APPDATA%\VirtualBrowser`, `%LOCALAPPDATA%\VirtualBrowser`, their `User Data` subfolders, `%APPDATA%\virtual-browser`, install-dir `.user-data`):
   - **VirtualBrowser 2.4.x (verified against the 2.4.0 release runtime)**: reads `VirtualBrowser\User Data\virtual.dat` (environment list, `{"users":[...]}`) and `global.dat` (global settings, double-encoded JSON string); groups are derived from each item's `group` field; per-environment Chromium profile dirs (e.g. `User Data\1`) are copied on first launch.
   - **Older 2.3-and-earlier UI data**: reads `list`, `group`, `GlobalData` from Chromium `Local Storage/leveldb`.
   - **3.x**: uses a different private store; export environment JSON from the original app and import it in VB, or recreate manually.
2. Writes the imported `list`, `group`, `GlobalData` into host state and saves a read-only snapshot to `%LOCALAPPDATA%\VB\migration\legacy-snapshot-*.json` (auth tokens are excluded from snapshots/import).
3. Injects those keys into VB's own `localStorage` before the console bundle runs; the fork's own `vb_pre_upgrade_snapshot` logic then also saves a pre-upgrade copy restorable from the Backup page.
4. Copies matching legacy per-environment Chromium profile dirs into VB's own profile dir on first use (source untouched, lock files stripped).
5. Every import/restore still writes `vb_last_restore_backup` first and only writes keys present in the backup.

Close the original VirtualBrowser before first launching VB. If auto-detection misses a custom cache directory, run `node host/scripts/import-legacy.js --data-dir=<VB data dir> --legacy-dir=<legacy data dir>`.

## Backup & local login

Local account credentials live only in this browser's `localStorage` (salted PBKDF2 hash, `vb_local_*` keys). The Backup page supports WebDAV, OneDrive (OAuth2 PKCE), Google Drive (appDataFolder) and local JSON export/import.

See `host/README.md` for host internals, environment variables and tests.

## Acknowledgements

- [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser) (BSD-3-Clause)
- [vue-element-admin](https://github.com/PanJiaChen/vue-element-admin) (MIT)
- [Chromium / Chrome for Testing](https://www.chromium.org/)
- [ThumbmarkJS](https://github.com/thumbmarkjs/thumbmarkjs) (MIT)

## Disclaimer

For technical study and research only. Follow local laws and regulations.
