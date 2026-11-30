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
  IfFileExists "$INSTDIR\bin\launcher.exe" LaunchApp ExtractApp

  ExtractApp:
    SetOutPath "$INSTDIR"
    File /r "${PORTABLE_SRC}\*.*"

  LaunchApp:
    SetOutPath "$INSTDIR\bin"
    Exec '"$INSTDIR\bin\launcher.exe"'
SectionEnd
