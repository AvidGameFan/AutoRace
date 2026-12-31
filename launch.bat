@echo off
setlocal
cd /d "%~dp0"
if errorlevel 1 (
  echo Could not open the project directory.
  pause
  exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is required. Install Node.js 20.19+ or 22.12+ and try again.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo npm was not found. Install Node.js with npm and try again.
  pause
  exit /b 1
)

if not exist "node_modules\.bin\vite.cmd" (
  echo Installing dependencies...
  call npm ci
  if errorlevel 1 (
    echo Dependency installation failed.
    pause
    exit /b 1
  )
)

echo Starting Auto Race. Keep this window open while you play.
call npm run dev -- --open
if errorlevel 1 (
  echo The development server failed to start or exited with an error.
  pause
  exit /b 1
)
