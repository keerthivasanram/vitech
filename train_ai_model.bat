@echo off
echo ============================================================
echo Vitech AI - Model Training / Update Script
echo ============================================================
echo.
echo Rebuilding "vitech-ai" using local Modelfile...
cd /d "%~dp0"
ollama create vitech-ai -f ai_training\Modelfile

echo.
echo Model training complete! 
echo You can test it by running: ollama run vitech-ai
pause
