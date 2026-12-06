# claudem

[![CI](https://github.com/makeos-ai/claudem/actions/workflows/ci.yml/badge.svg)](https://github.com/makeos-ai/claudem/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@makeos-ai/claudem.svg)](https://www.npmjs.com/package/@makeos-ai/claudem)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

[English](README.md) · **简体中文**

[参与贡献](CONTRIBUTING.md) · [安全政策](SECURITY.md) · [获取支持](SUPPORT.md)

Claude Code 多配置管理 CLI。

如果你在几份 `~/.claude/settings.json` 之间来回切换——不同的中转地址、不同的 token、不同的权限集——`claudem` 把它们各自保存成一个具名配置，并用 `--settings <配置>` 启动 Claude。

```bash
claudem work          # 等价于 claude --settings ~/.claudem/work.json
claudem               # 启动默认配置
claudem config --list # 查看并管理所有配置
```

<!--
  截图 / 动图位置（README 里最值得加的一张图）：
  1. 录一段 10 秒终端录屏，覆盖 `claudem config --list` → 选择 → 编辑 → 启动
  2. 存成 docs/demo.gif（建议宽度 ≤ 1000px，体积 < 3MB）
  3. 把下面这行解除注释：
  ![demo](docs/demo.gif)
-->

## 安装

```bash
npm install -g @makeos-ai/claudem
```

需要 Node.js 22.x（至少 22.13.0）或 24+，以及可用的 `claude` CLI。

<details>
<summary>其它安装方式</summary>

**Windows（PowerShell）**

```powershell
irm https://raw.githubusercontent.com/makeos-ai/claudem/main/install.ps1 | iex
```

若提示"禁止运行脚本"，可只在本次会话放开：

```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
```

**macOS / Linux 一键安装**

```bash
curl -fsSL https://raw.githubusercontent.com/makeos-ai/claudem/main/install.sh | bash
```

安装脚本会检查 Node.js 版本、优先从 npm 安装（未发布时回退到 GitHub 源码），并在 npm 全局 bin 目录不在 `PATH` 里时询问是否写入 shell 配置。

**从 GitHub 源码安装**（需要 `git`）

```bash
npm install -g github:makeos-ai/claudem
```

**不安装，临时运行**

```bash
npx -y @makeos-ai/claudem --help
```

**升级 / 卸载**

```bash
npm install -g @makeos-ai/claudem     # 升级
npm uninstall -g @makeos-ai/claudem   # 卸载
```

> `npm install -g` 会把可执行文件链接到 npm 的全局 bin 目录。如果之后找不到 `claudem`，把该目录加进 shell 配置：
>
> ```bash
> export PATH="$(npm prefix -g)/bin:$PATH"
> ```

</details>

## 使用方法

### 列出与管理配置

```bash
claudem config --list      # 交互式列表：启动 / 设为默认 / 编辑 / 删除
claudem config --create    # 创建配置（粘贴 JSON 或引导式填写）
claudem config --edit      # 编辑：树形导航 / 修改单个字段 / 替换完整 JSON
claudem config --edit gpt  # 编辑指定配置
claudem config --delete gpt
claudem config --default gpt
```

配置文件以纯 JSON 存放在 `~/.claudem/`：

```text
~/.claudem/
├── .meta.json      # 默认配置等元数据
├── work.json
├── personal.json
└── proxy.json
```

任何可以直接传给 `claude --settings` 的 `settings.json` 都是一份合法配置。

### 用指定配置启动

```bash
claudem work                    # claude --settings ~/.claudem/work.json
claudem work --continue         # 后面的参数原样透传给 claude
claudem work -p "解释这段代码"
claudem -p "解释这段代码"        # 不写配置名：使用默认配置
claudem run work --continue     # 显式写法，配置名和子命令重名时也能用
```

### Claude Code 原生命令

Claude Code 的顶层命令会被识别并透传，不会和配置名冲突：

```bash
claudem update
claudem doctor
claudem mcp list
claudem plugin list
```

`claudem` 内置了一份常用命令表，其余命令通过解析 `claude --help` 获知（每天最多一次，缓存在 `~/.claudem/.native-cache.json`）。没被识别的新命令仍然可以用逃生口：

```bash
claudem -- mcp list
claudem -- update
```

> 如果某个配置恰好和原生命令同名，配置优先；此时用 `claudem -- update` 调用原生命令。如果配置名和 `claudem` 自己的子命令（`config`、`list`、`env`、`cache`、`run`）重名，用 `claudem run <配置名>` 启动。

### 脚本 / 非交互使用

交互式命令在检测到非 TTY 时会直接报错并给出提示，不会卡住：

```bash
claudem list --json                                   # 机器可读的配置列表
claudem config --default work                         # 不弹任何提示
claudem env                                           # 默认配置文件的路径
```

示例：把默认配置的路径交给别的工具。

```bash
claude --settings "$(claudem env)"
```

## 命令参考

```bash
claudem                             启动默认配置
claudem <配置名> [...args]          用指定配置启动 Claude
claudem <原生命令> [...args]        执行 claude 原生命令（如 update、mcp）
claudem -- <任意参数>               强制透传给 claude

claudem config --list               交互式列表
claudem config --create             创建配置
claudem config --edit [name]        编辑配置
claudem config --delete <name>      删除配置
claudem config --default [name]     设置（或交互选择）默认配置
claudem config delete <name> -y     删除时不确认

# 也支持位置参数写法：
claudem config list | create | edit <name> | delete <name> | default [name]

claudem list [--json]               纯文本 / JSON 列表
claudem env                         打印默认配置路径
claudem cache --clear               清除原生命令缓存
claudem run <配置名> [...args]      按配置名启动（不受子命令重名影响）
```

## 引导式创建

`claudem config --create` 可以逐项填写常用字段（模型、主题、权限、`env`、`includeCoAuthoredBy`）。

内置的模型和工具列表只是快捷选项，肯定会过时；不用改代码就能覆盖：

```bash
CLAUDEM_MODELS="claude-opus-5-5,my-custom-model" claudem config --create
CLAUDEM_TOOLS="Bash,Read,Grep" claudem config --create
```

选择"手动输入"则始终可以填任意模型名。

## 安全说明

配置里通常放着 `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_API_KEY`，所以 `claudem` 按敏感数据处理：

- `~/.claudem/` 以 `0700` 创建，配置文件以 `0600` 写入；老版本的 `0644` 文件会在每次运行时被收紧。
- 写入是原子的（临时文件 + rename），覆盖保存时旧内容会保留为 `<name>.json.bak`。
- 详情页会把 `env` 中键名含 `TOKEN`、`SECRET`、`API_KEY`、`PASSWORD`、`CREDENTIAL` 的值打码显示。
- 配置名只允许 `[A-Za-z0-9_-]+`，打错名字不会读写到 `~/.claudem/` 之外的文件。

`CLAUDEM_HOME` 可以覆盖存储目录（便于测试，或把工作和个人配置分开）：

```bash
CLAUDEM_HOME=~/work/.claudem claudem work
```

## 开发

```bash
npm install
npm test          # node:test
npm run lint      # eslint
npm run check     # lint + test
```

目录结构：

| 路径 | 作用 |
| --- | --- |
| `bin/claudem.js` | 入口：参数路由、commander 配置 |
| `src/store.js` | 配置存储（名称校验、原子写入、权限） |
| `src/config-cmd.js` | `config` 子命令、启动 / spawn 逻辑 |
| `src/tree-editor.js` | 交互式树形编辑器 |
| `src/guided.js` | 引导式创建 |
| `src/native.js` | Claude Code 命令识别与缓存 |
| `src/defaults.js` | 引导模式的候选项（可用环境变量覆盖） |

发布：推送 `v*` tag 会触发 `.github/workflows/publish.yml`（需要配置 `NPM_TOKEN` secret）。

## 常见问题

**`claudem: command not found`** —— npm 全局 bin 目录不在 `PATH` 中，见安装一节末尾。

**Windows 下 `claudem` 能启动但找不到 `claude`** —— 请在新开的 PowerShell 窗口里确认 `claude --version` 可用。`claudem` 不经过 shell 直接创建子进程，所以 `claude` 必须在 `PATH` 上。

**`claudem <name>` 提示配置不存在** —— 用 `claudem list --json` 确认名字；另外 `claudem` 尚未见过的新版 Claude Code 命令也会走到这个提示，此时用 `claudem -- <命令>`。

## 示例配置

```json
{
  "env": {
    "ANTHROPIC_BASE_URL": "http://127.0.0.1:8080",
    "ANTHROPIC_AUTH_TOKEN": "sk-xxx"
  },
  "permissions": {
    "allow": ["Bash", "Read", "Write", "Edit"],
    "deny": []
  },
  "model": "sonnet",
  "includeCoAuthoredBy": false
}
```

## 注意事项

- `~/.claudem/.meta.json` 保存默认配置名，不会出现在列表里；默认配置被删除后会自动失效。
- 配置名只能包含字母、数字、下划线和中划线。
- 粘贴 JSON 创建或替换时，必须是合法 JSON **对象**（`{ ... }`）。

## License

MIT © 2026 kaelthor（MakeOS），详见 [LICENSE](LICENSE)。

claudem 是非官方的社区工具，与 Anthropic 无隶属或背书关系。"Claude"、"Claude Code" 是 Anthropic 的商标。
