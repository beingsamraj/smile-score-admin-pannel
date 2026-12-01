from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_dashboard_analytics_flow():
    # 1. Login
    login_res = client.post("/api/v1/auth/login", json={"username": "test", "password": "test123"})
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Fetch an employee to ingest temporary smile logs
    emps = client.get("/api/v1/employees", headers=headers).json()["items"]
    assert len(emps) > 0
    emp = emps[0]

    log_high = client.post(
        "/api/v1/recognition/capture",
        json={
            "employee_id": emp["id"],
            "smile_score": 91.5,
            "confidence": 0.98,
            "dominant_emotion": "happy",
            "device_id": "DASH-TEST-01",
        },
        headers=headers,
    ).json()

    log_low = client.post(
        "/api/v1/recognition/capture",
        json={
            "employee_id": emp["id"],
            "smile_score": 32.0,
            "confidence": 0.9,
            "dominant_emotion": "stressed",
            "device_id": "DASH-TEST-02",
        },
        headers=headers,
    ).json()

    # 3. Test Summary endpoint
    sum_res = client.get("/api/v1/dashboard/summary", headers=headers)
    assert sum_res.status_code == 200, sum_res.text
    sum_data = sum_res.json()
    assert "daily_average_score" in sum_data
    assert "weekly_average_score" in sum_data
    assert "monthly_average_score" in sum_data
    assert sum_data["total_scans"] >= 2

    # 4. Test Daily / Weekly / Monthly analytics endpoints
    for period, expected_buckets in [("daily", 14), ("weekly", 8), ("monthly", 6)]:
        an_res = client.get(f"/api/v1/dashboard/analytics?period={period}", headers=headers)
        assert an_res.status_code == 200, an_res.text
        an = an_res.json()
        assert an["period"] == period
        assert len(an["trend_series"]) == expected_buckets
        assert an["total_scans"] >= 2
        assert an["flagged_alerts_count"] >= 1
        assert len(an["low_score_alerts"]) >= 1
        assert len(an["factory_comparison"]) >= 1
        assert len(an["department_trends"]) >= 1
        assert len(an["top_performers"]) >= 1

    # 5. Cleanup temporary logs
    client.delete(f"/api/v1/recognition/logs/{log_high['id']}", headers=headers)
    client.delete(f"/api/v1/recognition/logs/{log_low['id']}", headers=headers)

    print("ALL SMILE SCORE DASHBOARD ANALYTICS TESTS PASSED!")


if __name__ == "__main__":
    test_dashboard_analytics_flow()
