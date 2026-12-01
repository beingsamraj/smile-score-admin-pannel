import io
import openpyxl
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_reports_preview_and_exports():
    # 1. Login
    login_res = client.post("/api/v1/auth/login", json={"username": "test", "password": "test123"})
    assert login_res.status_code == 200, login_res.text
    token = login_res.json()["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Seed a temporary smile score log so smile_scores & attendance have rows
    emps = client.get("/api/v1/employees", headers=headers).json()["items"]
    assert len(emps) > 0
    log = client.post(
        "/api/v1/recognition/capture",
        json={
            "employee_id": emps[0]["id"],
            "smile_score": 84.0,
            "confidence": 0.95,
            "dominant_emotion": "happy",
            "device_id": "REPORT-TEST-01",
        },
        headers=headers,
    ).json()

    # 3. Verify preview + PDF, Excel, CSV for all 3 report types
    for r_type in ["smile_scores", "attendance", "audit_logs"]:
        prev = client.get(f"/api/v1/reports/preview?report_type={r_type}", headers=headers)
        assert prev.status_code == 200, prev.text
        p_data = prev.json()
        assert len(p_data["columns"]) >= 4
        assert p_data["total_rows"] >= 1

        # CSV
        csv_res = client.get(
            f"/api/v1/reports/export?report_type={r_type}&export_format=csv",
            headers=headers,
        )
        assert csv_res.status_code == 200
        assert "text/csv" in csv_res.headers["content-type"]
        assert ".csv" in csv_res.headers["content-disposition"]
        assert len(csv_res.content) > 20

        # Excel (.xlsx)
        xlsx_res = client.get(
            f"/api/v1/reports/export?report_type={r_type}&export_format=excel",
            headers=headers,
        )
        assert xlsx_res.status_code == 200
        assert "spreadsheetml.sheet" in xlsx_res.headers["content-type"]
        assert ".xlsx" in xlsx_res.headers["content-disposition"]
        assert xlsx_res.content[:2] == b"PK"
        wb = openpyxl.load_workbook(io.BytesIO(xlsx_res.content))
        assert "Report" in wb.sheetnames

        # PDF
        pdf_res = client.get(
            f"/api/v1/reports/export?report_type={r_type}&export_format=pdf",
            headers=headers,
        )
        assert pdf_res.status_code == 200
        assert "application/pdf" in pdf_res.headers["content-type"]
        assert ".pdf" in pdf_res.headers["content-disposition"]
        assert pdf_res.content[:4] == b"%PDF"

    # 4. Clean up temporary log
    client.delete(f"/api/v1/recognition/logs/{log['id']}", headers=headers)

    print("ALL REPORT PREVIEW, PDF, EXCEL & CSV EXPORT TESTS PASSED!")


if __name__ == "__main__":
    test_reports_preview_and_exports()
