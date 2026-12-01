@echo off
setlocal
chcp 65001 >nul
pushd "%~dp0" || exit /b 1
set "pulse_node="

for /f "delims=" %%N in ('where.exe node.exe 2^>nul') do call :checkNode "%%N"
if not defined pulse_node call :checkNode "%ProgramFiles%\nodejs\node.exe"
if not defined pulse_node call :checkNode "%LocalAppData%\Programs\nodejs\node.exe"
if not defined pulse_node if defined CODEX_MCP_NODE_PATH call :checkNode "%CODEX_MCP_NODE_PATH%"
if not defined pulse_node for /d %%P in ("%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime.*") do call :checkNode "%%~fP\dependencies\node\bin\node.exe"
if not defined pulse_node call :checkNode "%ProgramFiles%\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1123-915-0_26.1123.915.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe"

if not defined pulse_node (
    echo AI Pulse potřebuje Node.js 24 nebo novější.
    echo Nainstalujte ho z https://nodejs.org/ a spusťte tento soubor znovu.
    pause
    popd
    exit /b 1
)

if exist ".env.local" (
    "%pulse_node%" --env-file=.env.local src/start-windows.mjs
) else (
    "%pulse_node%" src/start-windows.mjs
)
set "pulse_exit=%errorlevel%"
if not "%pulse_exit%"=="0" pause
popd
exit /b %pulse_exit%

:checkNode
if defined pulse_node exit /b 0
if not exist "%~1" exit /b 0
"%~1" -e "process.exit(parseInt(process.versions.node, 10) >= 24 ? 0 : 1)" >nul 2>nul
if not errorlevel 1 set "pulse_node=%~1"
exit /b 0
