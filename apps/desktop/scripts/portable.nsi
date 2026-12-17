Unicode True
Name "NoteBook"
OutFile "${OUT_FILE}"
Icon "${ICON_PATH}"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma

!ifndef PORTABLE_TAG
  !define PORTABLE_TAG "0.1.4"
!endif

InstallDir "$LOCALAPPDATA\NoteBook\portable\${PORTABLE_TAG}"

Section "RunPortable"
  IfFileExists "$INSTDIR\.portable-ready" CheckLauncher ExtractApp

  CheckLauncher:
    IfFileExists "$INSTDIR\bin\launcher.exe" LaunchApp ExtractApp

  ExtractApp:
    SetOutPath "$INSTDIR"
    File /r "${PORTABLE_SRC}\*.*"
    FileOpen $0 "$INSTDIR\.portable-ready" w
    FileWrite $0 "ok"
    FileClose $0

  LaunchApp:
    System::Call 'Kernel32::SetEnvironmentVariable(t "NOTEBOOK_PORTABLE_EXE", t "$EXEPATH")'
    SetOutPath "$INSTDIR\bin"
    Exec '"$INSTDIR\bin\launcher.exe"'
SectionEnd
