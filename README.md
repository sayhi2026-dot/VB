<p align="center">
  <img src="assets/logo.png" alt="VB" width="120">
</p>

<p align="center"><a href="README_EN.md">English</a> | 简体中文</p>

# VB

VB 是 [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser) 的开源分支（fork）。原仓库公开的 UI 代码保留，原作者分发的**闭源宿主/内核已用开源实现替换**：`host/` 是一个基于 Node.js + 开源 Chromium（Chrome for Testing）的宿主，实现了 UI 所需的 `chrome.send` / `cr.webUIResponse` 桥接。

仓库不包含任何闭源二进制；运行所需的 Chromium 与 Node 均为开源软件。

## 目录

| 目录 | 说明 | 协议 |
| --- | --- | --- |
| `server/` | 浏览器环境管理控制台（Vue 2 + Element UI） | MIT（见 `server/LICENSE`） |
| `worker/` | 指纹/网络自检页面（Vue 3 + Element Plus） | BSD-3-Clause |
| `host/` | 开源宿主：本地 HTTP 桥接、环境管理、Chromium 启动与指纹覆盖、原版数据迁移 | MIT |

根目录 `LICENSE` 为原项目 BSD-3-Clause 许可，按许可证要求保留原始版权声明。

## 已替换/剔除的闭源部分

- **闭源宿主与内核**：原 `VirtualBrowser.exe` / `VirtualBrowser.Runtime.exe` 不再使用。`host/` 用开源 Node.js 启动本机 `chrome.send` 桥接服务，并用开源 Chromium（Chrome for Testing）打开控制台与每个浏览器环境。
- **依赖闭源可执行文件的自动化示例**：原 `automation/` 已删除。
- **闭源在线服务**：原更新接口 `api.virtualbrowser.cc`、官网 API Key 渠道及相关提示已移除；关闭了生产构建中的 `mockjs` 全局 XHR 劫持。
- **品牌与社群素材**：原 Logo、二维码、QQ 群等已移除并更名为 VB。
- **非开源许可依赖**：`worker` 中原 `@fingerprintjs/fingerprintjs`（BSL）已替换为 MIT 的 `@thumbmarkjs/thumbmarkjs`，并关闭其日志/上报请求。
- **IP 查询依赖**：不再要求作者提供的 API 链接；未配置时 `worker` 使用免费开放的 `https://ipwho.is/`，控制台中的设置仍可改回自定义链接。

## 安装与运行（开源宿主）

需要 Node.js 20+ 和一个开源 Chromium（推荐 Chrome for Testing）。

```bash
# 1. 构建 UI（产物在 server/dist/server 与 worker/dist/worker）
cd server && npm install && NODE_OPTIONS=--openssl-legacy-provider npm run build && cd ..
cd worker && npm install && NODE_OPTIONS=--openssl-legacy-provider npm run build && cd ..

# 2. 安装宿主依赖并启动
cd host && npm install && npm start
```

`host` 的 `runtime/` 下应放置 Chrome for Testing：Windows 为 `runtime/chrome-win64/chrome.exe`，Linux 为 `runtime/chrome-linux64/chrome`；也可用环境变量 `VB_CHROME` 指定浏览器路径。

- 程序数据默认在 `%LOCALAPPDATA%\VB`（Linux 为 `~/.local/share/VB`），包含 `state.json`、环境浏览器配置目录与迁移快照；`state.json` 采用原子写入并保留 `.bak`。
- 控制台界面默认由 `http://127.0.0.1:17888/` 提供（仅监听本机回环，带每次启动随机 token）。
- 环境浏览器使用独立的 Chromium 用户目录（`profiles/env-<id>`），启动时应用代理、User-Agent、语言、时区、时区/地理位置、屏幕分辨率、CPU/内存、WebGL 厂商/渲染器覆盖；代理账号密码通过 CDP 认证处理。

### Windows 安装包

仓库的 GitHub Actions「Build Windows release」会生成 `VB-win64.zip`（包含 UI、宿主、Node 运行时、Chrome for Testing 与安装脚本）。解压后双击 `安装 VB.cmd`：

- 安装到 `%LOCALAPPDATA%\Programs\VB`，创建桌面/开始菜单快捷方式，不触碰原版 VirtualBrowser 的安装目录与数据。
- 程序数据在 `%LOCALAPPDATA%\VB`，卸载默认保留。
- 首次启动自动导入原版数据（见下）。

也可在本地用同样步骤构建：`cd host && npm install`，将两份 UI 复制到 `host/ui/server`、`host/ui/worker`，把 Chrome for Testing 放到 `host/runtime/chrome-win64`、`node.exe` 放到 `host/runtime/node.exe`，再双击 `host/windows/install.cmd`。

## 无缝替换原版本（数据不丢）

VB 与原版并存安装，首次启动时由宿主自动完成迁移，**对原版数据只读，不改写、不删除**：

1. **发现原版数据**：自动扫描原版用户数据目录（`%APPDATA%\VirtualBrowser`、`%LOCALAPPDATA%\VirtualBrowser`、其 `User Data` 子目录、`%APPDATA%\virtual-browser` 以及原版安装目录下的 `.user-data`）：
   - **原版 2.4.x（已实测 2.4.0 发布版）**：读取 `VirtualBrowser\User Data\virtual.dat`（环境列表，格式为 `{"users":[...]}`）和 `global.dat`（全局设置，双层 JSON 字符串）；分组由各环境的 `group` 字段自动生成。环境浏览器配置目录按 id 匹配（如 `User Data\1`）后首次启动时复制。
   - **更早的 2.3 及之前界面数据**：读取 Chromium `Local Storage/leveldb` 中的 `list`、`group`、`GlobalData`。
   - **原版 3.x**：使用不同的私有存储，请在原版中导出环境 JSON 后在 VB「浏览器列表 → 导入」，或手工重建。
2. **读取并快照**：把识别到的 `list`、`group`、`GlobalData` 写入宿主状态，并另存一份 `%LOCALAPPDATA%\VB\migration\legacy-snapshot-*.json`（原目录保持原样、只读；认证 token 类键不入快照、不导入）。
3. **注入控制台**：首次打开控制台时，在应用脚本执行前把这些键写入 VB 自己的 `localStorage`；随后 fork 自带的 `vb_pre_upgrade_snapshot` 逻辑会再保存一份升级前快照，可在「备份与恢复」页一键恢复。
4. **环境浏览器数据**：按环境 id 匹配原版 Chromium 配置目录（如 `1`、`env-1`、`profile-1` 等），首次启动该环境时**复制**到 VB 自己的配置目录再使用（复制前自动剔除锁文件，源目录不变）。
5. 之后任何导入/恢复仍会先写入 `vb_last_restore_backup` 再覆盖，只写入备份中存在的键，不删除其他键。

> 建议首次启动 VB 前关闭原版 VirtualBrowser。若未自动检测到（例如自定义了缓存目录），可用 `node host/scripts/import-legacy.js --data-dir=<VB数据目录> --legacy-dir=<原版数据目录>` 手动导入。

## 本地登录

- 首次启动时在登录页设置本机管理员用户名和密码；凭据以加盐哈希保存在本机浏览器 `localStorage`，不连接任何作者服务器或第三方登录服务。
- 不修改原版本使用的数据键（`list`、`group`、`GlobalData` 等），本地登录使用独立的 `vb_local_*` 键。
- 可在「备份与恢复」页面修改本地密码。

## 数据备份与恢复

「备份与恢复」页面支持 WebDAV、OneDrive（OAuth2 PKCE）、Google Drive（appDataFolder）与本地 JSON 导入/导出；备份不包含本地登录凭据与云服务令牌，所有请求只发往用户自己配置的备份服务。

## 宿主实现说明

`host/` 实现了前端使用的全部原生接口：`getBrowserList`、`setBrowserList`、`deleteBrowser`、`getGlobalData`、`setGlobalData`、`getRuningBrowser`、`getBrowserVersion`、`launchBrowser`、`closeBrowser`、`checkProxy`、`setIpGeo` 以及宿主信息 `hostInfo`。控制台与 worker 页面通过 `/api/chrome-send` 与宿主通信；运行状态通过 SSE 推送。详见 `host/README.md`。

### 开发

```bash
cd server && npm install && npm run dev     # 控制台开发
cd worker && npm install && npm run dev     # worker 开发
cd host && npm install && npm test          # 宿主端到端测试（需要 Chromium）
```

## 致谢

- [Virtual-Browser/VirtualBrowser](https://github.com/Virtual-Browser/VirtualBrowser)（BSD-3-Clause）
- [vue-element-admin](https://github.com/PanJiaChen/vue-element-admin)（MIT）
- [Chromium / Chrome for Testing](https://www.chromium.org/)
- [ThumbmarkJS](https://github.com/thumbmarkjs/thumbmarkjs)（MIT）

## 免责声明

本项目仅供技术交流、学习与研究使用。请遵守当地法律法规，不得用于违法用途。
