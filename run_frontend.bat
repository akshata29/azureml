@echo off
cd /d %~dp0\frontend
echo [Frontend] Installing packages if needed...
call npm install
echo [Frontend] Starting Vite dev server on http://localhost:5173 ...
call npm run dev
pause
