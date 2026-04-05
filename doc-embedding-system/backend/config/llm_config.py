import os

# Toggle between 'OLLAMA' and 'OPENAI'
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "OLLAMA")

# Ollama Config
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3")

# OpenAI Config
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
OPENAI_MODEL = os.getenv("OPENAI_MODEL", "gpt-4o-mini")

# Final Export (Compatibility)
LLM_MODEL = OLLAMA_MODEL if LLM_PROVIDER == "OLLAMA" else OPENAI_MODEL
EMBEDDING_MODEL = "all-MiniLM-L6-v2" # Handled locally in embedder.py
