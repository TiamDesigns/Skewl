!macro customInit
  ; Clean up legacy @capacitor Android build artifacts unpacked by v1.5.1 and earlier.
  ; Those paths (~250+ chars) overflow Windows MAX_PATH (260) when the old uninstaller's
  ; un.atomicRMDir moves them to $PLUGINSDIR\old-install during an in-place upgrade.
  ${if} $INSTDIR != ""
    ${if} ${FileExists} "$INSTDIR\resources\app.asar.unpacked\node_modules\@capacitor\*.*"
      nsExec::Exec `"$SYSDIR\cmd.exe" /C rd /S /Q "\\?\$INSTDIR\resources\app.asar.unpacked\node_modules\@capacitor"`
      Pop $0
      RMDir /r "$INSTDIR\resources\app.asar.unpacked\node_modules\@capacitor"
    ${endIf}
  ${endIf}
!macroend
