from services.retriever import retrieve_chunks
from services.context_builder import build_context
from services.llm_service import ask_llm, refine_query

def ask_question(question):

    # Step 0 — refine query
    optimized_query = refine_query(question)
    print(f"[RAG] Optimized Query: {optimized_query}")

    # Step 1 — retrieve chunks using optimized query
    results = retrieve_chunks(optimized_query)

    # Step 2 — build context
    context = build_context(results)

    # Step 3 — ask LLM
    answer = ask_llm(question, context)

    return {
        "question": question,
        "optimized_query": optimized_query,
        "answer": answer,
        "sources": results
    }
