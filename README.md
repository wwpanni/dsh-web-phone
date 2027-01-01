# DSH Web Phone

把 **DeepSeek Harness Web 端**装进手机和 Windows 桌面的外壳 App。它本身不实现 DSH 功能，也不需要在 DSH 里安装任何插件：输入你自己的 DSH Web 地址（局域网、公网或 Lucky 等反向代理），登录后就能在手机或 Windows 上使用 DSH。

**Android + Windows 桌面外壳 · 无浏览器地址栏 · 多 DSH 地址 · 自动登录 · 返回键与手势适配 · 应用内更新**

![DSH Web Phone 界面概览](docs/mockups/00-overview.png)

> 效果图由 `scripts/render-mockups.py` 生成，用于展示当前 UI 设计，实际界面以安装的 APK 为准。

## 功能

### 连接你的 DSH

不用任何插件，也没有浏览器地址栏、前进后退工具栏。首次打开填写 DSH Web 地址即可，例如反向代理 `https://dsh.example.com` 或局域网 `http://192.168.0.100:13080`。

| 深色界面 | 浅色界面 |
| --- | --- |
| ![首页深色](docs/mockups/01-home-dark.png) | ![首页浅色](docs/mockups/02-home-light.png) |

- **多地址**：保存多个 DSH 连接（局域网 / 公网 / 反向代理，任意 HTTP/HTTPS），在「登录管理 → DSH 连接」里切换、添加或删除。
- **自动登录**：可把当前 DSH 地址的登录密码 / 登录令牌（以及可选账号）加密保存在本机安全存储（SecureStore），只在 DSH 登录过期跳转到登录页时自动填写并提交；同一凭证每个页面会话只自动尝试一次，密码错误会停止重试并提示，修改或清除密码后重置。
- **看似原生**：进入页面没有转场动画，状态栏、安全区、底栏、弹窗均为 App 主题。

![DSH 连接](docs/mockups/06-connect-sheet-dark.png)

### 登录管理

从底部「菜单」进入「登录管理」，集中管理连接与登录状态：

- **DSH 连接**：切换、添加、删除已保存地址。
- **自动登录密码**：已保存的密码仅在本机，可随时更新或清除。
- **关于**：显示 App 版本。
- **退出登录**：清除当前 DSH 地址的登录 Cookie 与本机保存的自动登录密码，并重新加载回登录页；已保存的地址不会删除。

![登录管理](docs/mockups/05-login-management-dark.png)

### 底部栏与菜单

底部常驻栏固定占用布局空间（不悬浮遮挡内容），只有两个按钮：

- **刷新**：重新加载当前 DSH 页面，保留登录状态与地址，并尽量恢复刷新前的页面层级（设置弹窗、插件详情、定时任务详情、全局面板）与当前会话；恢复完成前不会闪出新会话框；恢复失败会快速撤除遮罩，不会黑屏。
- **菜单**：打开菜单卡片，包含「登录管理」「外观设置」「更新」「下载记录」「底部栏高度调节」「访问电脑版」六个入口；有新版本时菜单按钮带红点。
- **底部栏高度调节**：40–72dp 可调（2dp 步进），带低 / 标准 / 高预设，实时预览并保存在本机，默认 46dp。

![菜单](docs/mockups/03-menu-sheet-dark.png)

### 外观设置

「菜单 → 外观设置」提供 **跟随系统 / 浅色 / 深色** 三种外观模式。深浅色只作用于 App 外壳（状态栏、安全区、底栏、弹窗），不会强制改变 DSH 网页自身主题。选择「跟随系统」时随手机深浅色自动切换。

![外观设置](docs/mockups/04-appearance-sheet-light.png)

### 启动、返回键与手势

- **启动体验**：原生启动屏按系统深浅色显示（浅色 `#FFFFFF` / 深色 `#151517`，与 DSH 页面底色一致），并保持到主题与地址加载完成、主界面真正布局后再隐藏；状态栏透明并由 App 主题接管，不再出现白屏或主题翻色。
- **启动自动新会话**：每次冷启动后，在 DSH 页面加载完成且「新建会话」按钮可用时自动点击一次；同一次启动内刷新或切换电脑版不会重复新建。
- **返回键**：先处理 App 弹窗（更新 / 外观 / 登录管理 → 菜单，连接 → 登录管理，添加地址 → 连接），再处理 DSH 网页内层级：关闭网页对话框 / 弹出菜单 / 会话抽屉，右侧面板标签页逐级关闭，插件与定时任务详情返回列表；全局页面根页返回时打开会话侧边栏，侧边栏打开时再按一次返回收起并选择当前会话回到首页；网页无层级可退时才执行 WebView 历史后退；页面到底时提示「再按一次退出应用」，2 秒内再按一次才退出。
- **侧边栏手势**：仅在会话首页（侧边栏关闭、无弹窗 / 无全局面板 / 无右侧面板）生效，可在屏幕任意位置向右滑动打开会话侧边栏；输入框、文字选中、横向可滚动容器（代码块、表格等）和多指触摸时不触发。
- **输入法适配**：软键盘弹出时页面收缩而不是被遮挡，弹窗和底栏自动让位，输入框和发送按钮保持可见。
- **外链处理**：电话、短信、邮件等链接交给系统应用打开。

### 运行完成通知

- DSH 会话运行结束后，Android 端发系统通知（首次会请求通知权限），Windows 端发系统通知；成功和失败用不同标题（「DSH 运行完成」/「DSH 运行失败」）。
- 正在查看该会话页面时不提醒（页面可见且聚焦，DSH 会自动标记已读）；切到别的会话、窗口最小化或 App 退到后台时会提醒。
- 只由本机外壳检测 DSH 网页状态并本地通知，不修改 DSH 服务端；子代理会话不提醒。
- 后台能力受系统限制：Android 锁屏、长时间后台或系统回收进程后可能收不到通知。

### 访问电脑版

「菜单 → 访问电脑版」开启后，WebView 切换为桌面 Chrome UA，并把视口设为 1024px 宽（整页缩放适配、可双指缩放），DSH 显示三栏桌面布局；关闭后恢复手机 UA 与手机视口。开关状态保存在本机，切换时重新加载页面。

### 应用内更新与下载记录

- **更新入口**在「菜单 → 更新」：检查 GitHub Releases，发现新版本时完整展示 Release Notes，可点「下载更新」走 GitHub 直连，或点「国内源下载」经加速线路下载；显示进度与当前线路，支持「暂停下载 / 继续下载」（断点续传）和「取消下载」，关闭弹窗也会取消未完成下载；下载完成确认后调用系统安装器；发现新版本时底栏菜单按钮显示红点；更新不会清除已保存的地址。
- **下载记录**（「菜单 → 下载记录」）：列出 DSH 网页里下载的文件（系统 DownloadManager 下载及网页生成的 blob/data 文件），包含文件名、大小、时间、状态与进度条，进行中自动刷新；下载完成后会弹出「下载成功：文件名」提示；点击已完成项可打开文件，可单条删除或清空全部记录。由本地 Expo 模块 `modules/dsh-downloads`（Android DownloadManager）提供查询 / 打开 / 删除。

![更新弹窗](docs/mockups/07-update-sheet-light.png)

### Windows 桌面版

同一仓库还提供 Windows 桌面端（Electron，源码在 `desktop/`），支持 Windows 10/11 x64：

![Windows 桌面版界面示意](docs/mockups/10-desktop-connected-light.png)

> 该图为桌面外壳的布局示意（顶部菜单栏 + 下方网页区域）；实际使用时下方区域由你的 DSH Web 页面渲染，即真实的 DSH 插件、会话与工作区布局。

- **两种版本**：安装版 `dsh-web-phone-latest-setup.exe` 和免安装便携版 `dsh-web-phone-latest-portable.exe`；便携版双击即可运行，设置与登录状态同样保存在本机。
- **顶部菜单栏**：参考 DSH 桌面端布局，保留「应用」，把「编辑」替换为「刷新」。
- **「应用」菜单**：集成手机端菜单——关于 DSH Web Phone、登录管理（Ctrl+,）、外观设置（跟随系统 / 浅色 / 深色）、检查更新、下载记录；另外保留开发者工具（Ctrl+Shift+I）和退出。
- **连接与自动登录**：与手机端一样支持多个 DSH 地址、切换/添加/删除连接、自动登录密码（账号可选）和退出登录；密码只保存在本机（Windows 上使用系统凭据加密）。
- **刷新**：点击顶部「刷新」、F5 或 Ctrl+R 重新加载当前 DSH 页面。
- **下载记录**：在 DSH 网页中下载的文件会自动保存到系统「下载」文件夹（重名自动追加序号），下载完成后会提示「下载成功」（窗口不在前台时发送 Windows 系统通知），并记录在下载记录中；可打开文件、在文件夹中显示、删除记录或清空记录。
- **应用内更新**：检查 GitHub Releases；发现新版本时「应用」按钮带红点，可走 GitHub 直连或国内源下载，显示进度与线路，支持取消；下载完成后校验 SHA-256 并启动安装程序。
- **外观与窗口**：深浅色只作用于桌面外壳，不会强制改变 DSH 网页自身主题；记住上次的窗口大小/位置。
- 手机端专属的「底部栏高度调节」「访问电脑版」在桌面版中没有对应功能，因此桌面菜单里没有放入这两项。
- 安装包目前没有代码签名，首次运行 Windows 可能提示「未知发布者」，选择「仍要运行」即可。

![Windows 桌面版首次连接](docs/mockups/11-desktop-setup-light.png)

![Windows 桌面版登录管理](docs/mockups/12-desktop-login-manager-light.png)

## 下载

最新 APK：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest.apk>

校验文件：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest.apk.sha256>

Windows 安装版：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest-setup.exe>

校验文件：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest-setup.exe.sha256>

Windows 便携版：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest-portable.exe>

校验文件：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest-portable.exe.sha256>

## 使用

### Android

1. 安装 APK（首次安装可能需要在系统设置里允许「安装未知应用」）。
2. 首次打开输入 DSH Web 地址，例如 `https://dsh.example.com`（HTTPS 默认 443 端口）或局域网 `http://192.168.0.100:13080`；可按需填写名称和登录密码 / 登录令牌，点击「保存并连接」。
3. 在网页中正常登录 DeepSeek Harness。
4. 底部常驻栏：
   - 「刷新」：重新加载当前 DSH 页面，并尽量回到刷新前的页面层级。
   - 「菜单」：打开菜单卡片，进入登录管理、外观设置、更新、下载记录、底部栏高度调节、访问电脑版。
5. 在「菜单 → 登录管理」里可切换 DSH 地址、保存或修改自动登录密码、退出登录。

### Windows 桌面版

1. 下载并运行 `dsh-web-phone-latest-setup.exe`，按安装向导完成安装；或直接下载 `dsh-web-phone-latest-portable.exe`，双击免安装运行。
2. 首次打开填写 DSH Web 地址（例如 `https://dsh.example.com` 或局域网 `http://192.168.0.100:13080`），可选填写名称和登录密码 / 登录令牌，点击「保存并连接」。
3. 在下方 DSH 页面中正常使用；顶部「刷新」或 F5 / Ctrl+R 可重新加载页面。
4. 顶部「应用 → 登录管理」可切换连接、保存/清除自动登录密码或退出登录。
5. 顶部「应用 → 外观设置」切换跟随系统 / 浅色 / 深色；「应用 → 检查更新」检查并安装新版本。

## 截图

| 菜单 | 外观设置 | 登录管理 | DSH 连接 | 更新 |
| --- | --- | --- | --- | --- |
| ![菜单](docs/mockups/03-menu-sheet-dark.png) | ![外观设置](docs/mockups/04-appearance-sheet-light.png) | ![登录管理](docs/mockups/05-login-management-dark.png) | ![DSH 连接](docs/mockups/06-connect-sheet-dark.png) | ![更新](docs/mockups/07-update-sheet-light.png) |

## 开发

需要 Node 20+ 与 JDK 17。

```bash
npm install
npm run typecheck
npx expo export --platform android
npx expo prebuild --platform android --clean
```

- 图标：`assets/icon.png`（1024×1024 圆角图标）与 `assets/adaptive-icon.png`（自适应图标前景）由 `assets/icon-source.jpg` 缩放生成（白底 `#FFFFFF`）。
- 效果图：`docs/mockups/`，由 `python3 scripts/render-mockups.py` 生成（需要 Pillow 与 `NotoSansSC.ttf` 字体），仅作 UI 参考。
- 本地 Expo 模块：`modules/dsh-downloads`（下载记录查询 / 打开 / 删除）与 `modules/dsh-session`（清除 DSH 登录 Cookie），通过 `app.json` 的 `expo.autolinking.nativeModulesDir` 自动链接。
- 发布说明：`CHANGELOG.md` 从 v1.3.1 起记录每个版本的中文更新内容，Release workflow 会按 tag 提取对应小节作为 GitHub Release 正文。

桌面端（Electron）需要 Node 22+：

```bash
cd desktop
npm install
npm start
npm test
npm run dist:win
```

- `desktop/src/`：主进程、预加载脚本、本机配置存储、登录自动填写、更新与下载记录。
- `desktop/shell/`：桌面外壳界面（顶部菜单栏与登录管理 / 更新 / 下载记录 / 关于弹窗）。
- `desktop/shell/styles.css` 与 `desktop/shell/app.js` 为无框架实现；`desktop/assets/icon.ico` 用于 Windows 安装包与窗口图标。
- `desktop/electron-builder.yml` 配置 NSIS 安装版与 portable 便携版；`npm run dist:win` 在 Windows 上同时构建两者（非 Windows 上构建 NSIS 安装版需要 Wine）。GitHub Actions 会在同一个 tag 发布 APK、`dsh-web-phone-latest-setup.exe` 与 `dsh-web-phone-latest-portable.exe`。

## 签名与更新

APK 签名密钥从 v1.3.14 起不再保存在仓库中，改为通过 GitHub Actions Secrets 提供（`SIGNING_KEYSTORE_BASE64`、`SIGNING_STORE_PASSWORD`、`SIGNING_KEY_ALIAS`、`SIGNING_KEY_PASSWORD`），详见 `signing/README.md`。

由于签名更换，v1.3.13 及更早版本无法直接覆盖安装 v1.3.14 及后续版本，请先卸载旧版（会清除 App 本机的地址与自动登录密码）后再安装新版。

## 特别说明

本 App 仅提供 DSH Web 端的移动端与 Windows 桌面端外壳及原生交互增强，不包含、不修改 DSH 服务端代码；请使用你自己的 DSH 服务地址并遵守相关使用条款。
