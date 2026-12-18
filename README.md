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
- **非开源许可依赖**：`worker` 中原有的 `@fingerprintjs/fingerprintjs`（BSL 许可，非 OSI 开源）已替换为 MIT 许可的 `@thumbmarkjs/thumbmarkjs`，并关闭其日志/上报网络请求。

## 说明

`server` 与 `worker` 是通过 `chrome.send` / `cr.webUIResponse` 与浏览器宿主通信的前端实现。该桥接宿主属于原项目的闭源内核，本仓库只包含开源前端代码；如需完整运行，需要自行提供实现这些接口的宿主环境。

## 本地登录

- 首次启动时在登录页设置本机管理员用户名和密码；凭据以加盐哈希保存在本机浏览器 `localStorage`，不连接任何作者服务器或第三方登录服务。
- 不修改原版本使用的数据键（`list`、`group`、`GlobalData` 等），本地登录使用独立的 `vb_local_*` 键。
- 可在「备份与恢复」页面修改本地密码。

## 数据备份与恢复

「备份与恢复」页面支持：

- **WebDAV**：填写地址、用户名、密码（Basic Auth），直接读写 `vb-backup.json`。
- **OneDrive**：填写 Azure 应用客户端 ID，使用 OAuth2 PKCE 登录并写入应用专属目录（`Files.ReadWrite.AppFolder`）。
- **Google Drive**：填写 OAuth 客户端 ID，使用 Google Identity Services 授权并写入隐藏的 `appDataFolder`。
- **本地 JSON 文件**：导出/导入完整备份。

备份内容包含浏览器环境列表、分组、全局设置等本机数据（含通过 `chrome.send` 可读取的原生列表/全局数据），不包含本地登录凭据和云服务令牌。支持自动备份间隔设置。所有请求只发往用户自己配置的备份服务。

## 无缝替换原版本

从原项目升级到 VB 时：

1. 数据键和 `chrome.send` 接口保持不变，原环境的浏览器配置、分组与全局设置无需迁移即可读取。
2. 首次启动 VB 会自动把原数据另存一份到 `vb_pre_upgrade_snapshot`，可在「备份与恢复」页一键恢复。
3. 任何导入/恢复操作前，会先把当前数据保存到 `vb_last_restore_backup` 作为回滚快照；恢复只写入备份中存在的键，不删除其他键。
4. `worker` 仅把指纹哈希的第三方依赖换成 MIT 实现，原有 `GlobalData` 等存储结构不变。

> 建议升级前先在旧版本中导出一份 JSON 备份。本仓库不会自动同步上游更新，只有收到明确请求时才合并开源部分。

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
