import ollama
import json
from config.llm_config import LLM_MODEL

def route_query(text):
    """
    Translates natural language into a structured JSON query for MongoDB/Vector search.
    """
    prompt = f"""
    You are a Search Intent Analyst. Your goal is to translate a user's search query into a structured JSON object for database filtering.
    
    FIELDS AVAILABLE:
    - vector_query (string): The core semantic topic (e.g., "paint booth", "hot air oven").
    - client (string): The company/client name mentioned.
    - project (string): The project name/ID mentioned.
    - machine_category (string): Industrial category from: PAINT BOOTH, HOT AIR OVEN, POWDER COATING BOOTH, SCRUBBER, ASU, AHU, etc.
    - power_hp (number): Numeric horsepower value.
    - technical_model (string): Specific model (e.g., "Down Draft", "Cross Draft", "Batch").
    - dimension_filters (object): Minimum/Maximum values for length_mm, width_mm, height_mm.
    
    RULES:
    1. Identify metadata for filtering.
    2. Extract only what is present in the text.
    3. Output ONLY a valid JSON object. No conversation.
    
    Example input: "Fetch files related to 14HP paint booths for BHARAT GEARS"
    Example output:
    {{
      "vector_query": "paint booth",
      "filters": {{
        "client": "BHARAT GEARS",
        "power_hp": 14,
        "machine_category": "PAINT BOOTH"
      }}
    }}
    
    User Query: {text}
    
    JSON Output:"""
    
    try:
        response = ollama.generate(
            model=LLM_MODEL,
            prompt=prompt,
            format="json"
        )
        return json.loads(response["response"])
    except Exception as e:
        print(f"Error routing query: {e}")
        return {"vector_query": text, "filters": {}}

def ask_llm(question, context):

    prompt = f"""
You are a document assistant.

Answer ONLY using the provided context.
If answer not found, say: Not found in documents.

Context:
{context}

Question:
{question}

Answer clearly with explanation:
"""

    try:
        response = ollama.chat(
            model=LLM_MODEL,
            messages=[{"role": "user", "content": prompt}]
        )
        return response["message"]["content"]
    except Exception as e:
        print(f"Error calling Ollama: {e}")
        return "Error: Could not retrieve answer from LLM."
