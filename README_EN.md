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
- **Non-open-source dependency**: the `worker` reference to `@fingerprintjs/fingerprintjs` (BSL-licensed, not OSI open source) was removed.

## Notes

`server` and `worker` are front-end implementations that talk to the browser host through `chrome.send` / `cr.webUIResponse`. That host belongs to the upstream proprietary engine; this repository contains only the open-source front end. To run them fully you need your own host implementation of those interfaces.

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
