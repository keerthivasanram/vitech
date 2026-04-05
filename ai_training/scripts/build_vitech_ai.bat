@echo off
setlocal
echo.
echo ========================================================
echo  [VITECH_AI] NEURAL BRAIN TRAINING (CUSTOM OLLAMA)
echo ========================================================
echo.
echo  [STEP 1] Checking Ollama Status...
ollama list >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo.
    echo  [ERROR] Ollama is not running! Please start the Ollama desktop
    echo          app or run 'ollama serve' in another window.
    echo.
    pause
    exit /b 1
)

echo  [STEP 2] Building 'vitech-ai' Specialist Model...
echo  This will bake the specialized Vitech industrial intelligence
echo  into a new model. Please wait...
echo.

cd /d "%~dp0"
ollama create vitech-ai -f ../Modelfile

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo  [ERROR] Model creation failed. Ensure 'llama3' is downloaded.
    echo.
    pause
    exit /b 1
)

echo.
echo ========================================================
echo  [SUCCESS] VITECH-SPECIALIST AI CREATED SUCCESSFULLY!
echo ========================================================
echo.
echo  [INFO] You can now switch your backend to 'vitech-ai'.
echo  [INFO] The Search Engine will now think like an expert.
echo.
pause
endlocal
