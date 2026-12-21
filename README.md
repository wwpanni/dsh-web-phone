# DSH

一个把 DeepSeek Harness Web 端装进手机的 Android 外壳 App。它本身不实现 DSH 功能，也不要求在 DSH 里安装任何插件：输入你自己的 DSH Web 地址，登录后就能在手机上使用 DSH。

## 功能

- 专属外壳：没有地址栏、前进后退工具栏等浏览器界面，打开就是 DSH 网页。
- 本地保存：地址保存在本机（SecureStore），首次打开输入地址，之后直接进入。
- 多地址：可保存局域网地址和 Lucky 反向代理等任意 HTTP/HTTPS 地址。
- 深浅色：默认跟随系统，顶部状态栏、安全区、底栏和弹窗一起切换；也可在设置里手动切换浅色 / 深色（手动切换只改 App 外壳，不强制改变 DSH 网页主题）。
- 底部常驻栏：固定占用底部布局空间，不是悬浮遮挡；只保留「调节」「设置」两个按钮，各自弹出底部卡片。
- 底栏调节：点「调节」可自行调整底栏高度（40–72dp，2dp 步进，带低/标准/高预设），实时预览并保存在本机；默认 46dp，比旧版更低。
- 设置卡片：外观（跟随系统 / 浅色 / 深色）、App 更新（检查 GitHub Releases、下载最新 APK 并调用系统安装器；发现新版本时「设置」按钮显示红点，更新入口移入设置，不影响本地地址）、DSH 连接（切换 / 添加 / 删除地址）、关于、清空本机地址本。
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
   - 「设置」：切换外观、检查 App 更新、管理 DSH 地址（添加 / 切换 / 删除）、查看版本、清空本机地址本；有新版本时按钮带红点。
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

## 签名与更新

`signing/dsh-remote.p12` 是社区构建固定签名密钥（PKCS#12，别名 `dshremote`，口令 `dshremote123`）。每次 Release 都用同一把密钥，因此后续版本可以直接覆盖安装。详见 `signing/README.md`。

如需自己分发，请替换密钥并修改 `.github/workflows/release.yml` 中的口令，或改用 GitHub Secrets。
