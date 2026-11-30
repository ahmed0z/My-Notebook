Unicode True
Name "NoteBook"
OutFile "${OUT_FILE}"
Icon "${ICON_PATH}"
RequestExecutionLevel user
SilentInstall silent
SetCompressor /SOLID lzma

!ifndef PORTABLE_TAG
  !define PORTABLE_TAG "0.1.3"
!endif

InstallDir "$LOCALAPPDATA\NoteBook\portable\${PORTABLE_TAG}"

Section "RunPortable"
  IfFileExists "$INSTDIR\.portable-ready" LaunchApp ExtractApp

  ExtractApp:
    SetOutPath "$INSTDIR"
    File /r "${PORTABLE_SRC}\*.*"
    FileOpen $0 "$INSTDIR\.portable-ready" w
    FileWrite $0 "ok"
    FileClose $0

  LaunchApp:
    SetOutPath "$INSTDIR\bin"
    Exec '"$INSTDIR\bin\launcher.exe"'
SectionEnd
