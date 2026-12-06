#!/usr/bin/env bash
# claudem 一键安装脚本（macOS / Linux）
#
# 用法：
#   curl -fsSL https://raw.githubusercontent.com/makeos-ai/claudem/main/install.sh | bash
#
# 脚本只做三件事：检查 Node.js、安装 claudem、确认命令可用。

set -euo pipefail

REPO_SLUG="makeos-ai/claudem"
GIT_SPEC="github:${REPO_SLUG}"
NODE_REQUIREMENT="22.13+ 或 24+"

cyan()   { printf '\033[36m%s\033[0m\n' "$*"; }
green()  { printf '\033[32m%s\033[0m\n' "$*"; }
yellow() { printf '\033[33m%s\033[0m\n' "$*"; }
red()    { printf '\033[31m%s\033[0m\n' "$*" >&2; }

cyan "==> 检查环境"

if ! command -v node >/dev/null 2>&1; then
  red "✗ 未找到 Node.js"
  echo "  请先安装 Node.js ${NODE_REQUIREMENT}：https://nodejs.org/zh-cn/download"
  echo "  或使用 nvm：https://github.com/nvm-sh/nvm"
  exit 1
fi

if ! command -v npm >/dev/null 2>&1; then
  red "✗ 未找到 npm（通常随 Node.js 一起安装）"
  exit 1
fi

if ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number); process.exit((major === 22 && minor >= 13) || major >= 24 ? 0 : 1)'; then
  red "✗ Node.js 版本不受支持：$(node -v)，需要 ${NODE_REQUIREMENT}"
  exit 1
fi

green "  Node.js $(node -v) ✓"

# 优先从 npm registry 安装；未发布或网络不通时回退到 GitHub（需要 git）
cyan "==> 选择安装源"

INSTALL_SPEC=""
if npm view @makeos-ai/claudem version >/dev/null 2>&1; then
  INSTALL_SPEC="@makeos-ai/claudem"
  green "  使用 npm registry"
else
  if ! command -v git >/dev/null 2>&1; then
    red "✗ 从 GitHub 安装需要 git，但未找到"
    echo "  请先安装 git，或等 claudem 发布到 npm 后重试"
    exit 1
  fi
  INSTALL_SPEC="$GIT_SPEC"
  green "  npm 上没有 @makeos-ai/claudem，改用 GitHub 源码：$GIT_SPEC"
fi

cyan "==> 安装 claudem"

npm_log="$(mktemp)"
if npm install -g "$INSTALL_SPEC" 2>&1 | tee "$npm_log"; then
  rm -f "$npm_log"
else
  status=${PIPESTATUS[0]}
  red "✗ 安装失败"
  if grep -qiE 'EACCES|permission denied' "$npm_log"; then
    echo "  npm 全局目录没有写权限，可以改用用户级目录："
    echo "    npm config set prefix \"\$HOME/.npm-global\""
    echo "    export PATH=\"\$HOME/.npm-global/bin:\$PATH\""
  elif grep -qi 'git' "$npm_log"; then
    echo "  这看起来与 git 有关，请确认 git 可用：git --version"
  else
    echo "  完整日志：$npm_log"
  fi
  exit "${status:-1}"
fi

hash -r 2>/dev/null || true

BIN_DIR="$(npm prefix -g)/bin"

cyan "==> 检查 PATH"

if command -v claudem >/dev/null 2>&1; then
  green "  claudem 可用：$(command -v claudem)"
else
  yellow "  npm 全局 bin 目录不在 PATH 中：$BIN_DIR"

  ADD_LINE="export PATH=\"$BIN_DIR:\$PATH\""
  RC_FILE=""
  case "${SHELL:-}" in
    */zsh)  RC_FILE="$HOME/.zshrc" ;;
    */bash) RC_FILE="$HOME/.bashrc" ;;
  esac

  # 已经写过就不再重复追加
  if [ -n "$RC_FILE" ] && [ -f "$RC_FILE" ] && grep -qF "$BIN_DIR" "$RC_FILE"; then
    yellow "  $RC_FILE 里已有该路径，重新打开终端后生效"
    RC_FILE=""
  fi

  answer=""
  if [ -n "$RC_FILE" ] && exec 3</dev/tty 2>/dev/null; then
    printf '  是否自动把 PATH 写入 %s？[y/N] ' "$RC_FILE"
    read -r answer <&3 || answer=""
    exec 3<&-
  fi

  case "$answer" in
    y|Y|yes|YES)
      {
        echo ""
        echo "# claudem"
        echo "$ADD_LINE"
      } >> "$RC_FILE"
      green "  已写入 $RC_FILE"
      echo "  重新打开终端，或执行：source \"$RC_FILE\""
      ;;
    *)
      echo "  请手动添加（把这一行加到 ~/.zshrc 或 ~/.bashrc）："
      echo "    $ADD_LINE"
      ;;
  esac
fi

cyan "==> 验证"

if command -v claudem >/dev/null 2>&1; then
  claudem --version
  green "✓ 安装完成，直接运行 claudem 即可"
else
  yellow "✓ 安装完成；当前终端还找不到 claudem，重新打开终端后再运行 claudem"
fi
