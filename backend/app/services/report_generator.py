import csv
import io
from datetime import datetime
from typing import List, Dict, Any

import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


def generate_csv_bytes(columns: List[str], rows: List[List[Any]]) -> bytes:
    """Generate UTF-8 BOM CSV bytes for Excel/UTF-8 compatibility."""
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(columns)
    for row in rows:
        writer.writerow(["" if val is None else str(val) for val in row])
    # UTF-8 with BOM so Microsoft Excel opens special characters cleanly
    return ("\ufeff" + buf.getvalue()).encode("utf-8")


def generate_excel_bytes(
    title: str,
    subtitle: str,
    columns: List[str],
    rows: List[List[Any]],
) -> bytes:
    """Generate a styled Excel (.xlsx) workbook in memory using openpyxl."""
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Report"

    navy_fill = PatternFill(start_color="142D52", end_color="142D52", fill_type="solid")
    light_blue_fill = PatternFill(start_color="EAF0F8", end_color="EAF0F8", fill_type="solid")
    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    thin_border = Border(
        left=Side(style="thin", color="CBD5E1"),
        right=Side(style="thin", color="CBD5E1"),
        top=Side(style="thin", color="CBD5E1"),
        bottom=Side(style="thin", color="CBD5E1"),
    )

    col_count = max(1, len(columns))

    # Row 1: Title Banner
    ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=col_count)
    title_cell = ws.cell(row=1, column=1, value=title)
    title_cell.font = Font(name="Calibri", size=14, bold=True, color="FFFFFF")
    title_cell.fill = navy_fill
    title_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[1].height = 28

    # Row 2: Subtitle / Metadata
    ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=col_count)
    sub_cell = ws.cell(row=2, column=1, value=subtitle)
    sub_cell.font = Font(name="Calibri", size=10, italic=True, color="142D52")
    sub_cell.fill = light_blue_fill
    sub_cell.alignment = Alignment(horizontal="left", vertical="center", indent=1)
    ws.row_dimensions[2].height = 20

    # Row 4: Table Headers
    header_row_idx = 4
    ws.row_dimensions[header_row_idx].height = 24
    for col_idx, col_name in enumerate(columns, start=1):
        cell = ws.cell(row=header_row_idx, column=col_idx, value=col_name)
        cell.font = Font(name="Calibri", size=10, bold=True, color="FFFFFF")
        cell.fill = navy_fill
        cell.alignment = Alignment(horizontal="left", vertical="center")
        cell.border = thin_border

    # Data Rows
    for r_offset, row_data in enumerate(rows):
        row_idx = header_row_idx + 1 + r_offset
        ws.row_dimensions[row_idx].height = 20
        for col_idx, val in enumerate(row_data, start=1):
            cell = ws.cell(row=row_idx, column=col_idx, value="" if val is None else val)
            cell.font = Font(name="Calibri", size=10, color="1E293B")
            if r_offset % 2 == 1:
                cell.fill = zebra_fill
            cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=False)
            cell.border = thin_border

    # Auto-size columns cleanly
    for col_idx, col_name in enumerate(columns, start=1):
        max_len = len(str(col_name))
        for row_data in rows[:200]:
            if col_idx - 1 < len(row_data) and row_data[col_idx - 1] is not None:
                max_len = max(max_len, len(str(row_data[col_idx - 1])))
        ws.column_dimensions[get_column_letter(col_idx)].width = min(48, max(12, max_len + 4))

    ws.freeze_panes = f"A{header_row_idx + 1}"

    output = io.BytesIO()
    wb.save(output)
    return output.getvalue()


def generate_pdf_bytes(
    title: str,
    subtitle: str,
    columns: List[str],
    rows: List[List[Any]],
) -> bytes:
    """Generate a formatted landscape A4 PDF report using ReportLab."""
    buf = io.BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=landscape(A4),
        leftMargin=14 * mm,
        rightMargin=14 * mm,
        topMargin=14 * mm,
        bottomMargin=14 * mm,
        title=title,
    )

    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "ReportTitle",
        parent=styles["Heading1"],
        fontSize=15,
        textColor=colors.HexColor("#142D52"),
        spaceAfter=4,
    )
    sub_style = ParagraphStyle(
        "ReportSub",
        parent=styles["Normal"],
        fontSize=9,
        textColor=colors.HexColor("#475569"),
        spaceAfter=10,
    )
    header_cell_style = ParagraphStyle(
        "HeaderCell",
        parent=styles["Normal"],
        fontSize=8,
        fontName="Helvetica-Bold",
        textColor=colors.white,
    )
    body_cell_style = ParagraphStyle(
        "BodyCell",
        parent=styles["Normal"],
        fontSize=7.5,
        textColor=colors.HexColor("#1E293B"),
        leading=10,
    )

    elements = [
        Paragraph(title, title_style),
        Paragraph(subtitle, sub_style),
        Spacer(1, 4),
    ]

    if not rows:
        elements.append(Paragraph("No records found matching the selected report filters.", sub_style))
    else:
        # Build wrapped table cells
        table_data = [[Paragraph(str(col), header_cell_style) for col in columns]]
        for row in rows:
            table_data.append([
                Paragraph("" if val is None else str(val).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;"), body_cell_style)
                for val in row
            ])

        avail_width = landscape(A4)[0] - (28 * mm)
        col_width = avail_width / max(1, len(columns))

        tbl = Table(table_data, colWidths=[col_width] * len(columns), repeatRows=1)
        tbl.setStyle(
            TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#142D52")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F8FAFC")]),
                ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#CBD5E1")),
                ("TOPPADDING", (0, 0), (-1, -1), 5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ("LEFTPADDING", (0, 0), (-1, -1), 5),
                ("RIGHTPADDING", (0, 0), (-1, -1), 5),
            ])
        )
        elements.append(tbl)

    doc.build(elements)
    return buf.getvalue()
