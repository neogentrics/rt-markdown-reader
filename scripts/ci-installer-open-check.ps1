# CI: run the new Setup, with its screens, over an installed older version.
#   1. The app is open: Setup says so. Cancel leaves the app running and the old version in place.
#   2. The app is open: Retry closes it and the update completes.
#   3. Another program holds one of the old files: Setup offers to install over it, and OK completes the update.
# Never run this on a computer you use: it installs and removes the app.
param(
  [Parameter(Mandatory)] [string] $OldSetup,
  [Parameter(Mandatory)] [string] $NewSetup,
  [Parameter(Mandatory)] [string] $OldVersion
)
$ErrorActionPreference = 'Stop'
$newVersion = (Get-Content -Raw package.json | ConvertFrom-Json).version
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Text;
public static class Win {
  delegate bool Proc(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(Proc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr h, Proc p, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr h, int id);
  [DllImport("user32.dll")] static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  static string Text(IntPtr h) { var s = new StringBuilder(2048); GetWindowText(h, s, 2048); return s.ToString(); }
  // Every visible dialog: handle, title, and the text inside it.
  public static List<string[]> Dialogs() {
    var found = new List<string[]>();
    EnumWindows((h, l) => {
      var c = new StringBuilder(64); GetClassName(h, c, 64);
      if (c.ToString() == "#32770" && IsWindowVisible(h)) {
        var body = new StringBuilder();
        EnumChildWindows(h, (k, x) => {
          var kc = new StringBuilder(64); GetClassName(k, kc, 64);
          if (kc.ToString() == "Static" && IsWindowVisible(k)) body.Append(Text(k)).Append(' ');
          return true; }, IntPtr.Zero);
        found.Add(new string[] { h.ToInt64().ToString(), Text(h), body.ToString() });
      }
      return true; }, IntPtr.Zero);
    return found;
  }
  public static bool Press(long window, int id) {
    var h = new IntPtr(window); var b = GetDlgItem(h, id);
    if (b != IntPtr.Zero && (!IsWindowVisible(b) || !IsWindowEnabled(b))) return false;
    return PostMessage(h, 0x111, new IntPtr(id), b);
  }
}
'@
$OK = 1; $CANCEL = 2; $RETRY = 4
$keys = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*'
function Get-Entry { @(Get-ItemProperty $keys -ErrorAction SilentlyContinue | Where-Object DisplayName -like 'RT Markdown Reader*') | Select-Object -First 1 }
function Get-Dir { if ((Get-Entry).UninstallString -notmatch '^"([^"]+)"') { throw 'No uninstaller.' }; Split-Path $Matches[1] }
function Get-App { @(Get-Process -Name 'RT Markdown Reader' -ErrorAction SilentlyContinue) }
function Stop-App { Get-App | Stop-Process -Force; Start-Sleep -Seconds 2 }
function Install-Old {
  Start-Process -Wait -FilePath $OldSetup -ArgumentList '/S'
  if ((Get-Entry).DisplayVersion -ne $OldVersion) { throw "The old version did not install." }
}
function Uninstall-App {
  Stop-App
  $dir = Get-Dir
  Start-Process -Wait -FilePath (Get-ChildItem $dir -Filter 'Uninstall*.exe' | Select-Object -First 1).FullName -ArgumentList '/S', "_?=$dir"
  Remove-Item $dir -Recurse -Force -ErrorAction SilentlyContinue
  if (Get-Entry) { throw 'It did not uninstall.' }
}
function Start-App {
  $exe = Join-Path (Get-Dir) 'RT Markdown Reader.exe'
  Start-Process -FilePath $exe
  for ($i = 0; $i -lt 60; $i++) {
    if (Get-App | Where-Object { $_.MainWindowHandle -ne 0 }) { Start-Sleep -Seconds 5; return }
    Start-Sleep -Seconds 1
  }
  throw 'The installed app never showed a window.'
}
# Runs the new Setup and presses Next / Install / Finish until it exits. $answers: message pattern -> button.
function Run-Setup($answers) {
  $seen = @{}
  $setup = Start-Process -PassThru -FilePath $NewSetup
  $deadline = (Get-Date).AddMinutes(6)
  while (-not $setup.HasExited) {
    if ((Get-Date) -gt $deadline) {
      [Win]::Dialogs() | ForEach-Object { Write-Host "  on screen: [$($_[1])] $($_[2])" }
      $setup.Kill(); throw 'Setup did not finish in 6 minutes.'
    }
    foreach ($d in [Win]::Dialogs()) {
      $text = $d[2]
      if ($text -match 'Failed to uninstall old application files') { $setup.Kill(); throw "The bare error appeared: $text" }
      $answered = $false
      foreach ($pattern in $answers.Keys) {
        if ($text -match $pattern) {
          if (-not $seen.ContainsKey($pattern)) { Write-Host "  message: $($text.Trim())" }
          $seen[$pattern] = 1 + [int]$seen[$pattern]
          [void][Win]::Press([long]$d[0], $answers[$pattern])
          $answered = $true
        }
      }
      if (-not $answered -and $d[1] -match 'RT Markdown Reader.*Setup') { [void][Win]::Press([long]$d[0], $OK) }
    }
    Start-Sleep -Seconds 2
  }
  $seen
}
$open = 'RT Markdown Reader is open\. Save your work, then choose Retry to close it, or Cancel\.'

Write-Host '--- 1. app open, Cancel'
Install-Old
Start-App
$seen = Run-Setup @{ $open = $CANCEL }
if (-not $seen[$open]) { throw 'Setup never said that the app is open.' }
if (-not (Get-App)) { throw 'Cancel closed the app.' }
if ((Get-Entry).DisplayVersion -ne $OldVersion) { throw 'Cancel changed the installed version.' }
Write-Host '  ok: the app is still running, the old version is untouched'

Write-Host '--- 2. app open, Retry'
$before = (Get-App | ForEach-Object Id)
$seen = Run-Setup @{ $open = $RETRY }
if (-not $seen[$open]) { throw 'Setup never said that the app is open.' }
if ((Get-Entry).DisplayVersion -ne $newVersion) { throw "After Retry the installed version is $((Get-Entry).DisplayVersion)." }
if (Get-App | Where-Object { $before -contains $_.Id }) { throw 'The old app is still running.' }
Write-Host "  ok: the app closed and $newVersion is installed"
Uninstall-App

Write-Host '--- 3. another program holds an old file'
Install-Old
$file = Join-Path (Get-Dir) 'LICENSE.electron.txt'
$hold = [IO.File]::Open($file, 'Open', 'Read', 'ReadWrite')
try {
  $offer = "The old version of RT Markdown Reader couldn't be removed"
  $seen = Run-Setup @{ 'cannot be closed' = $CANCEL; $offer = $OK }
} finally { $hold.Dispose() }
if (-not $seen[$offer]) { throw 'Setup never offered to install over the old version.' }
if ((Get-Entry).DisplayVersion -ne $newVersion) { throw "After OK the installed version is $((Get-Entry).DisplayVersion)." }
Stop-App
Start-App
Write-Host "  ok: $newVersion installed over it, and it starts"
Uninstall-App
Write-Host 'The installer handles a running app.'
