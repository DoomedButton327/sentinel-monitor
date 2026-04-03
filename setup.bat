@echo off
REM SENTINEL Setup Script for Windows
REM Automated installation and configuration

echo ========================================================
echo           SENTINEL - Setup Wizard v1.0
echo     Remote System Monitoring Installation
echo ========================================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [X] Node.js is not installed!
    echo.
    echo Please install Node.js from: https://nodejs.org/
    echo Minimum version required: v14.0.0
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node -v') do set NODE_VERSION=%%i
echo [OK] Node.js detected: %NODE_VERSION%

REM Check if npm is installed
where npm >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [X] npm is not installed!
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('npm -v') do set NPM_VERSION=%%i
echo [OK] npm detected: %NPM_VERSION%
echo.

REM Install dependencies
echo [*] Installing dependencies...
call npm install

if %ERRORLEVEL% NEQ 0 (
    echo [X] Failed to install dependencies
    pause
    exit /b 1
)

echo [OK] Dependencies installed successfully
echo.

REM Create directories
echo [*] Creating directories...
if not exist "%USERPROFILE%\Downloads\Sentinel\" (
    mkdir "%USERPROFILE%\Downloads\Sentinel"
)
echo [OK] Download directory created: %USERPROFILE%\Downloads\Sentinel
echo.

REM Check system tools
echo [*] Checking system tools...
echo   Platform: Windows

where powershell >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo   [OK] PowerShell available
) else (
    echo   [!] PowerShell not found
)

where netsh >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    echo   [OK] Network tools available
) else (
    echo   [!] Network tools not found
)

echo.
echo ========================================================
echo   Installation Complete!
echo ========================================================
echo.
echo Next Steps:
echo.
echo 1. Upload index.html to GitHub Pages:
echo    - Create repo: https://github.com/new
echo    - Enable Pages: Settings - Pages
echo    - Upload index.html to root
echo.
echo 2. Start the agent:
echo    - Run: npm start
echo    - Enter a secure password
echo    - Copy your Peer ID
echo.
echo 3. Open the web interface:
echo    - Go to: https://yourusername.github.io/repo-name/
echo    - Enter same password + Peer ID
echo    - Click CONNECT
echo.
echo Documentation:
echo    - README.md - Full usage guide
echo    - SECURITY.md - Security details
echo.
echo Ready to start? Run: npm start
echo.
pause
