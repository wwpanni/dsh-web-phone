# 签名密钥说明

`dsh-remote.p12` 是本仓库的社区构建签名密钥（PKCS#12，别名 `dshremote`，口令 `dshremote123`，有效期至 2036 年）。

- `.github/workflows/release.yml` 用它对每个 Release APK 签名。它固定在仓库里，**每次构建使用同一把密钥**，因此同一条发布线上的新版本可以直接覆盖安装。
- 这把密钥是公开的，只用于社区构建的便利性，**不要用于正式或敏感分发场景**。
- 如果你要自己分发，请：
  1. 生成自己的密钥库；
  2. 替换 `signing/dsh-remote.p12`；
  3. 修改 `.github/workflows/release.yml` 中的口令；更安全的方式是把 keystore 和口令改成 GitHub Secrets，并从仓库中删除这里的文件。
