import uuid
from typing import List, Dict, Any, Optional
from qdrant_client import QdrantClient
from qdrant_client.http import models
from qdrant_client.models import PointStruct
from fastapi import status
from app.config import QDRANT_HOST, QDRANT_PORT, VECTOR_SIZE, SCORE_THRESHOLD
from app.utils.logger import setup_logger

logger = setup_logger("QdrantHandler")

client = QdrantClient(host=QDRANT_HOST, port=QDRANT_PORT)


def create_collections(collection_name: str) -> bool:
    """
    Ensure collection exists; create if not.
    """
    if not isinstance(collection_name, str):
        raise ValueError("Collection name must be a string.")
    
    try:
        if not client.collection_exists(collection_name=collection_name):
            client.create_collection(
                collection_name=collection_name,
                hnsw_config=models.HnswConfigDiff(ef_construct=50),
                vectors_config=models.VectorParams(size=VECTOR_SIZE, distance=models.Distance.COSINE)
            )
            logger.info(f"Created collection '{collection_name}'")
        else:
            logger.info(f"Collection '{collection_name}' already exists.")
        # Searches filter on organization_id; an index keeps that fast. Idempotent.
        client.create_payload_index(
            collection_name=collection_name,
            field_name="organization_id",
            field_schema=models.PayloadSchemaType.KEYWORD,
        )
        return True
    except Exception as e:
        logger.error(f"Failed to create/check collection: {e}")
        return False


def _person_filter(key: str, value: str) -> models.Filter:
    return models.Filter(must=[models.FieldCondition(key=key, match=models.MatchValue(value=value))])


def _org_filter(organization_id: Optional[str]) -> Optional[models.Filter]:
    """Limit a search to one organization's people; None searches everyone (legacy cameras)."""
    return _person_filter("organization_id", organization_id) if organization_id else None


def delete_person(collection_name: str, key: str, value: str) -> int:
    """
    Remove every vector stored for this person (key = "employee_id" / "visitor_id").
    Returns how many vectors were removed.
    """
    count = client.count(collection_name=collection_name, count_filter=_person_filter(key, value), exact=True).count
    client.delete(
        collection_name=collection_name,
        points_selector=models.FilterSelector(filter=_person_filter(key, value)),
    )
    logger.info(f"Deleted {count} vector(s) for {key}={value} from '{collection_name}'")
    return count


def replace_person(collection_name: str, key: str, value: str, vectors: List[List[float]], timestamp: str,
                   organization_id: Optional[str] = None) -> dict:
    """
    Store a person's face vectors (one per enrollment photo), replacing whatever was
    stored before, so an updated photo doesn't leave the old face matchable.
    Raises on failure so the API answers with an error status.
    """
    payload = {key: value, "timestamp": timestamp}
    if organization_id:
        payload["organization_id"] = organization_id
    else:
        logger.warning(f"Storing {key}={value} without organization_id; org-scoped searches won't match it")
    points = [
        PointStruct(id=str(uuid.uuid4()), vector=vector, payload=payload)
        for vector in vectors
    ]
    delete_person(collection_name, key, value)
    client.upsert(collection_name=collection_name, points=points)
    ids = [p.id for p in points]
    logger.info(f"Stored {len(points)} vector(s) for {key}={value} in '{collection_name}'")
    return {
        "message": f"Stored {len(points)} vector(s)",
        "ids": ids,
        "status_code": status.HTTP_200_OK
    }


def add_data(collection_name: str, visitor_id: str, vectors: List[List[float]], timestamp: str,
             organization_id: Optional[str] = None) -> dict:
    """Store a visitor's face vectors (replaces previous ones)."""
    return replace_person(collection_name, "visitor_id", visitor_id, vectors, timestamp, organization_id)


def add_data_AMS(collection_name: str, employee_id: str, vectors: List[List[float]], timestamp: str,
                 organization_id: Optional[str] = None) -> dict:
    """Store an employee's face vectors (replaces previous ones)."""
    return replace_person(collection_name, "employee_id", employee_id, vectors, timestamp, organization_id)


# Points fetched per search, so the best match of a *different* person can be reported too
# (a person usually has several vectors, one per enrollment photo).
SEARCH_LIMIT = 10
_PERSON_KEYS = ("employee_id", "visitor_id")


def _person(point):
    payload = point.payload or {}
    for key in _PERSON_KEYS:
        if payload.get(key):
            return key, payload[key]
    return None, point.id


def _runner_up_score(points) -> Optional[float]:
    """Score of the best point that belongs to someone other than the top match, or None."""
    if not points:
        return None
    best_person = _person(points[0])
    for point in points[1:]:
        if _person(point) != best_person:
            return point.score
    return None


def _to_match(collection_name: str, points) -> Dict[str, Any]:
    """
    Turn the search results (best first) into a match response. A match requires the
    best score to clear SCORE_THRESHOLD; best_score is always reported so the
    threshold can be calibrated from logs. second_score is the best score of another
    person: when it is close to score, the face is ambiguous (two look-alikes, or a
    poor-quality face that resembles several people) and the caller should not trust it.
    """
    best = points[0] if points else None
    best_score = best.score if best else None
    second_score = _runner_up_score(points)

    if best is None or best.score < SCORE_THRESHOLD:
        logger.info(f"No match in '{collection_name}' (best_score={best_score}, threshold={SCORE_THRESHOLD})")
        return {
            "match_found": False,
            "id": None,
            "score": None,
            "best_score": best_score,
            "second_score": second_score,
            "payload": None
        }

    logger.info(f"Match in '{collection_name}' score={best.score:.3f}")
    return {
        "match_found": True,
        "id": best.id,
        "score": best.score,
        "best_score": best_score,
        "second_score": second_score,
        "payload": best.payload
    }


def single_retrieval(collection_name: str, query_vector: List[float],
                     organization_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Return the closest vector if it clears SCORE_THRESHOLD.
    With organization_id, only that organization's people are considered.
    """
    try:
        results = client.query_points(
            collection_name=collection_name,
            query=query_vector,
            query_filter=_org_filter(organization_id),
            limit=SEARCH_LIMIT,
            with_payload=True
        ).points
        return _to_match(collection_name, results)

    except Exception:
        logger.exception("Single retrieval failed")
        raise


def batch_retrieval(collection_name: str, query_vectors: List[List[float]],
                    organization_ids: Optional[List[Optional[str]]] = None) -> List[Dict[str, Any]]:
    """
    Best-match lookup for several vectors in one Qdrant request (e.g. every face in a
    frame). Returns one single_retrieval-style response per vector, in order.
    organization_ids (aligned with query_vectors) scopes each query to one organization.
    """
    try:
        organization_ids = organization_ids or [None] * len(query_vectors)
        batch_queries = [
            models.QueryRequest(query=vector, filter=_org_filter(org_id), limit=SEARCH_LIMIT, with_payload=True)
            for vector, org_id in zip(query_vectors, organization_ids)
        ]
        results = client.query_batch_points(collection_name=collection_name, requests=batch_queries)
        return [_to_match(collection_name, result.points) for result in results]

    except Exception as e:
        logger.error(f"Batch retrieval failed: {e}")
        raise


# def delete_collection(collection_name: str):
#     """
#     Delete an entire Qdrant collection (for dev/debug).
#     """
#     try:
#         client.delete_collection(collection_name=collection_name)
#         logger.warning(f"Deleted collection '{collection_name}'")
#     except Exception as e:
#         logger.error(f"Failed to delete collection: {e}")
#         raise
