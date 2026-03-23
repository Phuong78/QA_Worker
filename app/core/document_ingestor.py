import os
import httpx
import logging
import uuid

logger = logging.getLogger(__name__)

# Temporary directory for Discord attachments
TEMP_DIR = "/Users/phuongthanhnguyen/Documents/QA_Worker/cache"
os.makedirs(TEMP_DIR, exist_ok=True)

async def download_discord_attachment(url: str, filename: str) -> str:
    """
    Downloads an attachment from a Discord URL to the local cache directory.
    Support for Mobile QA workflow.
    """
    safe_filename = f"{uuid.uuid4().hex[:8]}_{filename}"
    filepath = os.path.join(TEMP_DIR, safe_filename)
    
    try:
        async with httpx.AsyncClient(timeout=60.0) as client:
            response = await client.get(url)
            response.raise_for_status()
            with open(filepath, "wb") as f:
                f.write(response.content)
        logger.info(f"Downloaded Discord attachment to {filepath}")
        return filepath
    except Exception as e:
        logger.error(f"Failed to download attachment {url}: {e}")
        return ""

def extract_text_from_file(filepath: str) -> str:
    """
    Extract text content from downloaded files.
    Full OCR and LlamaIndex PDF integration will be added in the RAG setup phase.
    """
    if not os.path.exists(filepath):
        return ""
        
    ext = os.path.splitext(filepath)[1].lower()
    
    # Handle plain text / markdown
    if ext in ['.txt', '.md', '.csv', '.json']:
        try:
            with open(filepath, 'r', encoding='utf-8') as f:
                return f.read()
        except Exception as e:
            logger.error(f"Error reading text file {filepath}: {e}")
            return ""
            
    # Handle PDF with PyMuPDF
    if ext == '.pdf':
        try:
            import fitz
            text = ""
            with fitz.open(filepath) as doc:
                for page in doc:
                    text += page.get_text("text") + "\n"
            return text.strip() if text.strip() else "[System: Warning - PDF contains no extractable text or is image-based.]"
        except ImportError:
            return "[System: PyMuPDF not installed for PDF reading.]"
        except Exception as e:
            logger.error(f"Error reading PDF {filepath}: {e}")
            return f"[System: Error reading PDF - {e}]"
            
    # Handle Images with EasyOCR
    if ext in ['.jpg', '.jpeg', '.png']:
        try:
            import easyocr
            # Note: For Mac M2, CPU mode is fast enough for small images. 
            # In production, we could load this reader once globally to save initialization time.
            reader = easyocr.Reader(['en', 'vi'], gpu=False) 
            result = reader.readtext(filepath, detail=0, paragraph=True)
            text = "\n".join(result)
            return text.strip() if text.strip() else "[System: Warning - OCR found no text in image.]"
        except ImportError:
            return "[System: EasyOCR not installed for Image reading.]"
        except Exception as e:
            logger.error(f"Error running OCR on image {filepath}: {e}")
            return f"[System: Error running OCR - {e}]"

    return f"[System: Unsupported file type: {ext}]"
