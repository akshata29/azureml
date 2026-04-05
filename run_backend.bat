@echo off
cd /d %~dp0
call .venv\Scripts\activate.bat
echo [Backend] Starting FastAPI on http://localhost:8000 ...
python -m uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
pause
