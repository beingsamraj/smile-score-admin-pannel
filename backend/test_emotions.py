import base64
from datetime import date
import cv2
import numpy as np
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def generate_test_face_b64() -> str:
    img = np.zeros((160, 160, 3), dtype=np.uint8)
    cv2.circle(img, (80, 80), 50, (210, 210, 210), -1)
    cv2.circle(img, (65, 70), 8, (40, 40, 40), -1)
    cv2.circle(img, (95, 70), 8, (40, 40, 40), -1)
    cv2.ellipse(img, (80, 105), (22, 12), 0, 0, 180, (20, 20, 20), 3)
    _, buf = cv2.imencode(".jpg", img)
    return "data:image/jpeg;base64," + base64.b64encode(buf).decode("utf-8")


def test_emotion_monitoring_flow():
    # 1. Login
    login_res = client.post("/api/v1/auth/login", json={"username": "test", "password": "test123"})
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Fetch an employee
    emps_res = client.get("/api/v1/employees", headers=headers)
    assert emps_res.status_code == 200
    items = emps_res.json()["items"]
    assert len(items) > 0
    emp = items[0]

    # 3. Capture direct kiosk smile score (happy -> verified)
    cap1 = client.post(
        "/api/v1/recognition/capture",
        json={
            "employee_id": emp["id"],
            "smile_score": 88.5,
            "confidence": 0.96,
            "dominant_emotion": "happy",
            "verification_method": "face",
            "device_id": "KIOSK-TEST-01",
            "notes": "Morning shift check-in",
        },
        headers=headers,
    )
    assert cap1.status_code == 201, cap1.text
    log1 = cap1.json()
    assert log1["smile_score"] == 88.5
    assert log1["status"] == "verified"
    assert log1["factory_name"] == emp["factory_name"]

    # 4. Capture flagged low-mood log
    cap2 = client.post(
        "/api/v1/recognition/capture",
        json={
            "employee_id": emp["employee_id"],
            "smile_score": 31.0,
            "confidence": 0.91,
            "dominant_emotion": "stressed",
            "verification_method": "kiosk",
            "device_id": "KIOSK-TEST-02",
        },
        headers=headers,
    )
    assert cap2.status_code == 201, cap2.text
    log2 = cap2.json()
    assert log2["status"] == "flagged"

    # 5. Test live camera analyze-camera endpoint with explicit employee_id
    cam_res = client.post(
        "/api/v1/recognition/analyze-camera",
        json={
            "image_base64": generate_test_face_b64(),
            "employee_id": emp["id"],
            "device_id": "WEBCAM-TEST",
        },
        headers=headers,
    )
    assert cam_res.status_code == 200, cam_res.text
    cam_data = cam_res.json()
    assert cam_data["identified"] is True
    assert cam_data["log"] is not None
    log3 = cam_data["log"]

    # 6. Summary KPIs
    today_str = date.today().isoformat()
    sum_res = client.get(
        f"/api/v1/recognition/summary?start_date={today_str}&end_date={today_str}",
        headers=headers,
    )
    assert sum_res.status_code == 200
    summary = sum_res.json()
    assert summary["total_scans"] >= 3
    assert summary["flagged_count"] >= 1

    # 7. Paginated history with factory, emotion, and date filters
    hist_res = client.get(
        f"/api/v1/recognition/history?employee_id={emp['employee_id']}&emotion=happy&start_date={today_str}",
        headers=headers,
    )
    assert hist_res.status_code == 200
    hist_data = hist_res.json()
    assert hist_data["total"] >= 1
    assert any(item["id"] == log1["id"] for item in hist_data["items"])

    # 8. Employee timeline endpoint
    tl_res = client.get(f"/api/v1/recognition/employees/{emp['id']}/history", headers=headers)
    assert tl_res.status_code == 200
    assert len(tl_res.json()) >= 3

    # 9. Cleanup test logs
    for lid in [log1["id"], log2["id"], log3["id"]]:
        d_res = client.delete(f"/api/v1/recognition/logs/{lid}", headers=headers)
        assert d_res.status_code == 200

    print("ALL EMOTION MONITORING & RECOGNITION TESTS PASSED!")


if __name__ == "__main__":
    test_emotion_monitoring_flow()
