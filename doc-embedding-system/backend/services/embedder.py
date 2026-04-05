from sentence_transformers import SentenceTransformer
import numpy as np
import os

# Load a lightweight, high-quality embedding model once per worker process.
# all-MiniLM-L6-v2: 80MB, 384 dims, fast CPU inference, fully offline.
_model = None

def _get_model():
    global _model
    if _model is None:
        print(f"[EMBEDDER] PID={os.getpid()} Loading model all-MiniLM-L6-v2...")
        _model = SentenceTransformer('all-MiniLM-L6-v2')
        print(f"[EMBEDDER] PID={os.getpid()} Model loaded and ready.")
    return _model

def warm_model():
    """Call this at startup to pre-load the model into each worker process."""
    _get_model()

def create_embedding(text):
    try:
        model = _get_model()
        embedding = model.encode(text, normalize_embeddings=True)
        return embedding.tolist()
    except Exception as e:
        print(f"[EMBEDDER] Error creating embedding: {e}")
        return None

def create_embeddings_bulk(texts):
    """
    Encodes a large batch of texts.
    batch_size=64 balances throughput vs memory per worker process.
    Each worker runs this independently — true parallelism across workers.
    """
    try:
        model = _get_model()
        embeddings = model.encode(
            texts,
            normalize_embeddings=True,
            show_progress_bar=False,
            batch_size=64
        )
        return embeddings.tolist()
    except Exception as e:
        print(f"[EMBEDDER] Error creating bulk embeddings: {e}")
        return None
