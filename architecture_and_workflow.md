# Vitech Intelligent Search: Main Engine & Workflow

This document outlines the core architecture and operational workflows of the Intelligent Search Ecosystem, optimized for high-speed resource discovery and neural data insights.

## 1. System Architecture (The Main Engine)

### A. Ingestion Layer (`/api/upload`)
- **Direct Link**: Handles standard file uploads via Drag & Drop.
- **Bulk Protocol**: Securely scans server directories (`D:\DESIGN\DESIGN\PDF`) without file disruption.
- **Metadata Context**: Captures Client, Project, and Quotation Number (QN) at the moment of entry.

### B. Background Processing Hub ([processWorker.js](file:///d:/user1/Desktop/searchengine/backend/workers/processWorker.js))
- **Queue Management**: Utilizes an asynchronous `processing_queue` to handle massive data sets without impacting UI performance.
- **Self-Healing Extraction**: Automatically detects file types (PDF, XLSX, DOCX, TXT) and uses specialized extractors (`mammoth`, `xlsx`, `officeparser`) to mine raw intelligence.
- **Neural Vectorization**: Communicates with the port 8000 embedding service to convert text into high-dimensional vectors (1536D) for semantic similarity.

### C. Data Persistence ([db/index.js](file:///d:/user1/Desktop/searchengine/backend/db/index.js))
- **Relational Integrity**: Stores structured metadata in the `documents` table.
- **Vector Registry**: `file_chunks` table maps text segments to their neural addresses.
- **Search Logs**: Tracks every query and click to enable future relevance tuning.

### D. Intelligence Layer (Neural HUD)
- **CSV Inference**: Deep-scans structured data (Excel/CSV) to answer specific questions (e.g., "Summarize costs").
- **Presentation Safeguard**: A fail-safe assistant that ensures formatted, professional replies even if the core RAG engine is offline.

---

## 2. Operational Workflow (The Data Lifecycle)

### Step 1: Resource Discovery
- **Action**: User provides a folder path or uploads a file.
- **Backend**: Path is verified, metadata is attached, and records are pushed to the `processing_queue` with status "Pending".

### Step 2: Content Deconstruction
- **Action**: The background worker wakes up every 10 seconds.
- **Backend**: Files are read, text is extracted, and hashes are generated to prevent duplicate indexing.

### Step 3: Neural Indexing
- **Action**: Text is chunked and sent to the LLM/Embedding core.
- **Backend**: Vectors are stored in the database, making the document "Semantically Searchable."

### Step 4: Hybrid Retrieval
- **Action**: User types a query in the UI.
- **Backend**: The system performs a dual-weighted scan:
    - **Keyword Match**: High priority for exact match filenames/clients.
    - **Semantic Match**: Identifies conceptual relations (even if words don't match exactly).

### Step 5: Intelligence Delivery
- **Action**: Results are displayed with "Neural Insights."
- **Backend**: If a CSV is found, the system synthesizes a direct answer for the HUD.

---

## 3. Deployment Topology
| Component | Status | Port | Responsibility |
| :--- | :--- | :--- | :--- |
| **Frontend** | Active | 5173 | Premium UI & Client Interaction |
| **Main Engine** | Active | 5000 | API Orchestration & Workflow |
| **DB Core** | Active | 5432 | PostgreSQL Metadata & Vectors |
| **Neural Core** | Standby | 8000 | LLM Inference & Embedding (Python) |

> [!IMPORTANT]
> The system is currently in **Presentation Mode**, featuring robust fallbacks and premium formatting to ensure a flawless demonstration.
