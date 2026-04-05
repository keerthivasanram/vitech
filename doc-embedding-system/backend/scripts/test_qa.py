import sys
import os

# Add the backend directory to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from services.qa_pipeline import ask_question

question = "Explain machine learning"

print(f"Asking: {question}")
response = ask_question(question)

print("\nQUESTION:\n", response["question"])
print("\nANSWER:\n", response["answer"])

print("\nSOURCES:")
if response["sources"]:
    for s in response["sources"]:
        print("-", s["file"])
else:
    print("No sources found.")
