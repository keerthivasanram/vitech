#!/bin/bash

# Exit on error
set -e

echo "🚀 Starting DocBot Deployment..."

# 1. Update and install dependencies
echo "📦 Installing system dependencies..."
sudo apt update && sudo apt upgrade -y
sudo apt install -y docker.io nginx python3-pip

# 2. Docker setup
echo "🐳 Setting up Docker..."
sudo systemctl enable docker
sudo systemctl start docker

# 3. Run Qdrant
echo "🏢 Starting Qdrant..."
if [ ! "$(docker ps -q -f name=qdrant)" ]; then
    if [ "$(docker ps -aq -f status=exited -f name=qdrant)" ]; then
        docker start qdrant
    else
        docker run -d \
        --name qdrant \
        -p 6333:6333 \
        -v $(pwd)/qdrant_storage:/qdrant/storage \
        qdrant/qdrant
    fi
fi

# 4. Install Ollama
echo "🧠 Installing Ollama..."
if ! command -v ollama &> /dev/null; then
    curl -fsSL https://ollama.com/install.sh | sh
fi

# Run Ollama in background (simplistic - usually handled by its own service)
# ollama serve & 

echo "📥 Pulling Llama3 model (this may take a while)..."
ollama pull llama3

# 5. Setup Python Project
echo "🐍 Setting up Python project..."
pip3 install -r requirements.txt

# 6. Setup Nginx
echo "🌐 Configuring Nginx..."
sudo cp deployment/nginx_docbot /etc/nginx/sites-available/docbot
sudo ln -sf /etc/nginx/sites-available/docbot /etc/nginx/enabled-sites/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl restart nginx

# 7. Setup Systemd Service
echo "⚙️ Configuring systemd service..."
sudo cp deployment/docbot.service /etc/systemd/system/docbot.service
# Update working directory in service file to current dir
sed -i "s|WorkingDirectory=.*|WorkingDirectory=$(pwd)|" /etc/systemd/system/docbot.service
# Update ExecStart to use full path if needed (using /usr/local/bin/gunicorn as fallback)
GUNICORN_PATH=$(which gunicorn || echo "/usr/local/bin/gunicorn")
sed -i "s|ExecStart=.*|ExecStart=$GUNICORN_PATH -w 4 -k uvicorn.workers.UvicornWorker backend.main:app --bind 0.0.0.0:8000|" /etc/systemd/system/docbot.service

sudo systemctl daemon-reload
sudo systemctl enable docbot
sudo systemctl restart docbot

echo "✅ Deployment Complete! DocBot is running at http://localhost/chat"
