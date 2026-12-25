# Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
# Installs the Errand native messaging host for Chrome-based browsers on Windows (experimental).
# Safe to re-run (e.g. after updating Node or Claude Code).
#
#   powershell -ExecutionPolicy Bypass -File install.ps1               use your Claude Code login (subscription); API keys in the env are ignored
#   powershell -ExecutionPolicy Bypass -File install.ps1 -UseApiKey    let Claude Code use ANTHROPIC_API_KEY from the environment instead
param([switch]$UseApiKey)
$ErrorActionPreference = 'Stop'

$Dir = Split-Path -Parent $MyInvocation.MyCommand.Path
$HostDir = Join-Path $Dir 'host'
$Name = 'dev.errand.host'
# The unpacked extension in this repo, and the Chrome Web Store build.
$ExtIds = @('hppflfijmbcajkpdjimalpcmnijhghhh', 'deigpcgihnbcpbgojfgoekdionmmnmpb')

function Fail($text) { Write-Host "ERROR: $text"; exit 1 }
# Windows PowerShell's own UTF-8 writes a byte order mark, which JSON readers refuse.
function Write-Text($path, $text) { [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding $false)) }

$nodeCmd = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $nodeCmd) { Fail 'node not found (Node 18+ required): https://nodejs.org' }
$Node = $nodeCmd.Source
if ([int](& $Node -p "process.versions.node.split('.')[0]") -lt 18) { Fail "Node 18 or newer is required (found $(& $Node --version))." }

# Claude Code: a program (claude.exe, the native install) or an npm script (claude.cmd). The bridge can't start a .cmd
# safely with the arguments it passes, so for npm it runs the package's script with node itself.
# Never an older Claude Desktop's Claude.exe in WindowsApps: it takes the name "claude" on some computers but isn't Claude Code.
$found = @(Get-Command claude -CommandType Application -All -ErrorAction SilentlyContinue | Where-Object { $_.Source -notlike '*\WindowsApps\*' })
$exe = $found | Where-Object { $_.Source -like '*.exe' } | Select-Object -First 1
$ClaudeArgs = @()
if ($exe) {
  $Claude = $exe.Source
  $ClaudeDir = Split-Path $Claude
} else {
  $cmd = $found | Where-Object { $_.Source -like '*.cmd' } | Select-Object -First 1
  if (-not $cmd) { Fail "claude not found. Install Claude Code (https://claude.com/claude-code) and log in by running 'claude' once." }
  $ClaudeDir = Split-Path $cmd.Source
  $pkg = Join-Path $ClaudeDir 'node_modules\@anthropic-ai\claude-code'
  $cli = Join-Path $pkg 'cli.js'
  $inner = Get-ChildItem -Path $pkg -Filter 'claude.exe' -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if (Test-Path $cli) { $Claude = $Node; $ClaudeArgs = @($cli) }
  elseif ($inner) { $Claude = $inner.FullName }
  else { Fail "found $($cmd.Source) but not the program behind it. Install Claude Code with its own installer (https://claude.com/claude-code) and run this again." }
}

$config = [ordered]@{
  node       = $Node
  claude     = $Claude
  claudeArgs = $ClaudeArgs
  path       = "$(Split-Path $Node);$ClaudeDir"
  useApiKey  = [bool]$UseApiKey
}
Write-Text (Join-Path $HostDir 'config.json') (ConvertTo-Json $config)

# Chrome starts this file. chcp: so that a folder name with non-English letters is read correctly.
$Launcher = Join-Path $HostDir 'run-host.bat'
Write-Text $Launcher "@echo off`r`nchcp 65001 >nul`r`n`"$Node`" `"$(Join-Path $HostDir 'host.js')`" %*`r`n"

$ManifestPath = Join-Path $HostDir "$Name.json"
$manifest = [ordered]@{
  name            = $Name
  description     = 'Errand bridge to Claude Code'
  path            = $Launcher
  type            = 'stdio'
  allowed_origins = @($ExtIds | ForEach-Object { "chrome-extension://$_/" })
}
Write-Text $ManifestPath (ConvertTo-Json $manifest)

# On Windows a browser finds the host through the registry (current user; no administrator rights needed).
$browsers = [ordered]@{
  'Google\Chrome'               = 'Chrome'
  'Microsoft\Edge'              = 'Edge'
  'BraveSoftware\Brave-Browser' = 'Brave'
  'Chromium'                    = 'Chromium'
}
foreach ($b in $browsers.Keys) {
  if ($b -ne 'Google\Chrome' -and -not (Test-Path "HKCU:\Software\$b")) { continue }
  New-Item -Path "HKCU:\Software\$b\NativeMessagingHosts\$Name" -Value $ManifestPath -Force | Out-Null
  Write-Host "OK $($browsers[$b])"
}

$version = try { (& $Claude @ClaudeArgs --version 2>$null) } catch { '?' }
Write-Host ''
Write-Host 'Bridge installed (Windows support is experimental).'
Write-Host "  node:   $Node"
Write-Host "  claude: $Claude $ClaudeArgs ($version)"
Write-Host "  auth:   $(if ($UseApiKey) { 'ANTHROPIC_API_KEY from environment' } else { 'Claude Code login' })"
Write-Host ''
if (Test-Path (Join-Path $Dir 'extension')) {
  Write-Host "Next: chrome://extensions -> Developer mode -> Load unpacked -> $(Join-Path $Dir 'extension')"
} else {
  Write-Host 'Next: the Errand setup page and panel in Chrome notice the bridge by themselves (open the panel with the toolbar icon).'
}
