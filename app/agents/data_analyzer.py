from app.core.prompts import DATA_ANALYZER_PROMPT, VIETNAMESE_PERSONA
from app.core.llm import call_ollama

async def analyze_data_structure(document_context: str) -> str:
    """
    Agent responsible for analyzing data structures, JSON schemas, or inputs for missing edges/validation rules.
    """
    prompt = DATA_ANALYZER_PROMPT.format(
        persona=VIETNAMESE_PERSONA,
        document=document_context
    )
    
    return await call_ollama(prompt, model="qwen2.5:7b")
