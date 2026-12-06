# claudem 一键安装脚本（Windows PowerShell）
#
# 用法（PowerShell）：
#   irm https://raw.githubusercontent.com/makeos-ai/claudem/main/install.ps1 | iex
#
# 若提示"禁止运行脚本"，可只在本次会话放开：
#   Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass

$ErrorActionPreference = "Stop"
$GitSpec = "github:makeos-ai/claudem"
$NodeRequirement = "22.13+ 或 24+"

function Write-Step($msg) { Write-Host "==> $msg" -ForegroundColor Cyan }
function Write-Ok($msg)   { Write-Host "  $msg" -ForegroundColor Green }

Write-Step "检查环境"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Write-Host "✗ 未找到 Node.js" -ForegroundColor Red
    Write-Host "  请先安装 Node.js $NodeRequirement：https://nodejs.org/zh-cn/download"
    exit 1
}

if (-not (Get-Command npm -ErrorAction SilentlyContinue)) {
    Write-Host "✗ 未找到 npm（通常随 Node.js 一起安装）" -ForegroundColor Red
    exit 1
}

$nodeVersion = node -p "process.version"
$nodeSupported = node -p "const [major, minor] = process.versions.node.split('.').map(Number); (major === 22 && minor >= 13) || major >= 24"
if ($nodeSupported -ne "true") {
    Write-Host "✗ Node.js 版本不受支持：$nodeVersion，需要 $NodeRequirement" -ForegroundColor Red
    exit 1
}

Write-Ok "Node.js $nodeVersion"

Write-Step "选择安装源"

$installSpec = $null
npm view @makeos-ai/claudem version 2>$null | Out-Null
if ($LASTEXITCODE -eq 0) {
    $installSpec = "@makeos-ai/claudem"
    Write-Ok "使用 npm registry"
} else {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
        Write-Host "✗ 从 GitHub 安装需要 git，但未找到" -ForegroundColor Red
        Write-Host "  请先安装 git：https://git-scm.com/download/win"
        exit 1
    }
    $installSpec = $GitSpec
    Write-Ok "npm 上没有 @makeos-ai/claudem，改用 GitHub 源码：$GitSpec"
}

Write-Step "安装 claudem"

npm install -g $installSpec
if ($LASTEXITCODE -ne 0) {
    Write-Host "✗ 安装失败" -ForegroundColor Red
    Write-Host "  请确认 npm 全局目录可写：npm prefix -g"
    exit 1
}

Write-Step "验证"

# 重新读取 PATH，新装的命令可能还没进当前进程的环境
$env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" +
            [System.Environment]::GetEnvironmentVariable("Path", "User")

if (-not (Get-Command claudem -ErrorAction SilentlyContinue)) {
    Write-Host "✓ 安装完成；当前终端还找不到 claudem，重新打开终端后再运行 claudem" -ForegroundColor Yellow
    Write-Host "  如果仍然找不到，请确认 npm 全局 bin 目录已在 PATH 中："
    Write-Host "    npm prefix -g"
    exit 0
}

claudem --version
Write-Host "✓ 安装完成，直接运行 claudem 即可" -ForegroundColor Green
