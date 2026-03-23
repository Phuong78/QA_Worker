from app.core.prompts import ARCH_DESIGNER_PROMPT
from app.core.llm import call_ollama

async def design_system_architecture(requirement: str) -> str:
    """
    Agent responsible for proposing system architecture components based on feature requirements.
    """
    prompt = ARCH_DESIGNER_PROMPT.format(
        requirement=requirement
    )
    
    return await call_ollama(prompt, model="qwen2.5:7b")
