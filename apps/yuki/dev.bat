@echo off
chcp 65001 >nul
echo Starting dev server on port 3034...
uv run uvicorn main:app --reload --port 3034
pause
