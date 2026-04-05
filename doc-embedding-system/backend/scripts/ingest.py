import sys
import os

# Add the backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.text_extractor import extract_text
from services.chunker import split_text
from services.embedder import create_embedding
from services.store_vectors import store_chunks

# For testing, we expect a file at this path
file_path = "backend/uploads/sample.pdf"

if not os.path.exists(file_path):
    # Fallback to absolute path or check if it exists in doc-embedding-system
    file_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "uploads", "sample.txt")
    if not os.path.exists(file_path):
        # Create a sample file if it doesn't exist
        with open(file_path, "w") as f:
            f.write("This is a sample document for testing the embedding system.")

text = extract_text(file_path)
chunks = split_text(text)

embeddings = [create_embedding(c) for c in chunks]

# Filter out None embeddings
embeddings = [e for e in embeddings if e is not None]

if embeddings:
    store_chunks(chunks[:len(embeddings)], embeddings, file_path)
    print("Embedding stored successfully")
else:
    print("No embeddings were created.")
