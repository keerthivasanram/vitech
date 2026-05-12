import os
import multiprocessing
from fastapi import FastAPI, Body, Depends, HTTPException, Header
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager
from services.embedder import create_embedding, create_embeddings_bulk, warm_model
from services.store_vectors import store_chunks
from services.retriever import retrieve_chunks
from services.llm_service import route_query, ask_llm
from services.table_extractor import extract_tables_from_pdf
from config.qdrant_client import ensure_collection, client, COLLECTION_NAME

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Pre-warm model immediately so the first request is not slow
    print("[STARTUP] Pre-warming embedding model...")
    warm_model()
    print("[STARTUP] Model warm and ready.")

    # Ensure Qdrant collection exists
    try:
        ensure_collection()
    except Exception as e:
        print(f"[STARTUP_WARN] Could not ensure Qdrant collection: {e}")
    yield

app = FastAPI(lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # Can be restricted to ["http://localhost:5000", "http://localhost:5173"] in strict prod
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_KEY = os.getenv("PYTHON_API_KEY", "vitech-dev-secret")

def verify_token(authorization: str = Header("None")):
    if authorization != f"Bearer {API_KEY}":
        raise HTTPException(status_code=401, detail="Unauthorized")

@app.get("/health")
def health():
    return {
        "status": "ok",
        "workers": int(os.getenv("WORKERS", multiprocessing.cpu_count())),
        "pid": os.getpid()
    }

@app.get("/search", dependencies=[Depends(verify_token)])
def search(q: str, limit: int = 20):
    """
    Returns top N vector matches for a query.
    Used by the Node.js search engine.
    """
    results = retrieve_chunks(q, limit)
    return {
        "success": True,
        "results": results,
        "query": q
    }

@app.post("/embed", dependencies=[Depends(verify_token)])
def embed(data: dict = Body(...)):
    """
    Expects: {"text": "...", "file_name": "...", "chunk_index": int}
    Embeds text and stores it in Qdrant.
    """
    text = data.get("text")
    file_name = data.get("file_name")
    chunk_index = data.get("chunk_index", 0)

    if not text or not file_name:
        return {"error": "Missing text or file_name"}, 400

    embedding = create_embedding(text)
    if embedding:
        store_chunks([text], [embedding], file_name, chunk_index)
        return {
            "success": True,
            "embedding": embedding
        }

    return {"error": "Failed to create embedding"}, 500

@app.post("/chat-router", dependencies=[Depends(verify_token)])
def router(data: dict = Body(...)):
    """
    Translates natural language to structured JSON filters and vector query.
    """
    text = data.get("text")
    if not text:
        return {"error": "Missing text"}, 400
    
    intent = route_query(text)
    return {
        "success": True,
        "intent": intent
    }

@app.post("/embed-bulk", dependencies=[Depends(verify_token)])
def embed_bulk(data: dict = Body(...)):
    """
    Expects: {"texts": ["..."], "file_name": "...", "start_index": int}
    Embeds multiple texts at once and stores them in Qdrant.
    """
    texts = data.get("texts", [])
    file_name = data.get("file_name")
    start_index = data.get("start_index", 0)

    if not texts or not file_name:
        return {"error": "Missing texts or file_name"}, 400

    print(f"[EMBED_BULK] PID={os.getpid()} | Processing {len(texts)} chunks for {file_name}")
    embeddings = create_embeddings_bulk(texts)

    if embeddings and len(embeddings) == len(texts):
        store_chunks(texts, embeddings, file_name, start_index)
        return {
            "success": True,
            "count": len(embeddings)
        }

@app.post("/extract-tables", dependencies=[Depends(verify_token)])
def extract_tables(data: dict = Body(...)):
    """
    Expects: {"file_path": "/absolute/path/to/file.pdf"}
    Returns: {"success": bool, "rows": [{label, value}, ...], "error": null|str}
    Only PDFs are processed; all other file types return success=True with rows=[].
    """
    file_path = data.get("file_path")
    if not file_path:
        return {"success": False, "rows": [], "error": "Missing file_path"}
    if not file_path.lower().endswith(".pdf"):
        return {"success": True, "rows": [], "error": None}

    result = extract_tables_from_pdf(file_path)
    return {
        "success": result["error"] is None,
        "rows": result["rows"],
        "error": result["error"]
    }

@app.post("/reset", dependencies=[Depends(verify_token)])
def reset():
    """
    Nuclear reset: Re-creates the Qdrant collection.
    """
    try:
        from qdrant_client.http.models import Distance, VectorParams
        client.delete_collection(collection_name=COLLECTION_NAME)
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=VECTOR_SIZE, distance=Distance.COSINE)
        )
        return {"success": True, "message": "Qdrant collection purged and re-created"}
    except Exception as e:
        print(f"[RESET_ERROR] Qdrant wipe failed: {e}")
        return {"success": False, "error": str(e)}, 500
