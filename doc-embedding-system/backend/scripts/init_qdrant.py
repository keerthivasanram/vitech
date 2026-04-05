import sys
import os

# Add the backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from qdrant_client.http.models import VectorParams, Distance
from config.qdrant_client import client, COLLECTION_NAME

try:
    client.recreate_collection(
        collection_name=COLLECTION_NAME,
        vectors_config=VectorParams(
            size=384,  # MiniLM embedding size
            distance=Distance.COSINE,
        ),
    )
    print("Collection created")
except Exception as e:
    print(f"Error creating collection: {e}")
