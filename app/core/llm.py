import httpx
import logging

logger = logging.getLogger(__name__)

async def call_ollama(prompt: str, model: str = "qwen2.5:7b") -> str:
    """
    Core function to communicate with Local Ollama Engine on the Mac.
    Includes the keep_alive=5m policy to prevent Out of Memory (OOM) errors.
    """
    url = "http://localhost:11434/api/generate"
    payload = {
        "model": model,
        "prompt": prompt,
        "stream": False,
        "keep_alive": "5m"  # Auto-unload from RAM after 5 minutes of inactivity
    }
    
    try:
        # Long timeout allowed for LLM reasoning
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(url, json=payload)
            response.raise_for_status()
            data = response.json()
            return data.get("response", "")
    except Exception as e:
        logger.error(f"Error calling Local Ollama: {e}")
        return "🚨 Xin lỗi, Bot đang gặp sự cố kết nối với AI Engine lõi (Ollama). Vui lòng thử lại sau."
