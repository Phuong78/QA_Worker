from fastapi import APIRouter, BackgroundTasks, Request
from pydantic import BaseModel
from typing import Optional
import asyncio
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

api_router = APIRouter()

import httpx
from app.agents.dispatcher import route_task

async def process_qa_task(payload: dict):
    """
    Background task processing QA requests using NLP Router.
    """
    logger.info(f"Background processing started for payload: {payload}")
    
    try:
        reply = await route_task(payload)
        logger.info(f"Task completed successfully.")
        
        # Send a webhook back to Discord/OpenClaw if url is provided
        webhook_url = payload.get("webhook_url") or payload.get("response_url")
        if webhook_url:
            async with httpx.AsyncClient(timeout=30.0) as client:
                await client.post(webhook_url, json={"content": reply})
        else:
            logger.warning("No webhook_url provided in payload. Could not send result to Discord.")
    except Exception as e:
        logger.error(f"Error processing async task: {e}")

@api_router.post("/dispatch")
async def dispatch_task(request: Request, background_tasks: BackgroundTasks):
    """
    Entry point for OpenClaw/Discord requests.
    Accepts the request and immediately returns 202 Accepted to prevent Discord timeout.
    """
    try:
        payload = await request.json()
    except Exception:
        payload = {}
        
    # Queue the actual processing in the background
    background_tasks.add_task(process_qa_task, payload)
    
    # Return immediately to satisfy Discord's 3-second timeout requirement
    return {
        "status": "processing",
        "message": "⏳ Tiếp nhận yêu cầu: Đang đọc tài liệu và phân tích..."
    }

class ChatPayload(BaseModel):
    content: str
    source: str = "web"
    intent_override: str = None

@api_router.post("/chat")
async def sync_chat_task(payload: ChatPayload):
    """
    Synchronous endpoint for the Web UI. Dispatches the text normally 
    but blocks until the LLM replies to display instantly on frontend.
    """
    reply = await route_task({"content": payload.content})
    return {"reply": reply}

from fastapi import UploadFile, File
from fastapi.responses import JSONResponse

@api_router.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    """
    Direct endpoint for Web UI drag-and-drop file ingestion.
    """
    import os
    import uuid
    from app.core.document_ingestor import extract_text_from_file, TEMP_DIR
    from app.core.rag import ingest_document
    
    try:
        safe_filename = f"{uuid.uuid4().hex[:8]}_{file.filename}"
        filepath = os.path.join(TEMP_DIR, safe_filename)
        
        with open(filepath, "wb") as buffer:
            content = await file.read()
            buffer.write(content)
            
        extracted_text = extract_text_from_file(filepath)
        if extracted_text and not extracted_text.startswith("[System:"):
            # This is where LlamaIndex crashes on Python 3.14
            success = await ingest_document(extracted_text, metadata={"source": file.filename})
            if success:
                return {"message": f"Hệ thống đã đọc và ghi nhớ thành công nội dung của `{file.filename}`"}
                
        # Clean up fallback if failure
        return JSONResponse(status_code=400, content={"message": f"Lỗi trích xuất (Không tìm thấy text): {extracted_text}"})
        
    except Exception as e:
        logger.error(f"Full backend error during upload: {str(e)}")
        # Return a clean JSON response instead of FastAPI's default HTML 500
        error_msg = str(e)
        if "id_" in error_msg and "default_factory" in error_msg:
            error_msg = "LlamaIndex (AI Engine) không tương thích với Python 3.14. Xin hãy hạ phiên bản xuống Python 3.11 hoặc 3.12 theo hướng dẫn."
        return JSONResponse(status_code=500, content={"message": f"Lỗi hệ thống: {error_msg}"})

import subprocess
import json

@api_router.get("/containers")
async def get_container_status():
    """
    Fetch the list and status of all Podman containers.
    """
    try:
        # Require formatted JSON output from podman
        result = subprocess.run(["podman", "ps", "-a", "--format", "json"], capture_output=True, text=True, check=True)
        containers = json.loads(result.stdout)
        
        # Format for UI
        ui_data = []
        for c in containers:
            status_text = c.get("State", "unknown")
            is_running = status_text.lower() == "running"
            
            ui_data.append({
                "id": c.get("Id")[:12],
                "name": c.get("Names")[0] if c.get("Names") else "Unnamed",
                "image": c.get("ImagePrefix", "") + c.get("Image", "Unknown"),
                "status": "Running" if is_running else "Stopped",
                "status_color": "var(--success)" if is_running else "var(--error)",
                "created": c.get("Created", "N/A"),
                "raw_state": status_text
            })
            
        return {"status": "ok", "containers": ui_data}
    except Exception as e:
        logger.error(f"Failed to fetch container status: {e}")
        return JSONResponse(status_code=500, content={"message": f"Lỗi đọc Podman: {str(e)}"})

class ContainerActionPayload(BaseModel):
    container_name: str

@api_router.post("/containers/{action}")
async def manage_container(action: str, payload: ContainerActionPayload):
    """
    Start, stop, or restart a specific Podman container.
    """
    valid_actions = ["start", "stop", "restart"]
    if action not in valid_actions:
        return JSONResponse(status_code=400, content={"message": "Hành động không hợp lệ."})
        
    try:
        # Run the podman command securely
        logger.info(f"Executing podman command: podman {action} {payload.container_name}")
        result = subprocess.run(["podman", action, payload.container_name], capture_output=True, text=True)
        
        if result.returncode == 0:
            return {"status": "ok", "message": f"Đã {action} container '{payload.container_name}' thành công."}
        else:
            return JSONResponse(status_code=500, content={"message": f"Command lỗi: {result.stderr}"})
    except Exception as e:
        logger.error(f"Failed to perform container action {action}: {e}")
        return JSONResponse(status_code=500, content={"message": f"Lỗi Server: {str(e)}"})

# =====================================================================
# TICKET & WORKSPACE MANAGEMENT (PHASE 9)
# =====================================================================
from sqlalchemy.orm import Session
from fastapi import Depends
from app.db.database import get_db
from app.db.models import Ticket, TestPlan, ChecklistItem, TestCase

class TicketCreate(BaseModel):
    title: str
    description: str = ""

@api_router.get("/tickets")
async def get_tickets(db: Session = Depends(get_db)):
    """Fetch all tickets (latest 9)."""
    tickets = db.query(Ticket).order_by(Ticket.updated_at.desc()).limit(9).all()
    return [{"id": t.id, "title": t.title, "status": t.status, "deadline": t.deadline} for t in tickets]

@api_router.get("/tickets/search/{query}")
async def search_tickets(query: str, db: Session = Depends(get_db)):
    """Search tickets by title."""
    tickets = db.query(Ticket).filter(Ticket.title.contains(query)).order_by(Ticket.updated_at.desc()).all()
    return [{"id": t.id, "title": t.title, "status": t.status, "deadline": t.deadline} for t in tickets]

@api_router.post("/tickets")
async def create_ticket(payload: TicketCreate, db: Session = Depends(get_db)):
    """Create a new ticket workspace."""
    new_ticket = Ticket(title=payload.title, description=payload.description)
    db.add(new_ticket)
    db.commit()
    db.refresh(new_ticket)
    return {"id": new_ticket.id, "title": new_ticket.title, "status": new_ticket.status}

@api_router.get("/tickets/{ticket_id}")
async def get_ticket_detail(ticket_id: int, db: Session = Depends(get_db)):
    """Get full details of a specific ticket including all its artifacts."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return JSONResponse(status_code=404, content={"message": "Ticket not found"})
        
    return {
        "id": ticket.id,
        "title": ticket.title,
        "description": ticket.description,
        "status": ticket.status,
        "last_update_comment": ticket.last_update_comment,
        "updated_at": ticket.updated_at.isoformat() if ticket.updated_at else None,
        "testplans": [{"id": p.id, "content": p.content, "comment": p.comment} for p in ticket.testplans],
        "checklists": [{"id": c.id, "content": c.content, "is_done": c.is_done, "timeline": c.timeline, "comment": c.comment} for c in ticket.checklists],
        "testcases": [{"id": tc.id, "title": tc.title, "type": tc.test_type, "expected": tc.expected_result, "steps": tc.steps, "comment": tc.comment} for tc in ticket.testcases]
    }

class TicketUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    last_update_comment: Optional[str] = None
    status: Optional[str] = None

@api_router.put("/tickets/{ticket_id}")
async def update_ticket(ticket_id: int, payload: TicketUpdate, db: Session = Depends(get_db)):
    """Update ticket details and comment."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return JSONResponse(status_code=404, content={"message": "Ticket not found"})
        
    if payload.title is not None: ticket.title = payload.title
    if payload.description is not None: ticket.description = payload.description
    if payload.last_update_comment is not None: ticket.last_update_comment = payload.last_update_comment
    if payload.status is not None: ticket.status = payload.status
    
    db.commit()
    return {"status": "ok", "message": "Ticket updated"}

@api_router.delete("/tickets/{ticket_id}")
async def delete_ticket(ticket_id: int, db: Session = Depends(get_db)):
    """Delete a ticket and all its cascaded generated outputs."""
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return JSONResponse(status_code=404, content={"message": "Ticket not found"})
        
    db.delete(ticket)
    db.commit()
    return {"status": "ok", "message": "Ticket deleted"}

# --- Ticket Associated Artifacts ---

class TestPlanCreate(BaseModel):
    content: str
    
@api_router.post("/tickets/{ticket_id}/testplans")
async def add_testplan(ticket_id: int, payload: TestPlanCreate, db: Session = Depends(get_db)):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket: return JSONResponse(status_code=404, content={"message": "Ticket not found"})
    tp = TestPlan(ticket_id=ticket.id, content=payload.content)
    db.add(tp)
    db.commit()
    db.refresh(tp)
    return {"id": tp.id}

class TestPlanUpdate(BaseModel):
    content: Optional[str] = None
    comment: Optional[str] = None

@api_router.put("/tickets/testplans/{plan_id}")
async def update_testplan(plan_id: int, payload: TestPlanUpdate, db: Session = Depends(get_db)):
    tp = db.query(TestPlan).filter(TestPlan.id == plan_id).first()
    if not tp: return JSONResponse(status_code=404, content={"message": "Not found"})
    if payload.content is not None: tp.content = payload.content
    if payload.comment is not None: tp.comment = payload.comment
    db.commit()
    return {"status": "ok"}

class ChecklistItemCreate(BaseModel):
    content: str
    timeline: Optional[str] = None

@api_router.post("/tickets/{ticket_id}/checklists")
async def add_checklist_item(ticket_id: int, payload: ChecklistItemCreate, db: Session = Depends(get_db)):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return JSONResponse(status_code=404, content={"message": "Ticket not found"})
        
    item = ChecklistItem(ticket_id=ticket.id, content=payload.content, timeline=payload.timeline)
    db.add(item)
    db.commit()
    db.refresh(item)
    return {"id": item.id, "content": item.content, "is_done": item.is_done, "timeline": item.timeline}

class ChecklistItemUpdate(BaseModel):
    content: Optional[str] = None
    timeline: Optional[str] = None
    comment: Optional[str] = None
    is_done: Optional[bool] = None

@api_router.put("/tickets/checklists/{item_id}")
async def update_checklist_item(item_id: int, payload: ChecklistItemUpdate, db: Session = Depends(get_db)):
    item = db.query(ChecklistItem).filter(ChecklistItem.id == item_id).first()
    if not item:
        return JSONResponse(status_code=404, content={"message": "Item not found"})
        
    if payload.is_done is not None: item.is_done = payload.is_done
    if payload.content is not None: item.content = payload.content
    if payload.timeline is not None: item.timeline = payload.timeline
    if payload.comment is not None: item.comment = payload.comment
    
    db.commit()
    return {"id": item.id, "is_done": item.is_done}

@api_router.delete("/tickets/checklists/{item_id}")
async def delete_checklist_item(item_id: int, db: Session = Depends(get_db)):
    item = db.query(ChecklistItem).filter(ChecklistItem.id == item_id).first()
    if item:
        db.delete(item)
        db.commit()
    return {"status": "ok"}

class TestCaseCreate(BaseModel):
    title: str
    test_type: str = "BDD"
    precondition: str = ""
    steps: str
    expected_result: str

@api_router.post("/tickets/{ticket_id}/testcases")
async def add_testcase(ticket_id: int, payload: TestCaseCreate, db: Session = Depends(get_db)):
    ticket = db.query(Ticket).filter(Ticket.id == ticket_id).first()
    if not ticket:
        return JSONResponse(status_code=404, content={"message": "Ticket not found"})
        
    tc = TestCase(
        ticket_id=ticket.id, 
        title=payload.title,
        test_type=payload.test_type,
        precondition=payload.precondition,
        steps=payload.steps,
        expected_result=payload.expected_result
    )
    db.add(tc)
    db.commit()
    db.refresh(tc)
    return {"id": tc.id, "title": tc.title, "type": tc.test_type}

class TestCaseUpdate(BaseModel):
    title: Optional[str] = None
    steps: Optional[str] = None
    expected_result: Optional[str] = None
    comment: Optional[str] = None

@api_router.put("/tickets/testcases/{tc_id}")
async def update_testcase(tc_id: int, payload: TestCaseUpdate, db: Session = Depends(get_db)):
    tc = db.query(TestCase).filter(TestCase.id == tc_id).first()
    if not tc: return JSONResponse(status_code=404, content={"message": "Not found"})
    if payload.title is not None: tc.title = payload.title
    if payload.steps is not None: tc.steps = payload.steps
    if payload.expected_result is not None: tc.expected_result = payload.expected_result
    if payload.comment is not None: tc.comment = payload.comment
    db.commit()
    return {"status": "ok"}

@api_router.delete("/tickets/testcases/{tc_id}")
async def delete_testcase(tc_id: int, db: Session = Depends(get_db)):
    tc = db.query(TestCase).filter(TestCase.id == tc_id).first()
    if tc:
        db.delete(tc)
        db.commit()
    return {"status": "ok"}


