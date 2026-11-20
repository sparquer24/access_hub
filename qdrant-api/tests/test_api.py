"""
API tests for qdrant-api against an in-memory Qdrant (no server needed).

Run from access_hub/qdrant-api:
    pip install -r requirements.txt pytest httpx
    python -m pytest tests
"""
import sys
from pathlib import Path

import numpy as np
import pytest
from fastapi.testclient import TestClient
from qdrant_client import QdrantClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import app.services.qdrant_handler as handler  # noqa: E402
from app.config import COLLECTION_NAME, COLLECTION_NAME_AMS, SCORE_THRESHOLD  # noqa: E402
from main import app  # noqa: E402

DIM = 512


def unit(seed):
    v = np.random.default_rng(seed).normal(size=DIM)
    return (v / np.linalg.norm(v)).tolist()


def near(vec, noise, seed):
    """A vector with cosine similarity ~ 1/sqrt(1+noise^2) to vec."""
    v = np.array(vec) + noise * np.array(unit(seed))
    return (v / np.linalg.norm(v)).tolist()


@pytest.fixture
def client(monkeypatch):
    memory = QdrantClient(":memory:")
    monkeypatch.setattr(handler, "client", memory)
    with TestClient(app) as c:  # runs the startup hook, which creates both collections
        yield c


def count(collection, key, value):
    return handler.client.count(
        collection_name=collection, count_filter=handler._person_filter(key, value), exact=True
    ).count


class TestEnrollment:
    def test_single_embedding(self, client):
        r = client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(1)})
        assert r.status_code == 200
        assert count(COLLECTION_NAME_AMS, "employee_id", "e1") == 1

    def test_multiple_embeddings_one_per_photo(self, client):
        r = client.post("/embedding_AMS", json={"employee_id": "e1", "embeddings": [unit(1), unit(2), unit(3)]})
        assert r.status_code == 200
        assert len(r.json()["ids"]) == 3
        assert count(COLLECTION_NAME_AMS, "employee_id", "e1") == 3

    def test_reenrollment_replaces_previous_vectors(self, client):
        client.post("/embedding_AMS", json={"employee_id": "e1", "embeddings": [unit(1), unit(2), unit(3)]})
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(4)})
        assert count(COLLECTION_NAME_AMS, "employee_id", "e1") == 1

    def test_reenrollment_leaves_other_people_alone(self, client):
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(1)})
        client.post("/embedding_AMS", json={"employee_id": "e2", "embedding": unit(2)})
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(3)})
        assert count(COLLECTION_NAME_AMS, "employee_id", "e2") == 1

    def test_visitor_endpoint_uses_vms_collection(self, client):
        client.post("/embedding", json={"visitor_id": "v1", "embedding": unit(1)})
        assert count(COLLECTION_NAME, "visitor_id", "v1") == 1
        assert count(COLLECTION_NAME_AMS, "visitor_id", "v1") == 0

    @pytest.mark.parametrize("body", [
        {"employee_id": "e1"},
        {"employee_id": "e1", "embedding": []},
        {"employee_id": "e1", "embeddings": []},
        {"employee_id": "e1", "embeddings": [[]]},
    ])
    def test_missing_or_empty_embedding_rejected(self, client, body):
        assert client.post("/embedding_AMS", json=body).status_code == 422

    def test_storage_failure_returns_error_status(self, client, monkeypatch):
        # Previously errors came back as HTTP 200 with {"status_code": 500} in the body,
        # so enrollment reported success even though nothing was stored.
        def broken(*a, **k):
            raise RuntimeError("qdrant down")
        monkeypatch.setattr(handler.client, "upsert", broken)
        r = client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(1)})
        assert r.status_code == 500


class TestDelete:
    def test_delete_employee_removes_all_vectors(self, client):
        client.post("/embedding_AMS", json={"employee_id": "e1", "embeddings": [unit(1), unit(2)]})
        r = client.delete("/embedding_AMS/e1")
        assert r.status_code == 200 and r.json() == {"deleted": 2}
        assert count(COLLECTION_NAME_AMS, "employee_id", "e1") == 0

    def test_deleted_employee_no_longer_matches(self, client):
        face = unit(1)
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": face})
        client.delete("/embedding_AMS/e1")
        r = client.post("/retrieval/single_AMS", json={"embedding": near(face, 0.3, 9)})
        assert r.json()["match_found"] is False

    def test_delete_unknown_person_is_ok(self, client):
        r = client.delete("/embedding_AMS/nobody")
        assert r.status_code == 200 and r.json() == {"deleted": 0}

    def test_delete_visitor(self, client):
        client.post("/embedding", json={"visitor_id": "v1", "embedding": unit(1)})
        assert client.delete("/embedding/v1").json() == {"deleted": 1}


class TestRetrieval:
    def test_match_above_threshold(self, client):
        face = unit(1)
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": face})
        r = client.post("/retrieval/single_AMS", json={"embedding": near(face, 0.3, 9)}).json()
        assert r["match_found"] is True
        assert r["payload"]["employee_id"] == "e1"
        assert r["score"] >= SCORE_THRESHOLD

    def test_stranger_below_threshold_reports_best_score(self, client):
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(1)})
        r = client.post("/retrieval/single_AMS", json={"embedding": unit(99)}).json()
        assert r["match_found"] is False
        assert r["payload"] is None
        assert r["best_score"] is not None and r["best_score"] < SCORE_THRESHOLD

    def test_empty_collection(self, client):
        r = client.post("/retrieval/single_AMS", json={"embedding": unit(1)}).json()
        assert r == {"match_found": False, "id": None, "score": None, "best_score": None, "second_score": None,
                     "payload": None}

    def test_multi_photo_enrollment_matches_any_photo(self, client):
        frontal, left, right = unit(1), unit(2), unit(3)
        client.post("/embedding_AMS", json={"employee_id": "e1", "embeddings": [frontal, left, right]})
        r = client.post("/retrieval/single_AMS", json={"embedding": near(right, 0.3, 9)}).json()
        assert r["match_found"] is True and r["payload"]["employee_id"] == "e1"

    def test_batch_returns_one_result_per_face_in_order(self, client):
        a, b = unit(1), unit(2)
        client.post("/embedding_AMS", json={"employee_id": "a", "embedding": a})
        client.post("/embedding_AMS", json={"employee_id": "b", "embedding": b})
        queries = [near(b, 0.3, 7), unit(99), near(a, 0.3, 8)]
        r = client.post("/retrieval/batch_AMS", json=[{"embedding": q} for q in queries]).json()
        assert [x["match_found"] for x in r] == [True, False, True]
        assert [x["payload"]["employee_id"] for x in (r[0], r[2])] == ["b", "a"]

    def test_vms_batch_searches_vms_collection(self, client):
        face = unit(1)
        client.post("/embedding", json={"visitor_id": "v1", "embedding": face})
        client.post("/embedding_AMS", json={"employee_id": "e1", "embedding": unit(2)})
        r = client.post("/retrieval/batch", json=[{"embedding": near(face, 0.3, 9)}]).json()
        assert r[0]["payload"] == {"visitor_id": "v1", "timestamp": r[0]["payload"]["timestamp"]}


class TestRunnerUp:
    def test_second_score_is_best_other_person(self, client):
        face = unit(1)
        # e1 has two photos; the runner-up must be e2, not e1's second vector
        client.post("/embedding_AMS", json={"employee_id": "e1", "embeddings": [face, near(face, 0.1, 5)]})
        client.post("/embedding_AMS", json={"employee_id": "e2", "embedding": near(face, 0.5, 6)})
        r = client.post("/retrieval/single_AMS", json={"embedding": face}).json()
        assert r["match_found"] and r["payload"]["employee_id"] == "e1"
        assert r["second_score"] is not None and r["second_score"] < r["score"]
        e1_second = float(np.dot(face, near(face, 0.1, 5)))
        assert abs(r["second_score"] - e1_second) > 1e-3

    def test_second_score_none_when_only_one_person(self, client):
        face = unit(1)
        client.post("/embedding_AMS", json={"employee_id": "e1", "embeddings": [face, near(face, 0.1, 5)]})
        r = client.post("/retrieval/batch_AMS", json=[{"embedding": face}]).json()
        assert r[0]["second_score"] is None
