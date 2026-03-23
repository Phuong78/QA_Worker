import os
import logging
from qdrant_client import QdrantClient
from qdrant_client.http.models import Distance, VectorParams
from llama_index.core import VectorStoreIndex, Document, StorageContext, Settings
from llama_index.vector_stores.qdrant import QdrantVectorStore
from llama_index.embeddings.ollama import OllamaEmbedding
from llama_index.llms.ollama import Ollama

logger = logging.getLogger(__name__)

# Configure LlamaIndex to use Local Ollama for both LLM and Embeddings
Settings.embed_model = OllamaEmbedding(model_name="nomic-embed-text", base_url="http://localhost:11434")
Settings.llm = Ollama(model="qwen2.5:7b", request_timeout=120.0, base_url="http://localhost:11434")

# Connect to Podman Qdrant instance
QDRANT_HOST = "localhost"
QDRANT_PORT = 6333
COLLECTION_NAME = "qa_project_docs"

try:
    client = QdrantClient(host=QDRANT_HOST, port=QDRANT_PORT)
    # Ensure collection exists
    if not client.collection_exists(COLLECTION_NAME):
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(size=768, distance=Distance.COSINE),
        )
        logger.info(f"Created Qdrant collection: {COLLECTION_NAME}")
except Exception as e:
    logger.error(f"Failed to connect to Qdrant Vector DB: {e}")
    client = None

def get_vector_store():
    if not client:
        return None
    return QdrantVectorStore(client=client, collection_name=COLLECTION_NAME)

async def ingest_document(text: str, metadata: dict = None) -> bool:
    """
    Chunks text, creates embeddings, and stores them in Qdrant.
    """
    if not client:
        logger.error("Qdrant client not initialized. Cannot ingest document.")
        return False
        
    try:
        vector_store = get_vector_store()
        storage_context = StorageContext.from_defaults(vector_store=vector_store)
        
        doc = Document(text=text, metadata=metadata or {})
        
        # Uses standard LlamaIndex chunking (default is 1024 chunk size)
        # and nomic-embed-text for embeddings to push to Qdrant
        VectorStoreIndex.from_documents(
            [doc], 
            storage_context=storage_context,
            show_progress=True
        )
        logger.info(f"Successfully ingested document into Qdrant collection {COLLECTION_NAME}")
        return True
    except Exception as e:
        logger.error(f"Error during document ingestion: {e}")
        return False

async def retrieve_context(query: str, top_k: int = 5) -> str:
    """
    Retrieves the most mathematically relevant context from Qdrant 
    for the specific Intent/Requirement query.
    """
    if not client:
        return "[RAG Offline - Could not connect to Qdrant]"
        
    try:
        vector_store = get_vector_store()
        index = VectorStoreIndex.from_vector_store(vector_store)
        
        retriever = index.as_retriever(similarity_top_k=top_k)
        nodes = retriever.retrieve(query)
        
        context = "\n---\n".join([n.node.get_content() for n in nodes])
        return context
    except Exception as e:
        logger.error(f"Error during context retrieval: {e}")
        return ""
