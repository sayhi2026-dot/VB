<p align="center">
  <img src="assets/logo.png" alt="VB" width="120">
</p>

<p align="center">English | <a href="README.md">简体中文</a></p>

# VB

VB is an open-source fork of [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser). It keeps **only the implementation code covered by the upstream open-source licenses** and contains no proprietary components.

## Open-source parts kept

| Directory | Description | License |
| --- | --- | --- |
| `server/` | Browser-profile control panel (Vue 2 + Element UI, based on vue-element-admin) | MIT (see `server/LICENSE`) |
| `worker/` | Fingerprint/network self-check page (Vue 3 + Element Plus) | BSD-3-Clause |

The root `LICENSE` is the upstream BSD-3-Clause license; the original copyright notice is retained as required.

## Proprietary parts removed

- **Closed-source Chromium engine and installers**: upstream `VirtualBrowser.exe` / `Chrome-bin` binaries and their download links are not part of this repository and are not provided by this fork.
- **Automation demos tied to the proprietary executable**: the upstream `automation/` directory (Playwright launching `VirtualBrowser.exe` and calling the closed host API on port 9000) was removed.
- **Closed online services**: the update-check endpoint `api.virtualbrowser.cc`, the official-site API-key channel, and related prompts were removed.
- **Brand and community assets**: upstream logo, official-site/community QR codes, QQ group references were removed; the project is renamed VB.
- **Non-open-source dependency**: `@fingerprintjs/fingerprintjs` (BSL-licensed, not OSI open source) in `worker` was replaced with the MIT-licensed `@thumbmarkjs/thumbmarkjs`, with logging/beacon requests disabled.

## Notes

`server` and `worker` are front-end implementations that talk to the browser host through `chrome.send` / `cr.webUIResponse`. That host belongs to the upstream proprietary engine; this repository contains only the open-source front end. To run them fully you need your own host implementation of those interfaces.

## Local login

- On first launch, set a local administrator username and password on the login page. Credentials are stored as a salted hash in this browser's `localStorage`; no author server or third-party login service is contacted.
- Original data keys (`list`, `group`, `GlobalData`, etc.) are not modified; local auth uses separate `vb_local_*` keys.
- The password can be changed in the Backup & Restore page.

## Backup and restore

The Backup & Restore page supports:

- **WebDAV**: URL, username, password (Basic Auth); reads/writes `vb-backup.json` directly.
- **OneDrive**: Azure application client ID, OAuth2 PKCE, stored in the app folder (`Files.ReadWrite.AppFolder`).
- **Google Drive**: OAuth client ID, Google Identity Services, stored in the hidden `appDataFolder`.
- **Local JSON file**: export/import complete backups.

Backups include profile lists, groups, global settings and other local data (including native lists/global data readable through `chrome.send`). Local credentials and cloud tokens are excluded. Automatic backup interval is configurable. Requests go only to the backup service you configure.

## Seamless upgrade from upstream

1. Data keys and `chrome.send` interfaces are unchanged, so existing profiles, groups and global settings are read without migration.
2. On first VB launch, existing data is copied to `vb_pre_upgrade_snapshot`; restore it from the Backup page with one click.
3. Before every import/restore, current data is saved to `vb_last_restore_backup` as a rollback snapshot; restore only writes keys present in the backup and never deletes other keys.
4. `worker` only replaces the fingerprint-hash dependency with an MIT implementation; storage structures such as `GlobalData` are unchanged.

> Export a JSON backup from the old version before upgrading. This fork never auto-syncs upstream; open-source changes are merged only on explicit request and closed-source parts are always reimplemented with open source.

### Development

```bash
cd server
npm install
npm run dev
```

```bash
cd worker
npm install
npm run dev
```

The server enables local mock data by default in `NODE_ENV=production`, so the UI can be previewed standalone.

## Acknowledgments

- [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser) (BSD-3-Clause)
- [vue-element-admin](https://github.com/PanJiaChen/vue-element-admin) (MIT)
- [Chromium](https://www.chromium.org/)

## Disclaimer

This project is provided for technical exchange, learning, and research only. Use it lawfully and responsibly.
