# 签名密钥说明

从 v1.3.14 起，APK 签名密钥不再保存在仓库中，而是通过 GitHub Actions 的 Secrets 提供：

| Secret 名称 | 内容 |
| --- | --- |
| `SIGNING_KEYSTORE_BASE64` | PKCS#12 密钥文件的 Base64（单行） |
| `SIGNING_STORE_PASSWORD` | 密钥库口令 |
| `SIGNING_KEY_ALIAS` | 密钥别名 |
| `SIGNING_KEY_PASSWORD` | 密钥口令 |

- `.github/workflows/release.yml` 会在构建时把 `SIGNING_KEYSTORE_BASE64` 解码到临时文件，用它对每个 Release APK 签名。
- 密钥库与口令只保存在本机受保护的文件中（`signing/.secrets/`，已被 `.gitignore` 忽略），**不要提交到仓库**。
- **签名更换影响**：v1.3.13 及更早版本的 APK 由旧密钥签名，无法直接覆盖安装由新密钥签名的 v1.3.14 及后续版本；Android 会提示签名不一致，需要先卸载旧版（会清除 App 本机数据，包括已保存的 DSH 地址与自动登录密码），再安装新版。
- 旧签名密钥曾公开在仓库历史中，不能继续使用；所有新版本必须使用新的、未公开的密钥。
- 如怀疑密钥泄露，请在 GitHub 仓库 `Settings → Secrets and variables → Actions` 中更新上述 Secrets，并在本机重新生成密钥库。

## 自己分发时

1. 在本机生成新的密钥库（`keytool` 或 `openssl` 均可），不要把密钥或口令提交到仓库；
2. 按上面的名称在 GitHub 仓库配置四个 Actions Secrets；
3. 确认 `.github/workflows/release.yml` 的签名步骤仍读取这些 Secrets；
4. 首次使用新密钥的版本需要提示用户卸载旧版后重新安装。
