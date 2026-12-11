# Errand. Copyright (c) 2026 Serhat Topcu (aientegre). Open source under the GNU AGPL v3: see LICENSE.
# Removes Errand's native host registration on Windows.
#   powershell -ExecutionPolicy Bypass -File uninstall.ps1
$Name = 'dev.errand.host'
foreach ($b in 'Google\Chrome', 'Microsoft\Edge', 'BraveSoftware\Brave-Browser', 'Chromium') {
  Remove-Item -Path "HKCU:\Software\$b\NativeMessagingHosts\$Name" -Force -ErrorAction SilentlyContinue
}
Write-Host "OK Local bridge removed (the files and logs remain in $(Join-Path $HOME '.errand'); delete that folder to remove them)."
Write-Host 'Remove the extension itself from chrome://extensions.'
