from app.core.llm import call_ollama
from app.core.prompts import AD_HOC_TESTER_PROMPT

async def generate_adhoc_testcases(requirement_context: str) -> str:
    """
    Generates exploratory/ad-hoc edge cases based on the provided requirement.
    Uses the AD_HOC_TESTER_PROMPT to look for weird/negative user behavior.
    """
    if not requirement_context:
        return "Vui lòng cung cấp nội dung yêu cầu để mình săn lỗi ngầm nhé!"
        
    prompt_payload = AD_HOC_TESTER_PROMPT.format(requirement=requirement_context)
    
    # We use Qwen2.5 7B as the core engine
    result = await call_ollama(prompt_payload, model="qwen2.5:7b")
    
    return result
