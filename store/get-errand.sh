#!/usr/bin/env bash
# Errand installer, served at https://aientegre.com/errand/install
#   curl -fsSL https://aientegre.com/errand/install | bash
# Written for people who have never used a terminal: every step says in plain words what it does (Turkish when the
# computer's language is Turkish, English otherwise). Safe to re-run; that is also how to update.
#   1. Node.js 18+ runs Errand's helper. If there is none, the official build from nodejs.org goes into ~/.errand/node,
#      for Errand only (nothing else on the computer changes).
#   2. Claude Code. If it is missing: Anthropic's official installer (https://claude.ai/install.sh, no Node needed).
#   3. The helper ("bridge"): downloaded to ~/.errand/app and registered with Chrome-based browsers (install.sh).
#   4. If Claude Code isn't logged in: in a terminal, `claude auth login` opens the sign-in page; anywhere else (an AI
#      assistant running this) one sentence says how. The helper is already installed by then, so stopping here loses nothing.
# For tests: ERRAND_BRIDGE_URL, ERRAND_CLAUDE_INSTALLER, ERRAND_NODE_DIST (URLs, file:// works), ERRAND_LANG (tr|en),
# ERRAND_NO_LOGIN=1 (never start the sign-in).
set -euo pipefail

main() {
  local url="${ERRAND_BRIDGE_URL:-https://aientegre.com/errand/errand-bridge.tar.gz}"
  local claude_installer="${ERRAND_CLAUDE_INSTALLER:-https://claude.ai/install.sh}"
  local node_dist="${ERRAND_NODE_DIST:-https://nodejs.org/dist}"
  local root="$HOME/.errand"
  local dest="$root/app" node_home="$root/node"

  # The computer's language: macOS keeps it in AppleLanguages; elsewhere the locale variables.
  local lang="${ERRAND_LANG:-}"
  [ -n "$lang" ] || [ "$(uname -s)" != Darwin ] || lang="$(defaults read -g AppleLanguages 2>/dev/null | sed -n '2s/[^A-Za-z_-]//gp' || true)"
  [ -n "$lang" ] || lang="${LC_ALL:-${LC_MESSAGES:-${LANG:-}}}"
  local tr=0
  case "$lang" in tr*|TR*) tr=1 ;; esac
  say() { if [ "$tr" = 1 ]; then printf '%s\n' "$2"; else printf '%s\n' "$1"; fi; }
  fail() { echo; say "✗ $1" "✗ $2"; exit 1; }

  case "$(uname -s)" in Darwin|Linux) ;;
    *) fail "This installer is for macOS and Linux. On Windows, use the PowerShell command from the Errand page." \
            "Bu kurulum macOS ve Linux için. Windows'ta Errand sayfasındaki PowerShell komutunu kullan." ;;
  esac
  command -v curl >/dev/null || fail "curl is missing on this computer." "Bu bilgisayarda curl yok."
  command -v tar >/dev/null || fail "tar is missing on this computer." "Bu bilgisayarda tar yok."

  tmp="$(mktemp -d)"
  trap 'rm -rf "${tmp:-}"' EXIT
  # Programs installed earlier by this script or by Claude Code's installer, also when this terminal doesn't know them yet.
  export PATH="$PATH:$node_home/bin:$HOME/.local/bin"
  mkdir -p "$root"
  chmod 700 "$root"

  echo
  say "Setting up Errand on this computer. It takes a minute or two; keep this window open." \
      "Errand bu bilgisayara kuruluyor. Bir iki dakika sürer; bu pencereyi kapatma."
  echo

  # --- 1. Node.js
  node_ok() { local n; n="$(command -v node 2>/dev/null)" || return 1; [ "$("$n" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)" -ge 18 ]; }
  if node_ok; then
    say "✓ Node.js is there." "✓ Node.js var."
  else
    say "• Downloading Node.js (free, from nodejs.org), which runs Errand's helper. It goes into ~/.errand/node, for Errand only…" \
        "• Errand yardımcısını çalıştıran Node.js indiriliyor (ücretsiz, nodejs.org'dan). Yalnızca Errand için ~/.errand/node klasörüne kurulur…"
    local os arch key ver file sum got
    case "$(uname -s)" in Darwin) os=darwin ;; *) os=linux ;; esac
    case "$(uname -m)" in arm64|aarch64) arch=arm64 ;; x86_64|amd64) arch=x64 ;;
      *) fail "This computer's processor ($(uname -m)) has no Node.js build. Install Node.js 18+ from https://nodejs.org and run this again." \
              "Bu bilgisayarın işlemcisi ($(uname -m)) için Node.js yok. https://nodejs.org adresinden Node.js 18+ kurup bunu yeniden çalıştır." ;;
    esac
    [ "$os" = darwin ] && key="osx-$arch-tar" || key="linux-$arch"
    # The newest long-term-support release with a build for this computer (index.tab: version, date, files, …, lts in column 10).
    ver=""
    if curl -fsSL "$node_dist/index.tab" -o "$tmp/index.tab"; then
      ver="$(awk -F'\t' -v k="$key" 'NR > 1 && $10 != "-" && index("," $3 ",", "," k ",") { print $1; exit }' "$tmp/index.tab")"
    fi
    [ -n "$ver" ] || fail "Node.js couldn't be downloaded. Check the internet connection and run this again." \
                          "Node.js indirilemedi. İnternet bağlantını kontrol edip bunu yeniden çalıştır."
    file="node-$ver-$os-$arch.tar.gz"
    sum=""
    if curl -fsSL "$node_dist/$ver/$file" -o "$tmp/$file" && curl -fsSL "$node_dist/$ver/SHASUMS256.txt" -o "$tmp/SHASUMS256.txt"; then
      sum="$(awk -v f="$file" '$2 == f { print $1 }' "$tmp/SHASUMS256.txt")"
    fi
    got="$( (shasum -a 256 "$tmp/$file" 2>/dev/null || sha256sum "$tmp/$file" 2>/dev/null) | awk '{ print $1 }')"
    [ -n "$sum" ] && [ "$sum" = "$got" ] || fail "The Node.js download looks wrong; nothing was changed. Run this again." \
                                              "Node.js indirmesi bozuk görünüyor; hiçbir şey değişmedi. Bunu yeniden çalıştır."
    rm -rf "$node_home.new"
    mkdir -p "$node_home.new"
    tar -xzf "$tmp/$file" -C "$node_home.new" --strip-components 1
    rm -rf "$node_home"
    mv "$node_home.new" "$node_home"
    export PATH="$node_home/bin:$PATH"
    hash -r
    node_ok || fail "Node.js didn't start on this computer. Install Node.js 18+ from https://nodejs.org and run this again." \
                    "Node.js bu bilgisayarda çalışmadı. https://nodejs.org adresinden Node.js 18+ kurup bunu yeniden çalıştır."
    say "✓ Node.js $ver is ready." "✓ Node.js $ver hazır."
  fi

  # --- 2. Claude Code
  if command -v claude >/dev/null; then
    say "✓ Claude Code is there." "✓ Claude Code var."
  else
    say "• Claude Code isn't on this computer yet. Installing it with Anthropic's official installer (free; it runs on your Claude plan)…" \
        "• Bu bilgisayarda henüz Claude Code yok. Anthropic'in resmî kurulumuyla kuruluyor (ücretsiz; Claude aboneliğinle çalışır)…"
    curl -fsSL "$claude_installer" -o "$tmp/claude-install.sh" \
      || fail "Claude Code couldn't be downloaded. Check the internet connection and run this again." \
              "Claude Code indirilemedi. İnternet bağlantını kontrol edip bunu yeniden çalıştır."
    bash "$tmp/claude-install.sh" </dev/null \
      || fail "Claude Code's installer stopped with an error (above). Run this again; if it keeps failing, see https://code.claude.com/docs/en/setup" \
              "Claude Code kurulumu bir hatayla durdu (yukarıda). Bunu yeniden çalıştır; yine olmazsa: https://code.claude.com/docs/en/setup"
    export PATH="$HOME/.local/bin:$PATH"
    hash -r
    command -v claude >/dev/null || fail "Claude Code was installed but can't be found. Close this window, open a new Terminal and run this again." \
                                         "Claude Code kuruldu ama bulunamıyor. Bu pencereyi kapat, yeni bir Terminal aç ve bunu yeniden çalıştır."
    say "✓ Claude Code is installed." "✓ Claude Code kuruldu."
  fi

  # --- 3. Errand's helper
  say "• Installing Errand's helper…" "• Errand yardımcısı kuruluyor…"
  curl -fsSL "$url" -o "$tmp/bridge.tar.gz" \
    || fail "Errand's helper couldn't be downloaded. Check the internet connection and run this again." \
            "Errand yardımcısı indirilemedi. İnternet bağlantını kontrol edip bunu yeniden çalıştır."
  mkdir -p "$tmp/x"
  tar -xzf "$tmp/bridge.tar.gz" -C "$tmp/x"
  [ -f "$tmp/x/errand/host/host.js" ] || fail "The download looks wrong; nothing was changed." "İndirilen dosya bozuk görünüyor; hiçbir şey değişmedi."
  rm -rf "$dest.old"
  [ -d "$dest" ] && mv "$dest" "$dest.old"
  mv "$tmp/x/errand" "$dest"
  rm -rf "$dest.old"
  # install.sh registers it with the browsers; its details only matter when something goes wrong.
  local log
  if ! log="$("$dest/install.sh" 2>&1)"; then
    printf '%s\n' "$log"
    case "$log" in *"no Chrome-based browser"*)
      fail "No Chrome (or Edge, Brave…) was found for this user. Install Chrome, open it once, and run this again." \
           "Bu kullanıcıda Chrome (ya da Edge, Brave…) bulunamadı. Chrome'u kurup bir kez aç, sonra bunu yeniden çalıştır." ;;
    esac
    fail "Errand's helper couldn't be set up (details above)." "Errand yardımcısı kurulamadı (ayrıntılar yukarıda)."
  fi
  say "✓ Errand's helper $(cat "$dest/VERSION") is installed." "✓ Errand yardımcısı $(cat "$dest/VERSION") kuruldu."

  # --- 4. Claude login (what the helper will see: API keys in this terminal don't count, the helper ignores them)
  local status
  status="$(env -u ANTHROPIC_API_KEY -u ANTHROPIC_AUTH_TOKEN claude auth status 2>/dev/null || true)"
  if printf '%s' "$status" | grep -Eq '"loggedIn"[[:space:]]*:[[:space:]]*false'; then
    echo
    if [ -z "${ERRAND_NO_LOGIN:-}" ] && { : </dev/tty; } 2>/dev/null; then
      say "• Last step: sign in to Claude. Your browser opens now: sign in with the Claude account that has your plan (Pro or Max), then come back here." \
          "• Son adım: Claude'a giriş. Tarayıcın şimdi açılacak: aboneliğinin (Pro ya da Max) olduğu Claude hesabıyla giriş yap, sonra buraya dön."
      if claude auth login </dev/tty; then
        say "✓ Signed in to Claude." "✓ Claude'a giriş yapıldı."
      else
        fail "Sign-in didn't finish. Run this command again to try once more." "Giriş tamamlanmadı. Yeniden denemek için bu komutu bir daha çalıştır."
      fi
    else
      # Not in a terminal (e.g. an AI assistant runs this): the sign-in needs one. The full path: a new Terminal may not know `claude` yet.
      local cl login_cmd
      cl="$(command -v claude)"
      case "$cl" in
        *[!A-Za-z0-9/._-]*) login_cmd="'$cl' auth login" ;;
        "$HOME"/*) login_cmd="~${cl#"$HOME"} auth login" ;;
        *) login_cmd="$cl auth login" ;;
      esac
      say "One step left: sign in to Claude. Open Terminal, paste this line and press Enter, then sign in in the browser that opens:" \
          "Bir adım kaldı: Claude'a giriş. Terminal'i aç, bu satırı yapıştırıp Enter'a bas, sonra açılan tarayıcıda giriş yap:"
      echo
      echo "    $login_cmd"
      echo
      say "(Errand's page in Chrome turns to Ready on its own once you're signed in.)" "(Giriş yapınca Chrome'daki Errand sayfası kendiliğinden Hazır olur.)"
      return 0
    fi
  fi

  echo
  say "✓ All set. Go back to Chrome: the Errand page now says Ready. (You can close this window.)" \
      "✓ Hepsi tamam. Chrome'a dön: Errand sayfasında artık Hazır yazıyor. (Bu pencereyi kapatabilirsin.)"
}

main "$@"
