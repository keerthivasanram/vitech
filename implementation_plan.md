# Implementation Plan - Embedding & RAG Integration

This plan outlines the steps to integrate advanced embedding and RAG capabilities into the search engine, leveraging the existing `doc-embedding-system` and optionally OpenAI.

## Proposed Changes

### [doc-embedding-system] (Python Backend)

#### [MODIFY] [qa_pipeline.py](file:///d:/user1/Desktop/searchengine/doc-embedding-system/backend/services/qa_pipeline.py)
- Transition to a more robust RAG pipeline.
- Implement a query refinement step using the LLM to optimize the user question for vector search.

#### [MODIFY] [store_vectors.py](file:///d:/user1/Desktop/searchengine/doc-embedding-system/backend/services/store_vectors.py)
- Fix the ID generation logic to use UUIDs instead of simple indices to avoid point collisions in Qdrant.

#### [MODIFY] [main.py](file:///d:/user1/Desktop/searchengine/doc-embedding-system/backend/main.py)
- Add a new POST endpoint `/embed` to allow the Node.js worker to send chunks for embedding and storage in Qdrant.

#### [NEW] [config/llm_config.py](file:///d:/user1/Desktop/searchengine/doc-embedding-system/backend/config/llm_config.py)
- Add configuration to toggle between OpenAI and Ollama (Local) for both embeddings and chat.

### [searchengine] (Node.js Backend)

#### [MODIFY] [embeddingClient.js](file:///d:/user1/Desktop/searchengine/backend/utils/embeddingClient.js)
- Point `EMBEDDING_API_URL` to the Python service's new `/embed` endpoint.

#### [MODIFY] [search.js](file:///d:/user1/Desktop/searchengine/backend/routes/search.js)
- Update the search endpoint to call the Python `/chat` endpoint for "Advanced AI Search" results.

## Verification Plan

### Automated Tests
- **Python Integration Test**: Run a script to send a test chunk to `/embed` and verify its presence in Qdrant via the Qdrant Dashboard or a retrieval test.
- **RAG Pipeline Test**: Call `/chat?q=...` and verify the response contains relevant information and sources.

### Manual Verification
- Upload a new document via the Admin UI and monitor the [processWorker](file:///d:/user1/Desktop/searchengine/backend/workers/processWorker.js#11-121) logs to ensure embeddings are successfully sent to the Python service.
- Perform a search in the UI and confirm that the "AI Answer" section is populated with data from the RAG pipeline.
- Test query refinement by asking complex questions and checking the "Optimized Query" in backend logs.
