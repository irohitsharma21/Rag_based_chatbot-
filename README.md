# RAG Chatbot

A fast, resource-efficient Retrieval-Augmented Generation (RAG) system using **FastAPI**, **React**, **Groq**, and **FAISS**.

## Features

- **Document Parsing:** Ultra-fast PDF parsing using PyMuPDF.
- **Semantic Chunking:** Custom text chunking that respects legal boundaries (Articles, Chapters, Sections).
- **Two-Stage Retrieval:** 
  1. Fast dense vector search via FAISS and `all-MiniLM-L6-v2`.
  2. Precision Cross-Encoder reranking via `ms-marco-MiniLM-L-6-v2`.
- **Lightning LLM:** Utilizes Groq for inference at 300-800 tokens/sec.
- **Dynamic UI:** Real-time animated pipeline stages and SSE text streaming.
- **Knowledge Bases:** Create, manage, and query isolated document collections.

## Prerequisites

- Node.js 18+
- Python 3.10+
- A Groq API Key (get one at [console.groq.com](https://console.groq.com))

## Getting Started

### 1. Backend Setup (FastAPI)

```bash
cd backend
python -m venv .venv
# On Windows: .venv\Scripts\activate
# On Mac/Linux: source .venv/bin/activate

pip install -r requirements.txt

# (Optional) Copy env example and set your Groq API key:
cp .env.example .env

# Run the server
python main.py
```
The backend will run on `http://localhost:8000`.

### 2. Frontend Setup (React/Vite)

```bash
cd frontend
npm install
npm run dev
```
The frontend will run on `http://localhost:5173`.

## Usage

1. Open the UI.
2. Click **Upload Your First Document** (supports PDF, TXT, DOCX, Markdown).
3. The system will chunk, embed, and index your document.
4. Go to **Settings** and enter your Groq API key (stored locally).
5. Start chatting! The UI will show you the step-by-step pipeline as it searches your documents and generates an answer.
