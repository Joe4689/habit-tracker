; Ask on uninstall whether to also remove %APPDATA%\Thinker (check-ins, settings, backups).
; The default answer is No, so data is kept. Updates never ask.
!macro customUnInstall
  ${ifNot} ${isUpdated}
    IfSilent thinker_keep_data
    SetShellVarContext current
    MessageBox MB_YESNO|MB_ICONQUESTION|MB_DEFBUTTON2 "Also remove your Thinker data (check-ins, settings and backups)?$\r$\n$\r$\nChoose No to keep it for a future install." /SD IDNO IDNO thinker_keep_data
    RMDir /r "$APPDATA\Thinker"
    thinker_keep_data:
  ${endIf}
!macroend
