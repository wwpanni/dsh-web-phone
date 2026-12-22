# DSH

一个把 DeepSeek Harness Web 端装进手机的 Android 外壳 App。它本身不实现 DSH 功能，也不要求在 DSH 里安装任何插件：输入你自己的 DSH Web 地址，登录后就能在手机上使用 DSH。

## 功能

- 专属外壳：没有地址栏、前进后退工具栏等浏览器界面，打开就是 DSH 网页。
- 本地保存：地址保存在本机（SecureStore），首次打开输入地址，之后直接进入。
- 多地址：可保存局域网地址和 Lucky 反向代理等任意 HTTP/HTTPS 地址。
- 深浅色：默认跟随系统，顶部状态栏、安全区、底栏和弹窗一起切换；也可在设置里手动切换浅色 / 深色（手动切换只改 App 外壳，不强制改变 DSH 网页主题）。
- 底部常驻栏：固定占用底部布局空间，不是悬浮遮挡；只保留「调节」「菜单」两个按钮（菜单按钮为三条横杠 ☰），各自弹出底部卡片。
- 底栏调节：点「调节」可自行调整底栏高度（40–72dp，2dp 步进，带低/标准/高预设），实时预览并保存在本机；默认 46dp，比旧版更低。
- 菜单卡片：点右下角三条横杠打开，内含「设置」「更新」「下载记录」「访问电脑版」四个入口。
- 访问电脑版：菜单里打开开关后，WebView 切换为桌面 Chrome UA 并把视口宽度设为 1024px（整页缩放适配、可双指缩放），DSH 显示三栏桌面布局（已弃用 react-native-webview 不支持的宽视口属性，改用 viewport meta 自动按屏幕宽度缩放）；关闭后恢复手机 UA 与手机视口；开关状态保存在本机，切换时会重新加载页面。
- 返回键：Android 返回键不再直接退出——先处理 App 弹窗（更新/设置/下载记录 → 菜单，连接 → 设置，添加地址 → 连接，最外层 → 主界面）；弹窗都关闭后处理 DSH 网页内层级：关闭网页内的对话框 / 弹出菜单 / 会话抽屉，右侧面板里的文件预览等标签页逐级关闭标签返回上一级（关闭最后一个标签或位于「开始」页时收起右侧面板），插件详情返回列表、插件列表返回会话页，定时任务详情返回列表，其它全局页面（设置、插件、定时任务等）逐级回到当前会话页；关闭时自动移除按钮焦点，不再弹出「打开侧边栏」气泡提示。网页无层级可退时才执行 WebView 历史后退；页面已到底时第一次按返回提示「再按一次退出应用」，2 秒内再按一次才退出。
- 侧边栏手势：在会话主界面从离左边缘 24~80dp 的区域向右滑动（水平距离 ≥80dp、600ms 内）可打开会话侧边栏（模拟点击左上角侧边栏按钮）；侧边栏打开时向左滑动可关闭。遇到弹窗、全局面板、右侧面板或输入框 / 文字选中时不触发，避免和页面滚动、文本选择、系统返回手势冲突。
- 设置卡片：外观（跟随系统 / 浅色 / 深色）、DSH 连接（切换 / 添加 / 删除地址）、关于、清空本机地址本。
- 自动登录：设置卡片里可保存当前 DSH 地址的登录密码 / 登录令牌（以及可选账号），只加密保存在本机安全存储，不会上传云端；当 DSH 登录过期跳转到登录页时自动填写并提交登录，登录成功后回到 DSH。可随时更新或清除。
- 更新入口：位于菜单卡片里，检查 GitHub Releases；点击下载后显示下载进度条，下载完成弹出「是否立即更新」确认，再调用系统安装器；发现新版本时底栏菜单按钮显示红点，更新不会清除已保存的地址。
- 下载记录：DSH 网页里下载文件时（WebView 交给系统下载管理器的下载，以及网页生成的 blob/data 文件），会在设置 →「下载记录」里按网页下载记录样式列出来：文件名、大小、时间、下载状态与进度条，进行中自动刷新；点击已完成项可打开文件，可单条删除或清空全部记录。
- 本地原生模块：`modules/dsh-downloads` 是 Expo 本地模块（通过 `app.json` 的 `expo.autolinking.nativeModulesDir` 自动链接），用 Android DownloadManager 查询本 App 的下载记录并提供打开/删除。
- 输入法适配：软键盘弹出时页面收缩而不是被遮挡，弹窗和底栏自动让位，DSH 输入框和发送按钮保持可见。
- 外链处理：电话、短信、邮件等链接交给系统应用打开。
- 应用名与图标：App 名为 `DSH`，图标使用 `assets/icon-source.jpg` 中的鲸鱼图案。

## 下载

最新 APK：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest.apk>

校验文件：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest.apk.sha256>

## 使用

1. 安装 APK。
2. 首次打开输入 DSH Web 地址，例如 `https://your-domain`（HTTPS 默认 443 端口）或局域网 `http://192.168.1.10:13080`，点击「保存并连接」。
3. 在网页中正常登录 DeepSeek Harness。
4. 底部常驻栏按钮：
   - 「调节」：调整底栏高度，可预览效果并自动保存。
   - 「菜单」：打开菜单卡片，内含「设置」「更新」「下载记录」「访问电脑版」四个入口；有新版本时菜单按钮带红点。
   - 设置卡片中可切换外观、管理 DSH 地址、设置自动登录密码、查看版本、清空本机地址本。
5. 应用内更新首次安装时若系统提示，请允许本应用安装未知应用。

## 开发

需要 Node 20+ 与 JDK 17。

```bash
npm install
npm run typecheck
npx expo export --platform android
npx expo prebuild --platform android --clean
```

图标生成方式：`assets/icon.png` 为 1024×1024 圆角图标，`assets/adaptive-icon.png` 为自适应图标前景，由 `assets/icon-source.jpg` 缩放生成（白底 `#FFFFFF`）。

效果图：`docs/mockups/`（由 `scripts/render-mockups.py` 生成，仅供参考）。

本地原生模块：`modules/dsh-downloads`（下载记录查询/打开/删除），已在 `app.json` 配置 autolinking。

## 签名与更新

`signing/dsh-remote.p12` 是社区构建固定签名密钥（PKCS#12，别名 `dshremote`，口令 `dshremote123`）。每次 Release 都用同一把密钥，因此后续版本可以直接覆盖安装。详见 `signing/README.md`。

如需自己分发，请替换密钥并修改 `.github/workflows/release.yml` 中的口令，或改用 GitHub Secrets。
