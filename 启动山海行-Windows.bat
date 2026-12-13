@echo off
chcp 65001 >nul
title 山海行 - 本地启动
cd /d "%~dp0"
call "%~dp0scripts\start-local.bat"