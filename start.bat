@echo off
title Dahih Alolly Quiz

cd /d "%~dp0"

if not exist "node_modules\.bin\vite.cmd" (
  echo First time setup - installing packages, this may take a minute or two...
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo Something went wrong while installing packages.
    echo Please check your internet connection, then run this file again.
    echo.
    pause
    exit /b 1
  )
)

echo.
echo Starting the quiz... your browser will open automatically in a few seconds.
echo To stop the game later, come back to this window and press any key, or just close it.
echo.
call npm start
pause
