import os
from qdrant_client import QdrantClient
from qdrant_client.http.models import (
    Distance, VectorParams, HnswConfigDiff, OptimizersConfigDiff
)

COLLECTION_NAME = "documents"
VECTOR_SIZE = 384  # all-MiniLM-L6-v2 output dimension

client = QdrantClient(
    path=os.path.join(os.path.dirname(os.path.dirname(__file__)), "qdrant_storage")
)

def ensure_collection():
    """Create or configure the Qdrant collection with on-disk storage for large datasets."""
    existing = [c.name for c in client.get_collections().collections]
    if COLLECTION_NAME not in existing:
        print(f"[QDRANT] Creating collection '{COLLECTION_NAME}' with {VECTOR_SIZE} dimensions (on-disk mode)...")
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(
                size=VECTOR_SIZE,
                distance=Distance.COSINE,
                on_disk=True,          # vectors stored on disk, not RAM
            ),
            hnsw_config=HnswConfigDiff(on_disk=True),   # HNSW graph also on disk
            optimizers_config=OptimizersConfigDiff(
                default_segment_number=4,   # better parallelism for large batch upserts
            ),
            on_disk_payload=True,      # payload metadata on disk, not RAM
        )
        print(f"[QDRANT] Collection created successfully (on-disk mode).")
    else:
        # For an existing collection apply the optimizer config only (safe, no data loss)
        try:
            client.update_collection(
                collection_name=COLLECTION_NAME,
                optimizers_config=OptimizersConfigDiff(default_segment_number=4),
                hnsw_config=HnswConfigDiff(on_disk=True),
            )
            print(f"[QDRANT] Collection '{COLLECTION_NAME}' config updated (on-disk HNSW, 4 segments).")
        except Exception as e:
            print(f"[QDRANT] Collection '{COLLECTION_NAME}' already exists. Config update skipped: {e}")
