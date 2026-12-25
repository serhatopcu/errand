# Errand installer for Windows (experimental), served at https://aientegre.com/errand/install.ps1
#   irm https://aientegre.com/errand/install.ps1 | iex
# Written for people who have never used PowerShell: every step says in plain words what it does (Turkish when Windows
# is in Turkish, English otherwise). Safe to re-run; that is also how to update.
#   1. Node.js 18+ runs Errand's helper. If there is none, the official build from nodejs.org goes into
#      %USERPROFILE%\.errand\node, for Errand only (nothing else on the computer changes).
#   2. Claude Code. If it is missing: Anthropic's official installer (https://claude.ai/install.ps1), in its own process.
#   3. The helper ("bridge"): downloaded to %USERPROFILE%\.errand\app and registered with Chrome-based browsers (install.ps1).
#   4. If Claude Code isn't logged in: in a PowerShell window, `claude auth login` opens the sign-in page; anywhere else
#      (an AI assistant, CI) one sentence says how. The helper is already installed by then.
# For tests: ERRAND_BRIDGE_URL, ERRAND_CLAUDE_INSTALLER, ERRAND_NODE_DIST (URLs, file:/// works), ERRAND_LANG (tr|en),
# ERRAND_NO_LOGIN=1 (never start the sign-in).
# Plain ASCII on purpose (Windows PowerShell reads a file without a byte order mark as ANSI): the Turkish text is written
# with \u escapes and decoded by Say. (No "exit" here: it would close the window this runs in.)
& {
  $ErrorActionPreference = 'Stop'
  $ProgressPreference = 'SilentlyContinue' # Windows PowerShell downloads many times slower while it draws a progress bar
  $url = if ($env:ERRAND_BRIDGE_URL) { $env:ERRAND_BRIDGE_URL } else { 'https://aientegre.com/errand/errand-bridge.tar.gz' }
  $claudeInstaller = if ($env:ERRAND_CLAUDE_INSTALLER) { $env:ERRAND_CLAUDE_INSTALLER } else { 'https://claude.ai/install.ps1' }
  $nodeDist = if ($env:ERRAND_NODE_DIST) { $env:ERRAND_NODE_DIST } else { 'https://nodejs.org/dist' }
  $root = Join-Path $HOME '.errand'
  $dest = Join-Path $root 'app'
  $nodeHome = Join-Path $root 'node'
  $localBin = Join-Path $HOME '.local\bin'
  $tr = if ($env:ERRAND_LANG) { $env:ERRAND_LANG -like 'tr*' } else { (Get-UICulture).Name -like 'tr*' }

  # Say 'English {0}' 'Turkish {0}' args: the Turkish text has \u escapes and no backslashes of its own.
  function Say($en, $turkish) {
    $text = if ($tr) { [regex]::Unescape($turkish) } else { $en }
    if ($args.Count) { $text = $text -f $args }
    Write-Host $text
  }
  function Fail($en, $turkish) { Write-Host ''; Say "[!] $en" "[!] $turkish" @args; throw 'errand-stop' }
  # Native programs: their stderr must not stop the script (Windows PowerShell turns it into errors).
  function Run-Native([scriptblock]$block) { $ErrorActionPreference = 'Continue'; & $block 2>$null | Out-String }
  function Fetch($from, $to) { Invoke-WebRequest -UseBasicParsing -Uri $from -OutFile $to }
  # Claude Code, never an older Claude Desktop's Claude.exe in WindowsApps (it takes the name "claude" on some computers).
  function Find-Claude {
    $all = @(Get-Command claude -CommandType Application -All -ErrorAction SilentlyContinue | Where-Object { $_.Source -notlike '*\WindowsApps\*' })
    $exe = $all | Where-Object { $_.Source -like '*.exe' } | Select-Object -First 1
    if ($exe) { return $exe.Source }
    $cmd = $all | Where-Object { $_.Source -like '*.cmd' } | Select-Object -First 1
    if ($cmd) { return $cmd.Source }
    return $null
  }
  function Node-Ok {
    $n = Get-Command node -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $n) { return $false }
    $major = Run-Native { & $n.Source -p "process.versions.node.split('.')[0]" }
    return ($major -match '^\s*(\d+)') -and ([int]$matches[1] -ge 18)
  }

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ('errand-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path (Join-Path $tmp 'x') -Force | Out-Null
  try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
    if (-not (Get-Command tar -ErrorAction SilentlyContinue)) {
      Fail 'tar is missing (it comes with Windows 10 version 1803 and later). Update Windows and run this again.' `
           'tar yok (Windows 10 s\u00fcr\u00fcm 1803 ve sonras\u0131yla gelir). Windows''u g\u00fcncelleyip bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
    }
    # Programs installed earlier by this script or by Claude Code's installer, also when this window doesn't know them yet.
    $env:Path = "$env:Path;$nodeHome;$localBin"
    New-Item -ItemType Directory -Path $root -Force | Out-Null

    Write-Host ''
    Say 'Setting up Errand on this computer. It takes a minute or two; keep this window open.' `
        'Errand bu bilgisayara kuruluyor. Bir iki dakika s\u00fcrer; bu pencereyi kapatma.'
    Write-Host ''

    # --- 1. Node.js
    if (Node-Ok) {
      Say '[OK] Node.js is there.' '[OK] Node.js var.'
    } else {
      Say '- Downloading Node.js (free, from nodejs.org), which runs Errand''s helper. It goes into .errand\node, for Errand only...' `
          '- Errand yard\u0131mc\u0131s\u0131n\u0131 \u00e7al\u0131\u015ft\u0131ran Node.js indiriliyor (\u00fccretsiz, nodejs.org''dan). Yaln\u0131zca Errand i\u00e7in .errand/node klas\u00f6r\u00fcne kurulur...'
      $cpu = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
      $arch = switch ($cpu) { 'AMD64' { 'x64' } 'ARM64' { 'arm64' } default { $null } }
      if (-not $arch) {
        Fail 'This computer''s processor ({0}) has no Node.js build. Install Node.js 18+ from https://nodejs.org and run this again.' `
             'Bu bilgisayar\u0131n i\u015flemcisi ({0}) i\u00e7in Node.js yok. https://nodejs.org adresinden Node.js 18+ kurup bunu yeniden \u00e7al\u0131\u015ft\u0131r.' $cpu
      }
      $ver = $null
      try {
        Fetch "$nodeDist/index.json" (Join-Path $tmp 'index.json')
        # the newest long-term-support release with a build for this computer
        $rel = (Get-Content (Join-Path $tmp 'index.json') -Raw | ConvertFrom-Json) | Where-Object { $_.lts -and ($_.files -contains "win-$arch-zip") } | Select-Object -First 1
        if ($rel) { $ver = $rel.version }
      } catch {}
      if (-not $ver) {
        Fail 'Node.js couldn''t be downloaded. Check the internet connection and run this again.' `
             'Node.js indirilemedi. \u0130nternet ba\u011flant\u0131n\u0131 kontrol edip bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
      }
      $file = "node-$ver-win-$arch.zip"
      $sum = $null
      try {
        Fetch "$nodeDist/$ver/$file" (Join-Path $tmp $file)
        Fetch "$nodeDist/$ver/SHASUMS256.txt" (Join-Path $tmp 'SHASUMS256.txt')
        $line = Get-Content (Join-Path $tmp 'SHASUMS256.txt') | Where-Object { ($_ -split '\s+')[1] -eq $file } | Select-Object -First 1
        if ($line) { $sum = ($line -split '\s+')[0] }
      } catch {}
      if (-not $sum -or $sum -ne (Get-FileHash -Algorithm SHA256 (Join-Path $tmp $file)).Hash.ToLower()) {
        Fail 'The Node.js download looks wrong; nothing was changed. Run this again.' `
             'Node.js indirmesi bozuk g\u00f6r\u00fcn\u00fcyor; hi\u00e7bir \u015fey de\u011fi\u015fmedi. Bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
      }
      $unz = Join-Path $tmp 'node'
      New-Item -ItemType Directory -Path $unz -Force | Out-Null
      tar -xf (Join-Path $tmp $file) -C $unz
      $inner = Join-Path $unz "node-$ver-win-$arch"
      if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $inner 'node.exe'))) {
        Fail 'The Node.js download looks wrong; nothing was changed. Run this again.' `
             'Node.js indirmesi bozuk g\u00f6r\u00fcn\u00fcyor; hi\u00e7bir \u015fey de\u011fi\u015fmedi. Bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
      }
      if (Test-Path $nodeHome) {
        try { Remove-Item -Recurse -Force $nodeHome }
        catch { Fail 'Errand''s helper is running. Close Chrome completely and run this again.' 'Errand yard\u0131mc\u0131s\u0131 \u00e7al\u0131\u015f\u0131yor. Chrome''u tamamen kapat\u0131p bunu yeniden \u00e7al\u0131\u015ft\u0131r.' }
      }
      Move-Item $inner $nodeHome
      $env:Path = "$nodeHome;$env:Path"
      if (-not (Node-Ok)) {
        Fail 'Node.js didn''t start on this computer. Install Node.js 18+ from https://nodejs.org and run this again.' `
             'Node.js bu bilgisayarda \u00e7al\u0131\u015fmad\u0131. https://nodejs.org adresinden Node.js 18+ kurup bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
      }
      Say '[OK] Node.js {0} is ready.' '[OK] Node.js {0} haz\u0131r.' $ver
    }

    # --- 2. Claude Code
    if (Find-Claude) {
      Say '[OK] Claude Code is there.' '[OK] Claude Code var.'
    } else {
      Say '- Claude Code isn''t on this computer yet. Installing it with Anthropic''s official installer (free; it runs on your Claude plan)...' `
          '- Bu bilgisayarda hen\u00fcz Claude Code yok. Anthropic''in resm\u00ee kurulumuyla kuruluyor (\u00fccretsiz; Claude aboneli\u011finle \u00e7al\u0131\u015f\u0131r)...'
      $ci = Join-Path $tmp 'claude-install.ps1'
      try { Fetch $claudeInstaller $ci } catch {
        Fail 'Claude Code couldn''t be downloaded. Check the internet connection and run this again.' `
             'Claude Code indirilemedi. \u0130nternet ba\u011flant\u0131n\u0131 kontrol edip bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
      }
      # Its own process, as `irm https://claude.ai/install.ps1 | iex` would run it, but an "exit" in it can't close this window.
      powershell -NoProfile -ExecutionPolicy Bypass -File $ci
      if ($LASTEXITCODE -ne 0) {
        Fail 'Claude Code''s installer stopped with an error (above). Run this again; if it keeps failing, see https://code.claude.com/docs/en/setup' `
             'Claude Code kurulumu bir hatayla durdu (yukar\u0131da). Bunu yeniden \u00e7al\u0131\u015ft\u0131r; yine olmazsa: https://code.claude.com/docs/en/setup'
      }
      $env:Path = "$localBin;$env:Path"
      if (-not (Find-Claude)) {
        Fail 'Claude Code was installed but can''t be found. Close this window, open a new PowerShell and run this again.' `
             'Claude Code kuruldu ama bulunam\u0131yor. Bu pencereyi kapat, yeni bir PowerShell a\u00e7 ve bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
      }
      Say '[OK] Claude Code is installed.' '[OK] Claude Code kuruldu.'
    }

    # --- 3. Errand's helper
    Say '- Installing Errand''s helper...' '- Errand yard\u0131mc\u0131s\u0131 kuruluyor...'
    try { Fetch $url (Join-Path $tmp 'bridge.tar.gz') } catch {
      Fail 'Errand''s helper couldn''t be downloaded. Check the internet connection and run this again.' `
           'Errand yard\u0131mc\u0131s\u0131 indirilemedi. \u0130nternet ba\u011flant\u0131n\u0131 kontrol edip bunu yeniden \u00e7al\u0131\u015ft\u0131r.'
    }
    tar -xzf (Join-Path $tmp 'bridge.tar.gz') -C (Join-Path $tmp 'x')
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $tmp 'x\errand\host\host.js'))) {
      Fail 'The download looks wrong; nothing was changed.' '\u0130ndirilen dosya bozuk g\u00f6r\u00fcn\u00fcyor; hi\u00e7bir \u015fey de\u011fi\u015fmedi.'
    }
    if (Test-Path "$dest.old") { Remove-Item -Recurse -Force "$dest.old" }
    if (Test-Path $dest) {
      try { Move-Item $dest "$dest.old" }
      catch { Fail 'Errand''s helper is running. Close Chrome completely and run this again.' 'Errand yard\u0131mc\u0131s\u0131 \u00e7al\u0131\u015f\u0131yor. Chrome''u tamamen kapat\u0131p bunu yeniden \u00e7al\u0131\u015ft\u0131r.' }
    }
    Move-Item (Join-Path $tmp 'x\errand') $dest
    if (Test-Path "$dest.old") { Remove-Item -Recurse -Force "$dest.old" -ErrorAction SilentlyContinue }
    # Its own process: this computer's script policy applies to files, and this one was just downloaded by the user's command.
    # Its details only matter when something goes wrong.
    $log = Run-Native { powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $dest 'install.ps1') }
    if ($LASTEXITCODE -ne 0) {
      Write-Host $log
      Fail 'Errand''s helper couldn''t be set up (details above).' 'Errand yard\u0131mc\u0131s\u0131 kurulamad\u0131 (ayr\u0131nt\u0131lar yukar\u0131da).'
    }
    Say '[OK] Errand''s helper {0} is installed.' '[OK] Errand yard\u0131mc\u0131s\u0131 {0} kuruldu.' (Get-Content (Join-Path $dest 'VERSION')).Trim()

    # --- 4. Claude login (what the helper will see: API keys in this window don't count, the helper ignores them)
    $claude = Find-Claude
    $keep = @{ k = $env:ANTHROPIC_API_KEY; t = $env:ANTHROPIC_AUTH_TOKEN }
    Remove-Item Env:ANTHROPIC_API_KEY, Env:ANTHROPIC_AUTH_TOKEN -ErrorAction SilentlyContinue
    $status = Run-Native { & $claude auth status }
    if ($keep.k) { $env:ANTHROPIC_API_KEY = $keep.k }
    if ($keep.t) { $env:ANTHROPIC_AUTH_TOKEN = $keep.t }
    if ($status -match '"loggedIn"\s*:\s*false') {
      Write-Host ''
      $interactive = -not $env:ERRAND_NO_LOGIN -and -not $env:CI -and [Environment]::UserInteractive -and -not [Console]::IsInputRedirected
      if ($interactive) {
        Say '- Last step: sign in to Claude. Your browser opens now: sign in with the Claude account that has your plan (Pro or Max), then come back here.' `
            '- Son ad\u0131m: Claude''a giri\u015f. Taray\u0131c\u0131n \u015fimdi a\u00e7\u0131lacak: aboneli\u011finin (Pro ya da Max) oldu\u011fu Claude hesab\u0131yla giri\u015f yap, sonra buraya d\u00f6n.'
        & $claude auth login
        if ($LASTEXITCODE -ne 0) {
          Fail 'Sign-in didn''t finish. Run this command again to try once more.' 'Giri\u015f tamamlanmad\u0131. Yeniden denemek i\u00e7in bu komutu bir daha \u00e7al\u0131\u015ft\u0131r.'
        }
        Say '[OK] Signed in to Claude.' '[OK] Claude''a giri\u015f yap\u0131ld\u0131.'
      } else {
        Say 'One step left: sign in to Claude. Open PowerShell, paste this line and press Enter, then sign in in the browser that opens:' `
            'Bir ad\u0131m kald\u0131: Claude''a giri\u015f. PowerShell''i a\u00e7, bu sat\u0131r\u0131 yap\u0131\u015ft\u0131r\u0131p Enter''a bas, sonra a\u00e7\u0131lan taray\u0131c\u0131da giri\u015f yap:'
        Write-Host ''
        Write-Host "    & '$claude' auth login"
        Write-Host ''
        Say '(Errand''s page in Chrome turns to Ready on its own once you''re signed in.)' '(Giri\u015f yap\u0131nca Chrome''daki Errand sayfas\u0131 kendili\u011finden Haz\u0131r olur.)'
        $global:LASTEXITCODE = 0 # installed; `claude auth status` left 1 here, which a calling script would read as a failure
        return
      }
    }

    Write-Host ''
    Say '[OK] All set. Go back to Chrome: the Errand page now says Ready. (You can close this window.)' `
        '[OK] Hepsi tamam. Chrome''a d\u00f6n: Errand sayfas\u0131nda art\u0131k Haz\u0131r yaz\u0131yor. (Bu pencereyi kapatabilirsin.)'
    $global:LASTEXITCODE = 0
  } catch {
    if ("$($_.Exception.Message)" -ne 'errand-stop') { Write-Host "ERROR: $($_.Exception.Message)" }
    $global:LASTEXITCODE = 1 # what a script that runs this can check
  } finally {
    Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
  }
}
