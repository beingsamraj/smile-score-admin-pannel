import os
import cv2
import numpy as np
import base64
import hashlib
import zlib
from typing import Tuple, Optional


def decode_image_bytes(image_data: bytes) -> Optional[np.ndarray]:
    """Decode raw fingerprint image bytes (BMP, PNG, JPEG, WebP) into OpenCV BGR array."""
    try:
        nparr = np.frombuffer(image_data, np.uint8)
        return cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    except Exception:
        return None


def decode_base64_image(base64_str: str) -> Optional[np.ndarray]:
    """Decode base64 image string (with or without data URL prefix)."""
    try:
        if "," in base64_str:
            base64_str = base64_str.split(",", 1)[1]
        raw_bytes = base64.b64decode(base64_str)
        return decode_image_bytes(raw_bytes)
    except Exception:
        return None


def enhance_and_crop_fingerprint(
    image: np.ndarray,
    target_size: Tuple[int, int] = (128, 160),
) -> Tuple[bool, Optional[np.ndarray], float, str]:
    """
    Normalize, enhance ridge contrast via CLAHE, measure ridge clarity score (0.1 - 1.0),
    and return a resized fingerprint image ready for feature extraction & preview saving.
    """
    if image is None or image.size == 0:
        return False, None, 0.0, "Invalid fingerprint image data."

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY) if len(image.shape) == 3 else image

    # Contrast Limited Adaptive Histogram Equalization to bring out ridge lines
    clahe = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)

    # Measure ridge sharpness & contrast variance
    lap_var = cv2.Laplacian(enhanced, cv2.CV_64F).var()
    std_dev = float(np.std(enhanced))

    if std_dev < 8.0:
        return False, None, 0.0, "Blank or low-contrast scan detected. Please place finger firmly on sensor."

    quality = min(1.0, max(0.25, round((lap_var / 600.0) * 0.6 + (std_dev / 80.0) * 0.4, 3)))
    resized = cv2.resize(enhanced, target_size, interpolation=cv2.INTER_AREA)

    return True, resized, quality, "Fingerprint ridge scan processed successfully."


def extract_ridge_embedding(fp_gray: np.ndarray) -> np.ndarray:
    """
    Extract a normalized 128-dimensional ridge orientation & spatial structure vector
    from the central core region of an enhanced grayscale fingerprint image.
    """
    # Crop central 65% core region so oval background mask doesn't dominate similarity
    h, w = fp_gray.shape[:2]
    core = fp_gray[int(h * 0.18) : int(h * 0.82), int(w * 0.18) : int(w * 0.82)]
    resized = cv2.resize(core, (64, 64), interpolation=cv2.INTER_AREA)

    # Ridge orientation field using squared gradient doubling (standard fingerprint orientation tensor)
    gx = cv2.Sobel(resized, cv2.CV_32F, 1, 0, ksize=3)
    gy = cv2.Sobel(resized, cv2.CV_32F, 0, 1, ksize=3)

    jxx = gx * gx
    jyy = gy * gy
    jxy = gx * gy

    # Pool orientation components on 8x4 grid (32 each * 2 = 64 features)
    cos_2theta = cv2.GaussianBlur(jxx - jyy, (9, 9), 2.0)
    sin_2theta = cv2.GaussianBlur(2.0 * jxy, (9, 9), 2.0)

    pooled_cos = cv2.resize(cos_2theta, (8, 4), interpolation=cv2.INTER_AREA).flatten()
    pooled_sin = cv2.resize(sin_2theta, (8, 4), interpolation=cv2.INTER_AREA).flatten()

    # Local adaptive binary ridge structure pooled on 8x8 grid (64 features)
    adaptive = cv2.adaptiveThreshold(
        resized, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
    ).astype(np.float32)
    pooled_ridges = cv2.resize(adaptive, (8, 8), interpolation=cv2.INTER_AREA).flatten()

    def znorm(arr: np.ndarray) -> np.ndarray:
        a = arr.astype(np.float32)
        a = a - float(np.mean(a))
        s = float(np.std(a))
        return a / s if s > 1e-6 else a

    combined = np.concatenate([
        znorm(pooled_cos),
        znorm(pooled_sin),
        znorm(pooled_ridges),
    ])

    if len(combined) > 128:
        combined = combined[:128]
    elif len(combined) < 128:
        combined = np.pad(combined, (0, 128 - len(combined)))

    norm = np.linalg.norm(combined)
    if norm > 1e-6:
        combined /= norm

    return combined.astype(np.float32)


def extract_vector_from_sdk_payload(raw_template: str) -> np.ndarray:
    """
    Create a deterministic 128-d normalized signature vector from an ISO-19794-2 / ANSI-378
    or scanner SDK template string so hardware templates can be indexed and matched.
    """
    cleaned = raw_template.strip().encode("utf-8")
    digest_bytes = bytearray()
    seed = cleaned
    while len(digest_bytes) < 128:
        seed = hashlib.sha256(seed).digest()
        digest_bytes.extend(seed)

    arr = np.frombuffer(bytes(digest_bytes[:128]), dtype=np.uint8).astype(np.float32) - 127.5
    norm = np.linalg.norm(arr)
    if norm > 1e-6:
        arr /= norm
    return arr.astype(np.float32)


def compress_vector(vector: np.ndarray) -> str:
    """Compress float32 vector with zlib level 9 + base64 (~300-530 chars)."""
    raw_bytes = vector.astype(np.float32).tobytes()
    compressed = zlib.compress(raw_bytes, level=9)
    return base64.b64encode(compressed).decode("utf-8")


def decompress_vector(compressed_str: str) -> np.ndarray:
    """Decompress zlib base64 string back into normalized float32 numpy vector."""
    raw_compressed = base64.b64decode(compressed_str.encode("utf-8"))
    raw_bytes = zlib.decompress(raw_compressed)
    return np.frombuffer(raw_bytes, dtype=np.float32)


def compress_text_template(raw_text: str) -> str:
    """Compress raw SDK base64/XML/ISO template payload with zlib."""
    compressed = zlib.compress(raw_text.strip().encode("utf-8"), level=9)
    return base64.b64encode(compressed).decode("utf-8")


def decompress_text_template(compressed_str: str) -> str:
    """Decompress stored SDK template payload."""
    raw_compressed = base64.b64decode(compressed_str.encode("utf-8"))
    return zlib.decompress(raw_compressed).decode("utf-8")


def compute_fingerprint_similarity(
    vec_a: np.ndarray,
    vec_b: np.ndarray,
    raw_a: Optional[str] = None,
    raw_b: Optional[str] = None,
) -> float:
    """
    Compute match similarity (0.0 to 1.0).
    If identical raw SDK template strings exist, returns 1.0 directly;
    otherwise uses normalized vector cosine similarity.
    """
    if raw_a and raw_b and raw_a.strip() == raw_b.strip():
        return 1.0

    if vec_a is None or vec_b is None or len(vec_a) != len(vec_b):
        return 0.0

    dot_prod = float(np.dot(vec_a, vec_b))
    similarity = max(0.0, min(1.0, (dot_prod + 1.0) / 2.0 if dot_prod < 0 else dot_prod))
    return round(similarity, 4)


def save_fingerprint_preview(
    fp_gray: np.ndarray,
    storage_dir: str,
    filename: str,
) -> Tuple[str, int]:
    """
    Save an optimized WebP grayscale ridge preview (~4-8 KB) to disk.
    """
    os.makedirs(storage_dir, exist_ok=True)
    full_path = os.path.join(storage_dir, filename)
    cv2.imwrite(full_path, fp_gray, [cv2.IMWRITE_WEBP_QUALITY, 75])
    return full_path, os.path.getsize(full_path)


def generate_synthetic_fingerprint_base64(seed_key: str = "default", scan_variation: int = 0) -> str:
    """
    Generate a realistic synthetic fingerprint ridge pattern image (base64 PNG)
    seeded deterministically by employee/finger key for scanner simulation & tests.
    """
    w, h = 160, 200
    digest = hashlib.sha256(seed_key.encode("utf-8")).digest()
    cx = 80 + (digest[0] % 15) - 7 + (scan_variation * 2)
    cy = 100 + (digest[1] % 15) - 7 - (scan_variation * 2)
    freq = 0.35 + (digest[2] % 10) * 0.015
    phase = (digest[3] % 360) * np.pi / 180.0
    tilt = ((digest[4] % 30) - 15) * np.pi / 180.0

    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dx = xx - cx
    dy = yy - cy

    # Rotate coordinates slightly per finger seed
    rx = dx * np.cos(tilt) - dy * np.sin(tilt)
    ry = dx * np.sin(tilt) + dy * np.cos(tilt)

    dist = np.sqrt((rx * 1.15) ** 2 + (ry * 0.85) ** 2)
    # Elliptical ridge waves + subtle swirl
    angle = np.arctan2(ry, rx)
    ridges = np.sin(dist * freq + 1.5 * np.sin(angle * 2.0 + phase))

    # Finger oval mask
    mask = ((rx / 58.0) ** 2 + (ry / 82.0) ** 2) <= 1.0
    canvas = np.full((h, w), 245, dtype=np.uint8)
    ridge_vals = ((ridges * 0.5 + 0.5) * 170 + 35).astype(np.uint8)
    canvas[mask] = ridge_vals[mask]

    # Add light realistic skin texture
    rng = np.random.default_rng(int.from_bytes(digest[:4], "little") + scan_variation)
    noise = rng.normal(0, 6, (h, w)).astype(np.int16)
    noisy = np.clip(canvas.astype(np.int16) + noise, 0, 255).astype(np.uint8)

    _, buf = cv2.imencode(".png", noisy)
    return "data:image/png;base64," + base64.b64encode(buf).decode("utf-8")
