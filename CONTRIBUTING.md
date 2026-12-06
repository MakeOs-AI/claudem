# Contributing

Thanks for taking a look at `claudem`.

## Before you start

- Use Node.js **22.13+ (22.x) or 24+** and npm.
- For usage help, bug reports, and feature requests, see [SUPPORT.md](SUPPORT.md).
- For an unpatched security vulnerability, do not open a public Issue or PR. Follow [SECURITY.md](SECURITY.md) instead.

## Fork, branch, and pull request

1. Fork the repository and clone your fork.
2. Create a focused branch from `main`, for example `git switch -c fix/profile-path main`.
3. Make your changes and commit them with a clear message.
4. Push the branch to your fork and open a pull request against `MakeOs-AI/claudem:main`.
5. Link the relevant Issue, complete the PR template, and describe the checks you ran. Keep the PR focused and update it in response to review feedback.

## Install and verify

Install the locked dependencies and run the full local check:

```bash
npm ci
npm run check
```

`npm run check` runs ESLint and the `node:test` test suite. Add or update tests for behavior changes.

When changing CLI behavior, also run these smoke commands from the repository root:

```bash
node ./bin/claudem.js --help
node ./bin/claudem.js --version
```

For manual tests involving profiles, set `CLAUDEM_HOME` to a temporary directory so your personal profiles and credentials are not used.

## Documentation and releases

- Keep [README.md](README.md) and [README.zh-CN.md](README.zh-CN.md) in sync when user-facing commands, behavior, installation, or support links change. Update related bilingual documentation in the same PR.
- Releases are prepared and published by maintainers only. Contributors do not need to bump versions, create release tags, or publish packages.

## Credentials and security reports

Never commit or post real profile files, tokens, API keys, passwords, or other secrets. Remove sensitive values from logs and screenshots, and use placeholders in examples.

Report unpatched vulnerabilities privately through [SECURITY.md](SECURITY.md), not through public Issues or PRs.

## Licensing of contributions

By submitting a contribution (pull request, patch, or any other form), you agree that it is licensed under this project's [MIT License](LICENSE).

There is no CLA to sign. Please only submit work you have the right to license this way.

---

# 参与贡献

感谢关注 `claudem`。

## 开始之前

- 使用 Node.js **22.x（至少 22.13.0）或 24+** 以及 npm。
- 使用帮助、问题报告和功能建议请查看 [SUPPORT.md](SUPPORT.md)。
- 对于尚未修复的安全漏洞，请不要创建公开 Issue 或 PR，请按照 [SECURITY.md](SECURITY.md) 报告。

## Fork、分支与 Pull Request

1. Fork 本仓库并克隆你的 Fork。
2. 从 `main` 创建聚焦单一改动目的的分支，例如 `git switch -c fix/profile-path main`。
3. 完成改动，并使用清晰的提交信息提交。
4. 将分支推送到你的 Fork，并向 `MakeOs-AI/claudem:main` 发起 Pull Request。
5. 关联相关 Issue、填写 PR 模板并说明已执行的检查。保持 PR 聚焦，并根据评审意见更新。

## 安装与验证

安装锁定版本的依赖，并运行完整本地检查：

```bash
npm ci
npm run check
```

`npm run check` 会运行 ESLint 和 `node:test` 测试。行为发生变更时，请添加或更新测试。

修改 CLI 行为时，还请在仓库根目录运行以下 smoke 命令：

```bash
node ./bin/claudem.js --help
node ./bin/claudem.js --version
```

涉及配置文件的手动测试应将 `CLAUDEM_HOME` 设置为临时目录，避免使用个人配置和凭据。

## 文档与发布

- 用户可见的命令、行为、安装方式或支持链接发生变化时，请同步更新 [README.md](README.md) 和 [README.zh-CN.md](README.zh-CN.md)，并在同一 PR 中更新相关双语文档。
- 发布仅由维护者准备和执行。贡献者无需修改版本号、创建发布 tag 或发布软件包。

## 凭据与安全报告

切勿提交或公开真实配置文件、Token、API Key、密码或其他秘密。请清除日志和截图中的敏感值，并在示例中使用占位符。

未修复漏洞请通过 [SECURITY.md](SECURITY.md) 私密报告，不要使用公开 Issue 或 PR。

## 贡献的授权

提交贡献（Pull Request、补丁或其他任何形式）即表示你同意以本项目的 [MIT 许可证](LICENSE) 授权该贡献。

本项目不要求签署 CLA。请只提交你有权以此方式授权的代码或内容。
