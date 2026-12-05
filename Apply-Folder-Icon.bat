@echo off
rem One-time: applies the folder icon (double-click once)
cd /d "%~dp0.."
attrib +r "Hesba"
attrib +s +h "Hesba\desktop.ini"
ie4uinit.exe -show >nul 2>&1
echo Done. The icon will appear on the folder shortly.
pause
