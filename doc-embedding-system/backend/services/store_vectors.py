import uuid
from qdrant_client.http.models import PointStruct
from config.qdrant_client import client, COLLECTION_NAME

def store_chunks(chunks, embeddings, file_name, start_index=0):
    points = []

    for i, (chunk, emb) in enumerate(zip(chunks, embeddings)):
        # Generate a stable UUID for each chunk based on filename and index
        # This allows for consistent updates if needed
        real_index = start_index + i
        point_id = str(uuid.uuid5(uuid.NAMESPACE_DNS, f"{file_name}_{real_index}"))
        
        points.append(
            PointStruct(
                id=point_id,
                vector=emb,
                payload={
                    "text": chunk,
                    "file_name": file_name
                }
            )
        )

    client.upsert(
        collection_name=COLLECTION_NAME,
        points=points
    )
