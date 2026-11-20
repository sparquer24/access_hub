from fastapi import APIRouter, HTTPException
from app.models.search import Data, SearchRequest, DataAMS
from app.services.qdrant_handler import (
    add_data, add_data_AMS, delete_person, single_retrieval, batch_retrieval
)
from app.config import COLLECTION_NAME, COLLECTION_NAME_AMS
from app.utils.logger import setup_logger
from datetime import datetime, timezone

router = APIRouter()
logger = setup_logger("Qdrant-FastAPI")

@router.post("/embedding")
def add_embedding(data: Data):
    """
    Stores a visitor's face embedding(s), replacing any stored before.
    Payload format (one photo or several):
    {
        "visitor_id": UUID format,
        "embedding": [0.1, -0.2, ..., 0.4],
        // or "embeddings": [[...], [...]]
        "organization_id": "..."   // scopes later searches to this organization
    }
    """
    try:
        timestamp = datetime.now(timezone.utc).isoformat()
        return add_data(COLLECTION_NAME, data.visitor_id, data.vectors(), timestamp, data.organization_id)
    except Exception as e:
        logger.error(f"Error adding embedding: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/embedding_AMS")
def add_embedding_AMS(data: DataAMS):
    """
    Stores an employee's face embedding(s), replacing any stored before.
    Payload format (one photo or several):
    {
        "employee_id": UUID format,
        "embedding": [0.1, -0.2, ..., 0.4],
        // or "embeddings": [[...], [...]]
        "organization_id": "..."   // scopes later searches to this organization
    }
    """
    try:
        timestamp = datetime.now(timezone.utc).isoformat()
        return add_data_AMS(COLLECTION_NAME_AMS, data.employee_id, data.vectors(), timestamp, data.organization_id)
    except Exception as e:
        logger.error(f"Error adding embedding: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/embedding/{visitor_id}")
def delete_embedding(visitor_id: str):
    """Removes every stored face vector for a visitor (they can no longer be recognized)."""
    try:
        return {"deleted": delete_person(COLLECTION_NAME, "visitor_id", visitor_id)}
    except Exception as e:
        logger.error(f"Error deleting embeddings for visitor {visitor_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/embedding_AMS/{employee_id}")
def delete_embedding_AMS(employee_id: str):
    """Removes every stored face vector for an employee (they can no longer be recognized)."""
    try:
        return {"deleted": delete_person(COLLECTION_NAME_AMS, "employee_id", employee_id)}
    except Exception as e:
        logger.error(f"Error deleting embeddings for employee {employee_id}: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/retrieval/single")
def search_single(req: SearchRequest):
    """
    Returns the most similar vector match from Qdrant.
    Payload format:
    {
        "embedding": [0.1, -0.2, ..., 0.4],
        "organization_id": "..."   // optional: only match people of this organization
    }
    """
    try:
        return single_retrieval(COLLECTION_NAME, req.embedding, req.organization_id)
    except Exception as e:
        logger.error(f"Error retrieving match: {e}")
        raise HTTPException(status_code=500, detail=str(e))
    
@router.post("/retrieval/single_AMS")
def search_single(req: SearchRequest):
    """
    Returns the most similar vector match from Qdrant.
    Payload format:
    {
        "embedding": [0.1, -0.2, ..., 0.4],
        "organization_id": "..."   // optional: only match people of this organization
    }
    """
    try:
        return single_retrieval(COLLECTION_NAME_AMS, req.embedding, req.organization_id)
    except Exception as e:
        logger.error(f"Error retrieving match: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/retrieval/batch")
def search_batch(req: list[SearchRequest]):
    """
    Returns the closest matches for multiple embeddings.
    Payload format:
    [
        {"embedding": [...], "organization_id": "..."},
        {"embedding": [...], "organization_id": "..."}
    ]
    """
    try:
        embeddings = [r.embedding for r in req]
        return batch_retrieval(COLLECTION_NAME, embeddings, [r.organization_id for r in req])
    except Exception as e:
        logger.error(f"Error in batch retrieval: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/retrieval/batch_AMS")
def search_batch_AMS(req: list[SearchRequest]):
    """
    Batch version of /retrieval/single_AMS: one response per embedding, in order.
    Payload format:
    [
        {"embedding": [...], "organization_id": "..."},
        {"embedding": [...], "organization_id": "..."}
    ]
    """
    try:
        embeddings = [r.embedding for r in req]
        return batch_retrieval(COLLECTION_NAME_AMS, embeddings, [r.organization_id for r in req])
    except Exception as e:
        logger.error(f"Error in AMS batch retrieval: {e}")
        raise HTTPException(status_code=500, detail=str(e))
