; Extra installer steps (electron-builder includes this file into the NSIS installer).
;
; Registers the File Explorer preview handler for the current user: Explorer's Preview pane then
; shows .md files formatted. Everything is written under HKEY_CURRENT_USER, so no admin rights are
; needed, and an existing preview handler (for example PowerToys') is left alone.

!include "LogicLib.nsh"

; An unsupported Windows is turned away before anything is written (the shared system check, recon-core).
!include "${PROJECT_DIR}\src\main\core\system-check\system-check.nsh"
!macro preInit
  !insertmacro reconSystemCheck
!macroend

!define NMR_PREVIEW_CLSID "{24f83a0a-a913-4d0d-aef4-c0b0fc7b1248}"
!define NMR_PREVIEW_IID "{8895b1c6-b41f-4c1c-a562-0d564250836f}"
!define NMR_PREVHOST_APPID "{6d2b5079-2f0b-48dd-ab7f-97cec514d30b}"

!macro NmrPreviewLinkExt EXT
  ReadRegStr $R1 HKCR "${EXT}\shellex\${NMR_PREVIEW_IID}" ""
  ${If} $R1 == ""
  ${OrIf} $R1 == "${NMR_PREVIEW_CLSID}"
    WriteRegStr HKCU "Software\Classes\${EXT}\shellex\${NMR_PREVIEW_IID}" "" "${NMR_PREVIEW_CLSID}"
  ${EndIf}
!macroend

!macro NmrPreviewUnlinkExt EXT
  ReadRegStr $R1 HKCU "Software\Classes\${EXT}\shellex\${NMR_PREVIEW_IID}" ""
  ${If} $R1 == "${NMR_PREVIEW_CLSID}"
    DeleteRegKey HKCU "Software\Classes\${EXT}\shellex\${NMR_PREVIEW_IID}"
  ${EndIf}
!macroend

; Windows' preview host (prevhost.exe) keeps a preview handler loaded while Explorer shows a preview.
; Close the user's preview hosts so the handler's files can be replaced or removed; Explorer starts a
; new one the next time a preview is shown.
!macro NmrStopPreviewHost
  nsExec::Exec '"$SYSDIR\taskkill.exe" /F /IM prevhost.exe'
  Pop $R9
!macroend

;
; The installed list (3.14): says Reader is installed, so the other Recon Towers apps can find it before it has ever been
; opened, and takes that back when it's uninstalled. The file holds no secrets: the app's id, name, version and where it
; starts. The app writes the same file itself each time it runs (src/main/installed.js, docs/app-link.md).
; Always in the folder of the person installing, also when installing for everyone; the others get theirs when they first
; open it. A path with letters outside the computer's own code page is put right by that first run too.
!ifndef BUILD_UNINSTALLER
; The path with / for \, because a backslash in JSON has to be doubled and Windows reads a forward slash just as well.
Function NmrSlashes
  StrCpy $R4 ""
  StrCpy $R5 0
  nmrSlashLoop:
    StrCpy $R6 $R3 1 $R5
    StrCmp $R6 "" nmrSlashDone
    StrCmp $R6 "\" 0 +2
      StrCpy $R6 "/"
    StrCpy $R4 "$R4$R6"
    IntOp $R5 $R5 + 1
    Goto nmrSlashLoop
  nmrSlashDone:
FunctionEnd
!endif

!macro NmrWriteInstalled
  SetShellVarContext current
  CreateDirectory "$APPDATA\Recon Towers\app-link\installed"
  StrCpy $R3 "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
  Call NmrSlashes
  ClearErrors
  FileOpen $R7 "$APPDATA\Recon Towers\app-link\installed\rt-markdown-reader.json" w
  ${IfNot} ${Errors}
    FileWrite $R7 '{$\r$\n  "id": "rt-markdown-reader",$\r$\n  "name": "RT Markdown Reader",$\r$\n  "version": "${VERSION}",$\r$\n  "launch": "$R4",$\r$\n  "protocol": 1$\r$\n}$\r$\n'
    FileClose $R7
  ${EndIf}
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend

!macro NmrRemoveInstalled
  SetShellVarContext current
  Delete "$APPDATA\Recon Towers\app-link\installed\rt-markdown-reader.json"
  ${If} $installMode == "all"
    SetShellVarContext all
  ${EndIf}
!macroend

; The app is open while its installer or uninstaller runs. It is asked to close, the way its own close button does, so it
; can ask about unsaved edits; it is never ended while it still has a window. Processes of the app with no window at all
; (a helper left behind, the connector Claude Desktop starts) hold its files too and have nothing to save: those are ended.
!macro NmrApp _SCRIPT
  nsExec::Exec `"$PowerShellPath" -NoProfile -NonInteractive -C "$$all = @(Get-CimInstance -ClassName Win32_Process | ? { $$_.ExecutablePath -eq $$env:NMR_APP_EXE } | % { Get-Process -Id $$_.ProcessId -ErrorAction SilentlyContinue }); $$open = @($$all | ? { $$_.MainWindowHandle -ne 0 }); ${_SCRIPT}"`
  Pop $R0
!macroend
; The path comes from CIM: the installer is 32-bit, and 32-bit PowerShell can't read a 64-bit program's Get-Process path.
; $R0: 0 = not running, 10 = running with a window, 11 = running without one
!macro NmrLook
  ${If} $IsPowerShellAvailable == 0
    !insertmacro NmrApp "if ($$open.Count) { exit 10 } elseif ($$all.Count) { exit 11 } else { exit 0 }"
  ${Else}
    nsExec::Exec `"$CmdPath" /C tasklist /FI "USERNAME eq %USERNAME%" /FI "IMAGENAME eq ${APP_EXECUTABLE_FILENAME}" /FO CSV /NH | "$SYSDIR\findstr.exe" /B /I /C:"\"${APP_EXECUTABLE_FILENAME}\""`
    Pop $R0
    ${If} $R0 == 0
      StrCpy $R0 10
    ${Else}
      StrCpy $R0 0
    ${EndIf}
  ${EndIf}
!macroend
!macro NmrAskToClose
  ${If} $IsPowerShellAvailable == 0
    !insertmacro NmrApp "$$open | % { taskkill /PID $$_.Id }; exit 0"
  ${Else}
    nsExec::Exec `"$CmdPath" /C taskkill /FI "USERNAME eq %USERNAME%" /IM "${APP_EXECUTABLE_FILENAME}"`
    Pop $R0
  ${EndIf}
!macroend

!macro customCheckAppRunning
  !insertmacro IS_POWERSHELL_AVAILABLE
  System::Call 'kernel32::SetEnvironmentVariable(t "NMR_APP_EXE", t "$INSTDIR\${APP_EXECUTABLE_FILENAME}")'
  !insertmacro NmrStopPreviewHost
  ; After Restart to update the app is already quitting: give it a moment.
  ${If} ${isUpdated}
    StrCpy $R1 0
    nmrWaitForUpdate:
      !insertmacro NmrLook
      ${If} $R0 == 10
      ${AndIf} $R1 < 10
        IntOp $R1 $R1 + 1
        Sleep 1000
        Goto nmrWaitForUpdate
      ${EndIf}
  ${EndIf}

  nmrCheck:
    !insertmacro NmrLook
    ${If} $R0 == 0
      Goto nmrClosed
    ${EndIf}
    ${If} $R0 == 11
      !insertmacro NmrApp "$$all | ? { $$_.MainWindowHandle -eq 0 } | Stop-Process -Force; exit 0"
      Sleep 800
      Goto nmrCheck
    ${EndIf}
    ${If} ${Silent}
      ; Nobody to ask: try once, and leave the app alone if it has a question of its own on screen.
      !insertmacro NmrAskToClose
      StrCpy $R1 0
      nmrWaitSilent:
        Sleep 1000
        IntOp $R1 $R1 + 1
        !insertmacro NmrLook
        ${If} $R0 != 10
          Goto nmrCheck
        ${EndIf}
        IntCmp $R1 15 0 nmrWaitSilent
      SetErrorLevel 2
      Quit
    ${EndIf}
    MessageBox MB_RETRYCANCEL|MB_ICONEXCLAMATION "${PRODUCT_NAME} is open. Save your work, then choose Retry to close it, or Cancel." IDRETRY nmrRetry
    SetErrorLevel 2
    Quit
  nmrRetry:
    !insertmacro NmrAskToClose
    StrCpy $R1 0
    nmrWait:
      Sleep 1000
      IntOp $R1 $R1 + 1
      !insertmacro NmrLook
      ${If} $R0 == 10
      ${AndIf} $R1 < 8
        Goto nmrWait
      ${EndIf}
    Goto nmrCheck
  nmrClosed:
!macroend

; The old version's uninstaller failed: offer to install over it, in place of an error code.
!macro NmrUninstallFailed _ID
  IfErrors 0 +3
  DetailPrint "The old uninstaller could not be started."
  Return
  ${If} $R0 != 0
    DetailPrint "The old uninstaller ended with $R0."
    MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION "The old version of ${PRODUCT_NAME} couldn't be removed.$\r$\n$\r$\nChoose OK to install the new version over it. Your documents and settings are kept. Or choose Cancel to stop." /SD IDOK IDOK nmrOverwrite${_ID}
    SetErrorLevel 2
    Quit
    nmrOverwrite${_ID}:
    ClearErrors
  ${EndIf}
!macroend
!macro customUnInstallCheck
  !insertmacro NmrUninstallFailed A
!macroend
!macro customUnInstallCheckCurrentUser
  !insertmacro NmrUninstallFailed B
!macroend

!macro customInit
  !insertmacro NmrStopPreviewHost
!macroend

!macro customUnInit
  !insertmacro NmrStopPreviewHost
!macroend

!macro customInstall
  !insertmacro NmrWriteInstalled

  ; Windows starts the handler through NeoMarkdownPreviewShim.dll, a small native COM server that
  ; loads the C# handler (NeoMarkdownPreview.dll, next to it) into the .NET Framework built into Windows.
  ${If} ${FileExists} "$INSTDIR\resources\preview\NeoMarkdownPreviewShim.dll"
  ${AndIf} ${FileExists} "$INSTDIR\resources\preview\NeoMarkdownPreview.dll"
    StrCpy $R2 "Software\Classes\CLSID\${NMR_PREVIEW_CLSID}"
    DeleteRegKey HKCU "$R2"
    WriteRegStr HKCU "$R2" "" "RT Markdown Reader preview"
    WriteRegStr HKCU "$R2" "DisplayName" "RT Markdown Reader preview"
    ; Run in Windows' preview host, at the user's normal integrity level (the browser control needs it).
    WriteRegStr HKCU "$R2" "AppID" "${NMR_PREVHOST_APPID}"
    WriteRegDWORD HKCU "$R2" "DisableLowILProcessIsolation" 1
    WriteRegStr HKCU "$R2\InprocServer32" "" "$INSTDIR\resources\preview\NeoMarkdownPreviewShim.dll"
    WriteRegStr HKCU "$R2\InprocServer32" "ThreadingModel" "Apartment"
    WriteRegStr HKCU "Software\Microsoft\Windows\CurrentVersion\PreviewHandlers" "${NMR_PREVIEW_CLSID}" "RT Markdown Reader"
    !insertmacro NmrPreviewLinkExt ".md"
    !insertmacro NmrPreviewLinkExt ".markdown"
    !insertmacro NmrPreviewLinkExt ".mdown"
    !insertmacro NmrPreviewLinkExt ".mkd"
    !insertmacro NmrPreviewLinkExt ".mkdn"
    !insertmacro NmrPreviewLinkExt ".mdx"
  ${EndIf}
!macroend

!macro customUnInstall
  !insertmacro NmrRemoveInstalled
  !insertmacro NmrPreviewUnlinkExt ".md"
  !insertmacro NmrPreviewUnlinkExt ".markdown"
  !insertmacro NmrPreviewUnlinkExt ".mdown"
  !insertmacro NmrPreviewUnlinkExt ".mkd"
  !insertmacro NmrPreviewUnlinkExt ".mkdn"
  !insertmacro NmrPreviewUnlinkExt ".mdx"
  DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\PreviewHandlers" "${NMR_PREVIEW_CLSID}"
  DeleteRegKey HKCU "Software\Classes\CLSID\${NMR_PREVIEW_CLSID}"
!macroend
