@echo off
rem Launcher for the web command on Windows: runs the bundled web.mjs with bun when bun is on PATH, else node (22+).
where bun >nul 2>nul
if %ERRORLEVEL%==0 (
  bun "%~dp0web.mjs" %*
) else (
  node "%~dp0web.mjs" %*
)
exit /b %ERRORLEVEL%
