from config.qdrant_client import client, COLLECTION_NAME
from services.embedder import create_embedding

def retrieve_chunks(question, limit=5):

    # Step 1 — embed question
    query_vector = create_embedding(question)

    if query_vector is None:
        print("Failed to create embedding for the question.")
        return []

    # Step 2 — search Qdrant
    try:
        hits = client.search(
            collection_name=COLLECTION_NAME,
            query_vector=query_vector,
            limit=limit
        )
    except Exception as e:
        print(f"Error searching Qdrant: {e}")
        return []

    # Step 3 — extract results
    results = []

    for hit in hits:
        results.append({
            "score": hit.score,
            "text": hit.payload["text"],
            "file": hit.payload["file_name"]
        })

    return results
