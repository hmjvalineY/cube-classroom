@echo off
rem Starts Cube Classroom on this computer and opens it in the browser.
rem Uses Node.js when it is installed, otherwise the PowerShell built into Windows.
chcp 65001 >nul
title Cube Classroom
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 goto ps
node tools\serve.mjs --open
if errorlevel 1 pause
exit /b
:ps
powershell -NoProfile -ExecutionPolicy Bypass -File tools\serve.ps1 -Open
if errorlevel 1 pause
