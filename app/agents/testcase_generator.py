import logging
from app.core.llm import call_ollama
from app.core.prompts import TEST_CASE_BDD_PROMPT, TEST_CASE_FEW_SHOT_PROMPT

logger = logging.getLogger(__name__)

from typing import Optional

async def generate_testcases(requirement_text: str, custom_examples: Optional[str] = None) -> str:
    """
    Test Case Generation Agent.
    Implements dynamic styling: Few-shot if examples provided, else BDD default.
    """
    if custom_examples and custom_examples.strip():
        logger.info("Using Few-Shot Prompting format for test cases.")
        prompt = TEST_CASE_FEW_SHOT_PROMPT.format(
            requirement=requirement_text,
            examples=custom_examples
        )
    else:
        logger.info("Using Modern BDD/Gherkin standard format for test cases.")
        prompt = TEST_CASE_BDD_PROMPT.format(
            requirement=requirement_text
        )
        
    response = await call_ollama(prompt, model="qwen2.5:7b")
    return response
