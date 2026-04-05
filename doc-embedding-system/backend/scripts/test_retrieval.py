import sys
import os

# Add the backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.retriever import retrieve_chunks

question = "What is machine learning?"

print(f"Querying: {question}")
results = retrieve_chunks(question)

if results:
    for r in results:
        print("\n---")
        print("Score:", r["score"])
        print("File:", r["file"])
        print("Text:", r["text"])
else:
    print("No results found or error occurred.")
