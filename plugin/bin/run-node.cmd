@echo off
setlocal EnableExtensions
rem Cross-environment Node.js 18+ launcher for Windows (minimal PATH without Node).
rem Priority: 1) PATH (where node.exe) -> 2) Program Files / LOCALAPPDATA / NVM / Volta / Scoop / fnm / Chocolatey
set "NODE_BIN="
set "INCOMPATIBLE_NODE="
set "INCOMPATIBLE_VER="

for /f "delims=" %%P in ('where node.exe 2^>nul') do (
  call :TRY_NODE "%%P"
)

if not defined NODE_BIN if defined ProgramFiles call :TRY_NODE "%ProgramFiles%\nodejs\node.exe"
if not defined NODE_BIN if defined ProgramFiles(x86) call :TRY_NODE "%ProgramFiles(x86)%\nodejs\node.exe"
if not defined NODE_BIN if defined LOCALAPPDATA call :TRY_NODE "%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_BIN if defined NVM_SYMLINK call :TRY_NODE "%NVM_SYMLINK%\node.exe"
if not defined NODE_BIN if defined USERPROFILE call :TRY_NODE "%USERPROFILE%\.volta\bin\node.exe"
if not defined NODE_BIN if defined HOME call :TRY_NODE "%HOME%\.volta\bin\node.exe"
if not defined NODE_BIN if defined USERPROFILE call :TRY_NODE "%USERPROFILE%\scoop\apps\nodejs\current\node.exe"
if not defined NODE_BIN if defined USERPROFILE call :TRY_NODE "%USERPROFILE%\scoop\apps\nodejs-lts\current\node.exe"
if not defined NODE_BIN if defined USERPROFILE call :TRY_NODE "%USERPROFILE%\.fnm\current\node.exe"
if not defined NODE_BIN if defined HOME call :TRY_NODE "%HOME%\.fnm\current\node.exe"
if not defined NODE_BIN if defined ProgramData call :TRY_NODE "%ProgramData%\chocolatey\lib\nodejs\tools\node.exe"

if not defined NODE_BIN if defined APPDATA if exist "%APPDATA%\nvm" (
  for /d %%D in ("%APPDATA%\nvm\v*") do (
    if not defined NODE_BIN call :TRY_NODE "%%~D\node.exe"
  )
)

if not defined NODE_BIN if defined USERPROFILE if exist "%USERPROFILE%\.nvm\versions\node" (
  for /d %%D in ("%USERPROFILE%\.nvm\versions\node\*") do (
    if not defined NODE_BIN call :TRY_NODE "%%~D\bin\node.exe"
  )
)

if not defined NODE_BIN if defined HOME if exist "%HOME%\.nvm\versions\node" (
  for /d %%D in ("%HOME%\.nvm\versions\node\*") do (
    if not defined NODE_BIN call :TRY_NODE "%%~D\bin\node.exe"
  )
)

if not defined NODE_BIN (
  if defined INCOMPATIBLE_NODE (
    echo [context-monitor] Error: Found Node.js v%INCOMPATIBLE_VER% at %INCOMPATIBLE_NODE%, but Node.js 18+ is required. 1>&2
    exit /b 126
  )
  echo [context-monitor] Error: Node.js 18+ not found in PATH or standard install locations. 1>&2
  exit /b 127
)

"%NODE_BIN%" %*
exit /b %ERRORLEVEL%

:TRY_NODE
if defined NODE_BIN exit /b 0
set "CAND=%~1"
if not defined CAND exit /b 1
if not exist "%CAND%" exit /b 1
set "VER="
for /f "usebackq delims=" %%V in (`""%CAND%" -p "process.versions.node" <nul 2>nul"`) do set "VER=%%V"
if not defined VER exit /b 1
set "MAJOR="
for /f "tokens=1 delims=." %%M in ("%VER%") do set "MAJOR=%%M"
if not defined MAJOR exit /b 1
set "NUMCHK="
for /f "delims=0123456789" %%X in ("%MAJOR%") do set "NUMCHK=%%X"
if defined NUMCHK exit /b 1
if %MAJOR% GEQ 18 (
  set "NODE_BIN=%CAND%"
  exit /b 0
)
if not defined INCOMPATIBLE_NODE (
  set "INCOMPATIBLE_NODE=%CAND%"
  set "INCOMPATIBLE_VER=%VER%"
)
exit /b 1
