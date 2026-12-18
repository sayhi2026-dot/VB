<p align="center">
  <img src="assets/logo.png" alt="VB" width="120">
</p>

<p align="center"><a href="README_EN.md">English</a> | 简体中文</p>

# VB

VB 是 [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser) 的开源分支（fork），**只保留原仓库中开源协议覆盖的实现代码**，不包含任何闭源组件。

## 保留的开源部分

| 目录 | 说明 | 协议 |
| --- | --- | --- |
| `server/` | 浏览器环境管理控制台（Vue 2 + Element UI，基于 vue-element-admin） | MIT（见 `server/LICENSE`） |
| `worker/` | 指纹/网络自检页面（Vue 3 + Element Plus） | BSD-3-Clause |

根目录 `LICENSE` 为原项目 BSD-3-Clause 许可，按许可证要求保留原始版权声明。

## 已剔除的闭源部分

- **闭源 Chromium 内核与安装包**：原项目分发的 `VirtualBrowser.exe` / `Chrome-bin` 二进制及其下载入口不在本仓库中，本分支也不提供。
- **依赖闭源可执行文件的自动化示例**：原 `automation/` 目录（Playwright 启动 `VirtualBrowser.exe`、调用闭源宿主 9000 端口的 API）已删除。
- **闭源在线服务**：原更新检查接口 `api.virtualbrowser.cc`、官网 API Key 渠道及相关提示已移除。
- **品牌与社群素材**：原项目 Logo、官网/社群二维码、QQ 群号等已移除并更名为 VB。
- **非开源许可依赖**：`worker` 中对 `@fingerprintjs/fingerprintjs`（BSL 许可，非 OSI 开源）的引用已移除。

## 说明

`server` 与 `worker` 是通过 `chrome.send` / `cr.webUIResponse` 与浏览器宿主通信的前端实现。该桥接宿主属于原项目的闭源内核，本仓库只包含开源前端代码；如需完整运行，需要自行提供实现这些接口的宿主环境。

### 开发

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

服务器部分在 `NODE_ENV=production` 时默认启用本地 mock 数据，可独立预览界面。

## 致谢

- [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser)（BSD-3-Clause）
- [vue-element-admin](https://github.com/PanJiaChen/vue-element-admin)（MIT）
- [Chromium](https://www.chromium.org/)

## 免责声明

本项目仅供技术交流、学习与研究使用。请遵守当地法律法规，不得用于违法用途。
