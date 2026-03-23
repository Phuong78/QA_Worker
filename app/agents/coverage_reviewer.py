import logging
from app.core.llm import call_ollama
from app.core.prompts import COVERAGE_REVIEWER_PROMPT, VIETNAMESE_PERSONA

logger = logging.getLogger(__name__)

async def review_test_coverage(requirement_text: str, generated_testcases: str) -> str:
    """
    Self-Check Agent responsible for reviewing coverage and suggesting missing test cases.
    """
    prompt = COVERAGE_REVIEWER_PROMPT.format(
        persona=VIETNAMESE_PERSONA,
        requirement=requirement_text,
        test_cases=generated_testcases
    )
    
    logger.info("Executing Self-Check (Coverage Reviewer) Agent...")
    response = await call_ollama(prompt, model="qwen2.5:7b")
    return response
