import os

QDRANT_HOST = os.getenv("QDRANT_HOST", "qdrant-api-container")
QDRANT_PORT = int(os.getenv("QDRANT_PORT", 8000))
# "-v2" collections hold embeddings of landmark-aligned faces with [-1, 1] input scaling.
# They are not comparable with the original (unaligned, /255) collections, so everyone
# must be re-enrolled into them (access_hub/backend/scripts/reenroll_faces.py).
COLLECTION_NAME = os.getenv("QDRANT_COLLECTION", "vector-embeddings-v2")
COLLECTION_NAME_AMS = os.getenv("QDRANT_COLLECTION_AMS", "vector-embeddings_AMS-v2")
VECTOR_SIZE = int(os.getenv("VECTOR_SIZE", 512))
# Minimum cosine similarity for a face to count as a match. ArcFace scores between
# two different people commonly reach 0.2-0.3, so a low value causes false matches.
# Calibrate against your cameras using the best_score logged for every search.
SCORE_THRESHOLD = float(os.getenv("QDRANT_SCORE_THRESHOLD", 0.40))
