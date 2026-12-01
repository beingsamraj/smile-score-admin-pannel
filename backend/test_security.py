import random
from datetime import date
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_security_and_audit_logs_flow():
    # 1. Login as Superadmin test / test123
    login_res = client.post("/api/v1/auth/login", json={"username": "test", "password": "test123"})
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    my_id = login_res.json()["user"]["id"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Check security summary
    sum_res = client.get("/api/v1/security/summary", headers=headers)
    assert sum_res.status_code == 200, sum_res.text
    summary = sum_res.json()
    assert summary["total_audit_events"] >= 1
    assert summary["superadmin_count"] >= 1

    # 3. Check audit logs list & filtering
    today_str = date.today().isoformat()
    logs_res = client.get(
        f"/api/v1/security/audit-logs?action=ADMIN_LOGIN_SUCCESS&start_date={today_str}",
        headers=headers,
    )
    assert logs_res.status_code == 200, logs_res.text
    logs_data = logs_res.json()
    assert logs_data["total"] >= 1
    assert "ADMIN_LOGIN_SUCCESS" in logs_data["available_actions"]

    # 4. Create new temporary admin user
    rnd = str(random.randint(1000, 9999))
    create_res = client.post(
        "/api/v1/security/admins",
        json={
            "username": f"sec_admin_{rnd}",
            "email": f"sec_admin_{rnd}@smilescore.internal",
            "full_name": "Security Auditor",
            "password": "StrongPassword123!",
            "role": "admin",
        },
        headers=headers,
    )
    assert create_res.status_code == 201, create_res.text
    created = create_res.json()
    assert created["role"] == "admin"

    # 5. Update admin
    upd_res = client.put(
        f"/api/v1/security/admins/{created['id']}",
        json={"full_name": "Lead Security Auditor", "role": "superadmin"},
        headers=headers,
    )
    assert upd_res.status_code == 200, upd_res.text
    assert upd_res.json()["name"] == "Lead Security Auditor"
    assert upd_res.json()["role"] == "superadmin"

    # 6. Toggle status
    tog_res = client.patch(
        f"/api/v1/security/admins/{created['id']}/status",
        json={"is_active": False},
        headers=headers,
    )
    assert tog_res.status_code == 200
    assert tog_res.json()["is_active"] is False

    # 7. Reset password
    rst_res = client.patch(
        f"/api/v1/security/admins/{created['id']}/reset-password",
        json={"new_password": "NewPassword456!"},
        headers=headers,
    )
    assert rst_res.status_code == 200
    assert rst_res.json()["success"] is True

    # 8. Ensure superadmin cannot self-delete
    self_del = client.delete(f"/api/v1/security/admins/{my_id}", headers=headers)
    assert self_del.status_code == 400

    # 9. Clean up created admin
    del_res = client.delete(f"/api/v1/security/admins/{created['id']}", headers=headers)
    assert del_res.status_code == 200

    print("ALL AUDIT LOGS & SECURITY CENTER TESTS PASSED!")


if __name__ == "__main__":
    test_security_and_audit_logs_flow()
