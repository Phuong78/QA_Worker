import logging
from app.core.llm import call_ollama
from app.core.prompts import VIETNAMESE_PERSONA

logger = logging.getLogger(__name__)

async def analyze_intent(user_message: str) -> str:
    """
    NLP Router: Determines what the user wants to do based on natural language input.
    """
    if not user_message:
        return 'chat'

    prompt = f"""
    Bạn là một intent router (bộ định tuyến ý định). Người dùng nói: "{user_message}"
    Hãy phân loại câu nói trên phân loại rõ ràng nhất.
    Chỉ trả về 1 trong các OUTPUT_KEY sau đây, KHÔNG viết thêm bất kỳ text giả thích nào:
    - analyze_req (Phân tích requirement/tài liệu, tìm ambiguity)
    - design_tc (Viết test case BDD chuẩn)
    - adhoc_tc (Viết test case dị thường, exploratory testing)
    - risk_analysis (Phân tích rủi ro, coverage)
    - plan_qa (Kế hoạch QA, tạo checklist)
    - chat (Hỏi đáp bình thường, chào hỏi)
    
    OUTPUT_KEY:
    """
    response = await call_ollama(prompt, model="qwen2.5:7b")
    res_clean = response.strip().lower()
    
    keys = ['analyze_req', 'design_tc', 'adhoc_tc', 'risk_analysis', 'plan_qa', 'chat']
    for key in keys:
        if key in res_clean:
            return key
    return 'chat'

async def route_task(payload: dict) -> str:
    """
    Main orchestration function that routes tasks to specific QA Agents.
    """
    import os
    from app.core.document_ingestor import download_discord_attachment, extract_text_from_file
    from app.core.rag import ingest_document, retrieve_context
    
    # 1. Handle File Upload / Ingestion first
    attachment_url = payload.get("attachment_url") or payload.get("file_url")
    if attachment_url:
        logger.info(f"Detected attachment URL: {attachment_url}. Starting Ingestion workflow.")
        filename = payload.get("filename", "uploaded_doc")
        filepath = await download_discord_attachment(attachment_url, filename)
        
        if filepath:
            extracted_text = extract_text_from_file(filepath)
            if extracted_text and not extracted_text.startswith("[System:"):
                success = await ingest_document(extracted_text, metadata={"source": filename})
                if success:
                    return f"✅ Đã tải và học xong tài liệu `{filename}`. Bạn có thể yêu cầu phân tích hoặc viết Test Case ngay bây giờ."
                else:
                    return f"❌ Lỗi khi lưu tài liệu `{filename}` vào Vector DB."
            elif extracted_text.startswith("[System:"):
                # Stub response for MVP OCR / PDF
                return f"⚠️ {extracted_text}\nTính năng này đang được cài đặt model AI xử lý nền."
            else:
                return f"❌ Lỗi: Không thể trích xuất chữ từ tập tin {filename}."

    # 2. NLP Routing for regular text requests
    user_message = payload.get("content", "")
    logger.info(f"Routing user message: {user_message}")
    
    intent_override = payload.get("intent_override")
    if intent_override:
        intent = intent_override
        logger.info(f"Using explicitly requested UI intent: {intent}")
    else:
        intent = await analyze_intent(user_message)
        logger.info(f"NLP Engine detected intent: {intent}")
    
    if intent == 'chat':
        # Default conversational response using QA Persona
        prompt = f"{VIETNAMESE_PERSONA}\n\nNgười dùng mới hỏi/nói: {user_message}\nHãy trả lời họ bằng tiếng Việt đầy đủ:"
        result = await call_ollama(prompt)
        return result
    
    # Import agents here to avoid circular imports during startup
    from app.agents.qa_checklist import generate_qa_checklist
    from app.agents.testcase_generator import generate_testcases
    from app.agents.coverage_reviewer import review_test_coverage
    
    # Retrieve contextual knowledge from Qdrant Vector DB
    logger.info("Retrieving background context from Qdrant...")
    retrieved_content = await retrieve_context(user_message, top_k=3)
    
    if not retrieved_content.strip() or retrieved_content == "[RAG Offline - Could not connect to Qdrant]":
        logger.warning("No context found in DB. Falling back to simple user message.")
        document_context = user_message
    else:
        document_context = f"Context from Project Documents:\n{retrieved_content}\n\nUser Request: {user_message}"
    
    if intent == 'plan_qa':
        return await generate_qa_checklist(document_context)
    elif intent == 'analyze_data':
        from app.agents.data_analyzer import analyze_data_structure
        return await analyze_data_structure(document_context)
    elif intent == 'design_arch':
        from app.agents.architecture_designer import design_system_architecture
        return await design_system_architecture(document_context)
    elif intent == 'adhoc_tc':
        from app.agents.adhoc_tester import generate_adhoc_testcases
        return await generate_adhoc_testcases(document_context)
    elif intent in ['design_tc', 'analyze_req', 'risk_analysis']:
        # Unified flow for test cases and analysis for MVP
        custom_examples = payload.get("custom_examples", "")
        testcases = await generate_testcases(document_context, custom_examples)
        
        logger.info("Running Self-Check layer...")
        coverage_report = await review_test_coverage(document_context, testcases)
        
        return f"**[Test Cases Generated]**\n\n{testcases}\n\n---\n**[Self-Check Review Report]**\n\n{coverage_report}"
    
    return f"Đã nhận diện ý định của bạn: **{intent}**. Tính năng chuyên sâu này đang được Dev ghép nối với hệ thống Core RAG."
