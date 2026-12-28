@echo off
rem Abre el visor de arboles. Cerrar esta ventana apaga el servidor.
cd /d "%~dp0public"
start "" /min cmd /c "timeout /t 2 >nul & start http://localhost:8000/?arboles"
python -m http.server 8000
