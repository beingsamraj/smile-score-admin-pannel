from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_fingerprint_enrollment_and_matching():
    # 1. Login as Superadmin test / test123
    login_res = client.post("/api/v1/auth/login", json={"username": "test", "password": "test123"})
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Get fingerprint summary
    summary_res = client.get("/api/v1/fingerprints/summary", headers=headers)
    assert summary_res.status_code == 200, summary_res.text
    summary = summary_res.json()
    assert "total_employees" in summary
    assert "total_fingerprint_records" in summary

    # 3. Get fingerprint roster
    roster_res = client.get("/api/v1/fingerprints", headers=headers)
    assert roster_res.status_code == 200, roster_res.text
    roster = roster_res.json()
    assert len(roster) > 0
    emp = roster[0]
    emp_id = emp["id"]

    # 4. Simulate 3 sequential scanner passes for Right Index
    samples = []
    for scan_idx in range(1, 4):
        sim_res = client.post(
            "/api/v1/fingerprints/scanner/simulate",
            json={
                "seed_key": f"test_user_{emp['employee_id']}",
                "scan_variation": scan_idx - 1,
                "finger_index": 2,
                "finger_name": "Right Index",
                "device_name": "Simulated Optical SDK Scanner",
            },
            headers=headers,
        )
        assert sim_res.status_code == 200, sim_res.text
        cap = sim_res.json()
        samples.append({
            "scan_index": scan_idx,
            "finger_index": 2,
            "finger_name": "Right Index",
            "template_format": cap["template_format"],
            "image_base64": cap["image_base64"],
            "raw_template_data": cap["raw_template_data"],
            "device_name": cap["device_name"],
            "quality_score": cap["quality_score"],
        })

    # 5. Enroll the 3 scans
    enroll_res = client.post(
        f"/api/v1/fingerprints/enroll/{emp_id}",
        json={"samples": samples},
        headers=headers,
    )
    assert enroll_res.status_code == 200, enroll_res.text
    assert enroll_res.json()["success"] is True

    # 6. Retrieve records & check preview image
    rec_res = client.get(f"/api/v1/fingerprints/{emp_id}/records", headers=headers)
    assert rec_res.status_code == 200
    records = rec_res.json()
    assert len(records) == 3
    assert records[0]["finger_name"] == "Right Index"
    assert records[0]["preview_url"] is not None

    prev_res = client.get(records[0]["preview_url"])
    assert prev_res.status_code == 200

    # 7. Also test raw SDK payload enrollment on Left Thumb (finger_index=6) without image
    sdk_enroll = client.post(
        f"/api/v1/fingerprints/enroll/{emp_id}",
        json={
            "samples": [
                {
                    "scan_index": 1,
                    "finger_index": 6,
                    "finger_name": "Left Thumb",
                    "template_format": "ISO_19794_2",
                    "raw_template_data": "Rk1SACAyMAAAAADQAAABAA==",
                    "device_name": "Mantra MFS100",
                    "quality_score": 0.91,
                }
            ]
        },
        headers=headers,
    )
    assert sdk_enroll.status_code == 200, sdk_enroll.text

    # 8. Test 1:1 Verify with simulated scan of same finger
    probe_sim = client.post(
        "/api/v1/fingerprints/scanner/simulate",
        json={
            "seed_key": f"test_user_{emp['employee_id']}",
            "scan_variation": 0,
            "finger_index": 2,
            "finger_name": "Right Index",
        },
        headers=headers,
    ).json()

    verify_res = client.post(
        "/api/v1/fingerprints/verify",
        json={
            "employee_id": emp_id,
            "image_base64": probe_sim["image_base64"],
        },
        headers=headers,
    )
    assert verify_res.status_code == 200, verify_res.text
    v_data = verify_res.json()
    assert v_data["is_match"] is True
    assert v_data["confidence_score"] >= 0.70

    # 9. Test 1:N Identify
    id_res = client.post(
        "/api/v1/fingerprints/identify",
        json={"image_base64": probe_sim["image_base64"], "threshold": 0.70},
        headers=headers,
    )
    assert id_res.status_code == 200, id_res.text
    id_data = id_res.json()
    assert id_data["is_identified"] is True
    assert id_data["matched_employee"]["id"] == emp_id
    assert id_data["matched_finger"] == "Right Index"

    # 10. Test 1:N Identify using raw ISO SDK payload
    sdk_id_res = client.post(
        "/api/v1/fingerprints/identify",
        json={"raw_template_data": "Rk1SACAyMAAAAADQAAABAA=="},
        headers=headers,
    )
    assert sdk_id_res.status_code == 200
    assert sdk_id_res.json()["is_identified"] is True
    assert sdk_id_res.json()["matched_finger"] == "Left Thumb"

    # 11. Delete single record & full wipe
    all_recs = client.get(f"/api/v1/fingerprints/{emp_id}/records", headers=headers).json()
    assert len(all_recs) == 4
    single_del = client.delete(f"/api/v1/fingerprints/records/{all_recs[-1]['id']}", headers=headers)
    assert single_del.status_code == 200

    full_del = client.delete(f"/api/v1/fingerprints/{emp_id}", headers=headers)
    assert full_del.status_code == 200
    assert full_del.json()["success"] is True

    after_recs = client.get(f"/api/v1/fingerprints/{emp_id}/records", headers=headers).json()
    assert len(after_recs) == 0

    print("ALL FINGERPRINT BIOMETRICS & SDK PAYLOAD TESTS PASSED!")


if __name__ == "__main__":
    test_fingerprint_enrollment_and_matching()
