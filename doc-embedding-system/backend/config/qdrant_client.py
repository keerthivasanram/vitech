import os
from qdrant_client import QdrantClient
from qdrant_client.http.models import Distance, VectorParams

COLLECTION_NAME = "documents"
VECTOR_SIZE = 384  # all-MiniLM-L6-v2 output dimension

client = QdrantClient(
    path=os.path.join(os.path.dirname(os.path.dirname(__file__)), "qdrant_storage")
)

def ensure_collection():
    """Create the Qdrant collection if it doesn't already exist."""
    existing = [c.name for c in client.get_collections().collections]
    if COLLECTION_NAME not in existing:
        print(f"[QDRANT] Creating collection '{COLLECTION_NAME}' with {VECTOR_SIZE} dimensions...")
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE)
        )
        print(f"[QDRANT] Collection created successfully.")
    else:
        print(f"[QDRANT] Collection '{COLLECTION_NAME}' already exists.")
