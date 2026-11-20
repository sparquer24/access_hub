"""
Shared enrollment pipeline: one photo -> one 512-D prototype embedding.

  1. Detect faces (YOLO) and take the largest one (the person being enrolled).
  2. Align it to the ArcFace 112x112 layout using SCRFD landmarks (face_align.py),
     exactly as the live face_recognizer does.
  3. Embed the aligned face plus gentle augmentations in one batched model call.
  4. Drop outlier embeddings and average the rest, weighted by image quality.

Used by both AMS (employee) and VMS (visitor) enrollment. A person can be enrolled
from several photos (e.g. frontal, slightly left, slightly right): each photo becomes
its own vector, and live matching takes the closest one, which helps a lot for
faces seen at an angle.
"""
import base64
import io
import threading

import albumentations as A
import cv2
import numpy as np
import requests
from PIL import Image

from app.utils.arcface import FaceEmbedder
from app.utils.detector import ObjectDetector
from app.utils.face_align import FaceAligner

_lock = threading.Lock()
_detector = None
_embedder = None
_aligner = None


def _models():
    """Lazy-load the models once; enrollments run in background threads."""
    global _detector, _embedder, _aligner
    with _lock:
        if _detector is None:
            _detector = ObjectDetector()
        if _embedder is None:
            _embedder = FaceEmbedder()
        if _aligner is None:
            _aligner = FaceAligner(providers=["CPUExecutionProvider"])
    return _detector, _embedder, _aligner


def calculate_brightness_bgr(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    return float(np.mean(gray))


def calculate_sharpness_bgr(image_bgr):
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


def l2_normalize(x, eps=1e-12):
    n = np.linalg.norm(x, axis=-1, keepdims=True)
    return x / np.maximum(n, eps)


# Gentle, identity-preserving augmentations of the aligned face. The small
# shift/scale/rotate also simulates the landmark jitter seen on live cameras.
AUGMENTOR = A.Compose(
    [
        A.HorizontalFlip(p=0.5),
        A.RandomBrightnessContrast(brightness_limit=0.20, contrast_limit=0.20, p=0.7),
        A.ShiftScaleRotate(
            shift_limit=0.02,
            scale_limit=0.05,
            rotate_limit=8,
            border_mode=cv2.BORDER_REFLECT_101,
            p=0.5,
        ),
    ],
    p=1.0,
)


def _robust_minmax(x):
    lo, hi = np.percentile(x, 5), np.percentile(x, 95)
    if hi <= lo:
        return np.ones_like(x)
    return np.clip((x - lo) / (hi - lo), 0, 1)


def build_face_prototype(frame_rgb, logger, log_prefix="[ENROLL]", num_variants=25):
    """Returns an L2-normalised (512,) prototype, or None if no usable face was found."""
    detector, embedder, aligner = _models()
    frame_bgr = cv2.cvtColor(frame_rgb, cv2.COLOR_RGB2BGR)

    bboxes = [b for b in detector.detect(frame_bgr) if b and len(b) == 4]
    logger.info(f"{log_prefix} Detected {len(bboxes)} face(s)")
    if not bboxes:
        return None

    # Largest face = the person being enrolled, not someone in the background
    x_center, y_center, w, h = max(bboxes, key=lambda b: b[2] * b[3])
    box = (x_center - w / 2, y_center - h / 2, x_center + w / 2, y_center + h / 2)

    aligned = aligner.align(frame_bgr, box)
    if aligned is None:
        logger.warning(f"{log_prefix} No facial landmarks found (face turned away, blurred or covered)")
        return None
    logger.info(f"{log_prefix} Face aligned to {aligned.shape}")

    faces = [aligned] + [AUGMENTOR(image=aligned)["image"] for _ in range(num_variants)]
    embs = embedder.get_embeddings(faces)
    if embs is None or embs.shape != (len(faces), 512):
        logger.warning(f"{log_prefix} Embedding failed")
        return None
    embs = l2_normalize(embs)

    # Drop outliers far from the provisional centroid
    c0 = l2_normalize(embs.mean(axis=0))
    sims = embs @ c0
    thr = max(float(sims.mean()) - 2 * float(sims.std()), 0.55)
    keep_idx = np.where(sims >= thr)[0]
    if keep_idx.size == 0:
        keep_idx = np.argsort(sims)[-5:]
    logger.info(f"{log_prefix} Kept {len(keep_idx)}/{len(embs)} embeddings (thr={thr:.3f})")

    # Quality-weighted mean (brightness + sharpness)
    brightness = np.array([calculate_brightness_bgr(faces[i]) for i in keep_idx])
    sharpness = np.array([calculate_sharpness_bgr(faces[i]) for i in keep_idx])
    q = 0.5 * _robust_minmax(brightness) + 0.5 * _robust_minmax(sharpness)
    q_sum = float(q.sum())
    q = q / q_sum if q_sum > 1e-9 else np.ones_like(q) / len(q)

    return l2_normalize((embs[keep_idx] * q[:, None]).sum(axis=0))


# Photos beyond this add little and slow enrollment down.
MAX_ENROLL_PHOTOS = 5


def decode_image_b64(img_b64):
    """Base64 (optionally a data: URL) -> RGB numpy array."""
    if img_b64.startswith("data:"):
        img_b64 = img_b64.split(",", 1)[1]
    pil = Image.open(io.BytesIO(base64.b64decode(img_b64))).convert("RGB")
    return np.array(pil)


def enroll_photos(entity_id, photos_b64, url, id_key, logger, log_prefix, organization_id=None, result=None):
    """
    Build one prototype per usable photo and store them all for this person in a
    single request (replacing anything stored before). Photos without a usable face
    are skipped. Returns True when at least one vector was stored.
    organization_id is stored with the vectors so cameras only match their own organization's people.
    result (optional dict) receives 'photos', 'stored' and, on failure, 'reason' for the UI.
    """
    result = result if result is not None else {}
    photos_b64 = [p for p in photos_b64 if p][:MAX_ENROLL_PHOTOS]
    result['photos'] = len(photos_b64)
    logger.info(f"{log_prefix} Enrolling {id_key}={entity_id} (organization_id={organization_id}) from {len(photos_b64)} photo(s)")

    prototypes = []
    for n, photo in enumerate(photos_b64, 1):
        prefix = f"{log_prefix}[photo {n}/{len(photos_b64)}]"
        try:
            frame_rgb = decode_image_b64(photo)
        except Exception as e:
            logger.warning(f"{prefix} Could not decode image: {e}")
            continue
        proto = build_face_prototype(frame_rgb, logger, log_prefix=prefix)
        if proto is None:
            logger.warning(f"{prefix} No usable face; photo skipped")
            continue
        prototypes.append(proto)

    if not prototypes:
        logger.warning(f"{log_prefix} ABORT - no usable face in any photo for {id_key}={entity_id}")
        result['reason'] = 'No clear face found in the photo. Use a well-lit, front-facing photo of one person.'
        return False

    logger.info(f"{log_prefix} Pushing {len(prototypes)} vector(s) to {url}")
    r = requests.post(
        url,
        json={id_key: entity_id, "organization_id": organization_id, "embeddings": [p.tolist() for p in prototypes]},
        timeout=10,
    )
    logger.info(f"{log_prefix} Response: status={r.status_code}, body={r.text[:200]}")
    r.raise_for_status()
    result['stored'] = len(prototypes)
    logger.info(f"{log_prefix} SUCCESS - Enrollment complete for {id_key}={entity_id}")
    return True
