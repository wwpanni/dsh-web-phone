# DSH Web 手机版

一个把 DeepSeek Harness Web 端装进手机的 Android 外壳 App。它本身不实现 DSH 功能，也不要求在 DSH 里安装任何插件：你输入自己的 DSH Web 地址，登录后就是一个内置浏览器。

## 功能

- 内置浏览器：打开你的 DSH Web 地址，支持局域网和 Lucky 反向代理等任意可访问的 HTTP/HTTPS 地址。
- 多站点：保存多个地址，在「站点」里快速切换。
- 前进 / 后退 / 刷新：底部工具栏操作网页；安卓实体返回键优先回退网页。
- 外链处理：电话、短信、邮件等链接交给系统应用打开。
- 应用内更新：设置页检查 GitHub Releases，下载最新 APK 并调用系统安装器；不清除本地地址。
- 本地保存：地址保存在设备本地（SecureStore），首次打开需要手动输入地址，没有默认密码或扫码配对。
- 版本与清空：设置页显示版本，可一键清空本机地址本。

## 下载

最新 APK：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest.apk>

校验文件：<https://github.com/wwpanni/dsh-web-phone/releases/latest/download/dsh-web-phone-latest.apk.sha256>

## 使用

1. 安装 APK。
2. 首次打开输入 DSH Web 地址，例如 `https://your-domain`（HTTPS 默认 443 端口）或局域网 `http://192.168.1.10:13080`。
3. 在网页中正常登录 DeepSeek Harness 即可。
4. 页面加载完成后地址栏和工具栏会自动隐藏，只保留网页内容，看起来像原生 App，顶部不会随页面拖动而跳动。
5. 需要切换地址或调用浏览器工具时，点右下角的 `⋯` 悬浮按钮即可显示/收起工具栏。
6. 检查 App 更新：进入 DSH 网页的设置页，点击“检查 App 更新”；首次安装时若系统提示，请允许本应用安装未知应用。

## 开发

需要 Node 20+ 与 JDK 17。

```bash
npm install
npm run typecheck
npx expo export --platform android
npx expo prebuild --platform android --clean
```

应用图标由 `scripts/generate-icon.mjs` 生成，源文件是 `assets/icon.png`。

## 签名与更新

`signing/dsh-remote.p12` 是社区构建固定签名密钥（PKCS#12，别名 `dshremote`，口令 `dshremote123`）。每次 Release 都用同一把密钥，因此后续版本可以直接覆盖安装。详见 `signing/README.md`。

如需自己分发，请替换密钥并修改 `.github/workflows/release.yml` 中的口令，或改用 GitHub Secrets。
