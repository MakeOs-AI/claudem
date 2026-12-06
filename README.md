# claudem

[![CI](https://github.com/makeos-ai/claudem/actions/workflows/ci.yml/badge.svg)](https://github.com/makeos-ai/claudem/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/@makeos-ai/claudem.svg)](https://www.npmjs.com/package/@makeos-ai/claudem)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

**English** · [简体中文](README.zh-CN.md)

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [Support](SUPPORT.md)

Manage multiple Claude Code settings profiles and launch Claude with any of them.

If you switch between `~/.claude/settings.json` variants — a proxy endpoint, a different auth token, a stricter permission set — `claudem` keeps each one as a named profile and starts Claude with `--settings <profile>`.

```bash
claudem work          # claude --settings ~/.claudem/work.json
claudem               # launch the default profile
claudem config --list # inspect and edit profiles
```

<!--
  截图 / 动图位置（README 里最值得加的一张图）：
  1. 录一段 10 秒终端录屏，覆盖 `claudem config --list` → 选择 → 编辑 → 启动
  2. 存成 docs/demo.gif（建议宽度 ≤ 1000px，体积 < 3MB）
  3. 把下面这行解除注释：
  ![demo](docs/demo.gif)
-->

## Install

```bash
npm install -g @makeos-ai/claudem
```

Requires Node.js 22.13+ (22.x) or 24+, and a working `claude` CLI.

<details>
<summary>Other install methods</summary>

**Windows (PowerShell)**

```powershell
irm https://raw.githubusercontent.com/makeos-ai/claudem/main/install.ps1 | iex
```

**macOS / Linux one-liner**

```bash
curl -fsSL https://raw.githubusercontent.com/makeos-ai/claudem/main/install.sh | bash
```

The install scripts check your Node.js version, install from npm (falling back to GitHub when the package is not published), and offer to add the npm global bin directory to your shell profile if it is missing from `PATH`.

**From source / GitHub** (requires `git`)

```bash
npm install -g github:makeos-ai/claudem
```

**Without installing**

```bash
npx -y @makeos-ai/claudem --help
```

**Upgrade / uninstall**

```bash
npm install -g @makeos-ai/claudem     # upgrade
npm uninstall -g @makeos-ai/claudem   # remove
```

> `npm install -g` links the executable into npm's global bin directory. If `claudem` is not found afterwards, add it to your shell profile:
>
> ```bash
> export PATH="$(npm prefix -g)/bin:$PATH"
> ```

</details>

## Usage

### List and manage profiles

```bash
claudem config --list      # interactive list: launch / set default / edit / delete
claudem config --create    # create a profile (paste JSON or guided)
claudem config --edit      # edit: tree navigation / single field / replace JSON
claudem config --edit gpt  # edit a specific profile
claudem config --delete gpt
claudem config --default gpt
```

Profiles are stored as plain JSON in `~/.claudem/`:

```text
~/.claudem/
├── .meta.json      # default profile and other metadata
├── work.json
├── personal.json
└── proxy.json
```

Any `settings.json` you would pass to `claude --settings` is a valid profile.

### Launch with a profile

```bash
claudem work                    # claude --settings ~/.claudem/work.json
claudem work --continue         # extra args are passed through to claude
claudem work -p "explain this"
claudem -p "explain this"       # no profile name: use the default profile
claudem run work --continue     # explicit form, also works if the name collides with a subcommand
```

### Claude Code's own commands

Top-level Claude Code commands are detected and passed through, so they never collide with profile names:

```bash
claudem update
claudem doctor
claudem mcp list
claudem plugin list
```

`claudem` keeps a short static list of the most common commands and otherwise parses `claude --help` once a day (cached in `~/.claudem/.native-cache.json`). Anything it does not recognize still works via the escape hatch:

```bash
claudem -- mcp list
claudem -- update
```

> If a profile happens to share a name with a native command, the profile wins. Use `claudem -- update` to reach the native command. If a profile shares a name with a `claudem` subcommand (`config`, `list`, `env`, `cache`, `run`), start it with `claudem run <name>`.

### Scripting

Interactive commands detect a non-TTY and refuse with a hint instead of hanging.

```bash
claudem list --json                                   # machine-readable profile list
claudem config --default work                         # no prompts
claudem env                                           # path of the default settings file
```

Example: print the settings path for the default profile and hand it to another tool.

```bash
claude --settings "$(claudem env)"
```

## Command reference

```bash
claudem                              launch the default profile
claudem <profile> [...args]          launch Claude with <profile>
claudem <native-command> [...args]   run a Claude Code command (e.g. update, mcp)
claudem -- <any args>                force pass-through to claude

claudem config --list                interactive list
claudem config --create              create a profile
claudem config --edit [name]         edit a profile
claudem config --delete <name>       delete a profile
claudem config --default [name]      set (or pick) the default profile
claudem config delete <name> -y      delete without confirmation

# positional forms are accepted too:
claudem config list | create | edit <name> | delete <name> | default [name]

claudem list [--json]                plain-text / JSON list
claudem env                          print the default profile path
claudem cache --clear                clear the native-command cache
claudem run <profile> [...args]      launch a profile by name (no subcommand ambiguity)
```

## Guided creation

`claudem config --create` can walk you through the common fields (model, theme, permissions, `env`, `includeCoAuthoredBy`).

The built-in model and tool lists are only shortcuts and will age; override them without touching the code:

```bash
CLAUDEM_MODELS="claude-opus-5-5,my-custom-model" claudem config --create
CLAUDEM_TOOLS="Bash,Read,Grep" claudem config --create
```

Choosing **manual input** always lets you type any model name.

## Security notes

Profiles usually hold `ANTHROPIC_AUTH_TOKEN` / `ANTHROPIC_API_KEY`, so `claudem` treats them as secrets:

- `~/.claudem/` is created with mode `0700`, profile files with `0600`. Existing files are tightened on every run.
- Writes are atomic (temp file + rename), and the previous content is kept as `<name>.json.bak` on overwrite.
- The detail view masks values of `env` keys containing `TOKEN`, `SECRET`, `API_KEY`, `PASSWORD`, or `CREDENTIAL`.
- Profile names are validated against `[A-Za-z0-9_-]+`, so a typo cannot read or delete files outside `~/.claudem/`.

`CLAUDEM_HOME` overrides the storage directory (useful for tests or for keeping work and personal profiles apart):

```bash
CLAUDEM_HOME=~/work/.claudem claudem work
```

## Development

```bash
npm install
npm test          # node:test
npm run lint      # eslint
npm run check     # lint + test
```

Layout:

| Path | Purpose |
| --- | --- |
| `bin/claudem.js` | entry point, argument routing, commander setup |
| `src/store.js` | profile storage (validation, atomic writes, permissions) |
| `src/config-cmd.js` | `config` subcommand, launch/spawn logic |
| `src/tree-editor.js` | interactive tree editor |
| `src/guided.js` | guided profile creation |
| `src/native.js` | Claude Code command detection and cache |
| `src/defaults.js` | guided-mode candidate lists (env-overridable) |

Releases: push a `v*` tag to run `.github/workflows/publish.yml` (requires an `NPM_TOKEN` secret).

## Troubleshooting

**`claudem: command not found`** — npm's global bin directory is not on `PATH`; see the note under Install.

**Windows: `claudem` starts but `claude` cannot be found** — make sure `claude` resolves in a *new* PowerShell window (`claude --version`). `claudem` runs it without a shell, so it must be on `PATH`.

**`claudem <name>` says the profile does not exist** — check `claudem list --json`. Claude Code commands that `claudem` has not seen yet also land here; use `claudem -- <command>`.

## License

MIT © 2026 kaelthor (MakeOS). See [LICENSE](LICENSE).

claudem is an unofficial community tool. It is not affiliated with, or endorsed by, Anthropic. "Claude" and "Claude Code" are trademarks of Anthropic.
