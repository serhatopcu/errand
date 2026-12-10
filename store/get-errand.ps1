# Errand bridge installer for Windows (experimental), served at https://aientegre.com/errand/install.ps1
#   irm https://aientegre.com/errand/install.ps1 | iex
# Downloads the bridge to %USERPROFILE%\.errand\app and registers it with Chrome-based browsers.
# Safe to re-run; it updates the bridge in place. (No "exit" here: it would close the window this runs in.)
& {
  $ErrorActionPreference = 'Stop'
  $url = if ($env:ERRAND_BRIDGE_URL) { $env:ERRAND_BRIDGE_URL } else { 'https://aientegre.com/errand/errand-bridge.tar.gz' }
  $root = Join-Path $HOME '.errand'
  $dest = Join-Path $root 'app'
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Host 'ERROR: Node.js 18+ is required: https://nodejs.org'; return }
  if (-not (Get-Command claude -ErrorAction SilentlyContinue)) { Write-Host "ERROR: Claude Code is required: https://claude.com/claude-code (then run 'claude' once to log in)."; return }
  if (-not (Get-Command tar -ErrorAction SilentlyContinue)) { Write-Host 'ERROR: tar not found (it comes with Windows 10 version 1803 and later).'; return }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('errand-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path (Join-Path $tmp 'x') -Force | Out-Null
  try {
    Write-Host 'Downloading the Errand bridge...'
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile (Join-Path $tmp 'bridge.tar.gz')
    tar -xzf (Join-Path $tmp 'bridge.tar.gz') -C (Join-Path $tmp 'x')
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $tmp 'x\errand\host\host.js'))) { Write-Host 'ERROR: the download looks wrong; nothing was changed.'; return }

    New-Item -ItemType Directory -Path $root -Force | Out-Null
    if (Test-Path "$dest.old") { Remove-Item -Recurse -Force "$dest.old" }
    if (Test-Path $dest) {
      try { Move-Item $dest "$dest.old" }
      catch { Write-Host 'ERROR: the installed bridge is in use. Close Chrome completely and run this again.'; return }
    }
    Move-Item (Join-Path $tmp 'x\errand') $dest
    if (Test-Path "$dest.old") { Remove-Item -Recurse -Force "$dest.old" -ErrorAction SilentlyContinue }
    Write-Host "Bridge $(Get-Content (Join-Path $dest 'VERSION')) in $dest"
    # Its own process: this computer's script policy applies to files, and this one was just downloaded by the user's command.
    powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dest 'install.ps1')
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
}
