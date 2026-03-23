import logging
from app.core.llm import call_ollama
from app.core.prompts import REQUIREMENT_ANALYZER_PROMPT, VIETNAMESE_PERSONA

logger = logging.getLogger(__name__)

async def generate_qa_checklist(requirement_text: str) -> str:
    """
    Agent responsible for analyzing requirements and generating a QA Checklist.
    """
    prompt = REQUIREMENT_ANALYZER_PROMPT.format(
        persona=VIETNAMESE_PERSONA,
        document=requirement_text
    )
    
    logger.info("Generating QA Checklist...")
    response = await call_ollama(prompt, model="qwen2.5:7b")
    return response
