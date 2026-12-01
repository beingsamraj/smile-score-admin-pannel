import cv2
import numpy as np
from typing import Dict, Any, Tuple
from app.services.face_engine import decode_base64_image

FACE_CASCADE_PATH = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
SMILE_CASCADE_PATH = cv2.data.haarcascades + "haarcascade_smile.xml"

face_cascade = cv2.CascadeClassifier(FACE_CASCADE_PATH)
smile_cascade = cv2.CascadeClassifier(SMILE_CASCADE_PATH)


def analyze_smile_from_image(image_base64: str) -> Tuple[bool, Dict[str, Any]]:
    """
    Analyze a camera/kiosk image frame using OpenCV face + smile Haar cascades.
    Returns (success, analysis_dict) containing smile_score (0-100), confidence (0-1),
    dominant_emotion, and emotion_breakdown.
    """
    img = decode_base64_image(image_base64)
    if img is None or img.size == 0:
        return False, {"message": "Invalid image data supplied."}

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gray_eq = cv2.equalizeHist(gray)

    faces = face_cascade.detectMultiScale(
        gray_eq,
        scaleFactor=1.1,
        minNeighbors=4,
        minSize=(60, 60),
    )

    if len(faces) == 0:
        # Fallback: inspect central frame region if close-up
        h, w = gray_eq.shape[:2]
        roi_gray = gray_eq[int(h * 0.15) : int(h * 0.85), int(w * 0.2) : int(w * 0.8)]
        face_detected = False
    else:
        faces = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)
        x, y, w, h = faces[0]
        # Focus smile cascade on lower half of the detected face
        roi_gray = gray_eq[y + int(h * 0.5) : y + h, x : x + w]
        face_detected = True

    smiles = smile_cascade.detectMultiScale(
        roi_gray,
        scaleFactor=1.5,
        minNeighbors=15,
        minSize=(25, 18),
    )

    # Calculate smile intensity from detection count and mouth width ratio
    roi_w = max(1, roi_gray.shape[1])
    if len(smiles) > 0:
        best_smile = max(smiles, key=lambda s: s[2] * s[3])
        smile_width_ratio = min(1.0, best_smile[2] / (roi_w * 0.65))
        smile_score = round(min(98.5, max(68.0, 65.0 + smile_width_ratio * 32.0)), 1)
        dominant_emotion = "happy"
        confidence = round(min(0.98, 0.82 + smile_width_ratio * 0.15), 3)
        breakdown = {
            "happy": round(smile_score / 100.0, 3),
            "neutral": round(max(0.02, 1.0 - smile_score / 100.0 - 0.02), 3),
            "surprised": 0.02,
            "sad": 0.0,
        }
    else:
        # Check mild smile with relaxed threshold
        mild_smiles = smile_cascade.detectMultiScale(
            roi_gray,
            scaleFactor=1.3,
            minNeighbors=8,
            minSize=(20, 15),
        )
        if len(mild_smiles) > 0:
            smile_score = 58.5
            dominant_emotion = "neutral"
            confidence = 0.81
            breakdown = {"happy": 0.35, "neutral": 0.58, "surprised": 0.05, "sad": 0.02}
        else:
            # Neutral / serious baseline
            contrast = float(np.std(roi_gray))
            smile_score = round(min(48.0, max(25.0, 32.0 + (contrast / 12.0))), 1)
            dominant_emotion = "neutral" if smile_score >= 34.0 else "sad"
            confidence = 0.78 if face_detected else 0.68
            breakdown = {
                "happy": round(smile_score / 200.0, 3),
                "neutral": 0.65 if dominant_emotion == "neutral" else 0.35,
                "sad": 0.15 if dominant_emotion == "neutral" else 0.45,
                "stressed": 0.05,
            }

    return True, {
        "face_detected": face_detected,
        "smile_score": smile_score,
        "confidence": confidence,
        "dominant_emotion": dominant_emotion,
        "emotion_breakdown": breakdown,
    }
