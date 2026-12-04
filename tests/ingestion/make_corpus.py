"""Regenerate synthetic fixtures. No customer data or external images are used."""

from pathlib import Path
from docx import Document
from pptx import Presentation
from openpyxl import Workbook
from PIL import Image, ImageDraw, ImageFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.utils import ImageReader

ROOT = Path(__file__).parent / "corpus"
ROWS = [
    ["Asset", "Reading", "Unit"],
    ["P-101", "42.5", "kPa"],
    ["TT-204", "18.2", "°C"],
]


def generate():
    ROOT.mkdir(exist_ok=True)
    (ROOT / "shift.txt").write_text(
        "Station six shift log\n\n"
        + "Inspect pump P-101 at 42.5 kPa. " * 85
        + "\fTemperature TT-204 is 18.2 °C.",
        encoding="utf8",
    )
    (ROOT / "service.md").write_text(
        "# Station six\n\n## Inspection\n\nConfirm P-101 at 42.5 kPa.\n\n## Handover\n\nRecord TT-204 at 18.2 °C.",
        encoding="utf8",
    )
    (ROOT / "procedure.html").write_text(
        "<html><body><h1>Station six</h1><h2>Calibration</h2><p>Inspect sensor TT-204.</p><table><tr><th>Asset</th><th>Unit</th></tr><tr><td>P-101</td><td>kPa</td></tr></table></body></html>",
        encoding="utf8",
    )
    (ROOT / "readings.csv").write_text(
        "\n".join(",".join(row) for row in ROWS), encoding="utf8"
    )
    doc = Document()
    doc.add_heading("Station six", 0)
    doc.add_heading("Inspection", 1)
    doc.add_paragraph("Inspect P-101 at 42.5 kPa.")
    table = doc.add_table(rows=3, cols=3)
    for i, row in enumerate(ROWS):
        for j, value in enumerate(row):
            table.cell(i, j).text = value
    doc.save(ROOT / "inspection.docx")
    slides = Presentation()
    for name, details in [
        ("Inspection", "Inspect P-101 at 42.5 kPa."),
        ("Temperature", "Record TT-204 at 18.2 °C."),
    ]:
        slide = slides.slides.add_slide(slides.slide_layouts[1])
        slide.shapes.title.text = name
        slide.placeholders[1].text = details
    slides.save(ROOT / "handover.pptx")
    wb = Workbook()
    ws = wb.active
    ws.title = "Measurements"
    ws.merge_cells("A1:C1")
    ws["A1"] = "Station six"
    for row in ROWS:
        ws.append(row)
    ws = wb.create_sheet("Checklist")
    ws.append(["Asset", "State"])
    ws.append(["P-101", "inspected"])
    wb.save(ROOT / "measurements.xlsx")
    pdf = Canvas(str(ROOT / "manual.pdf"), invariant=1)
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(56, 760, "Station six manual")
    pdf.setFont("Helvetica", 12)
    pdf.drawString(56, 725, "Inspect P-101 at 42.5 kPa.")
    for i, row in enumerate(ROWS):
        for j, value in enumerate(row):
            x, y = 56 + 120 * j, 660 - 25 * i
            pdf.rect(x, y, 120, 25)
            pdf.drawString(x + 6, y + 7, value)
    pdf.showPage()
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(56, 760, "Calibration")
    pdf.setFont("Helvetica", 12)
    pdf.drawString(56, 725, "Record TT-204 at 18.2 C.")
    pdf.save()
    font = None
    for name in ("DejaVuSans.ttf", "arial.ttf", "LiberationSans-Regular.ttf"):
        try:
            font = ImageFont.truetype(name, 42)
            break
        except OSError:
            pass
    if font is None:
        raise RuntimeError("A TrueType fixture font is required")
    scan = Image.new("RGB", (1100, 420), "white")
    draw = ImageDraw.Draw(scan)
    for i, line in enumerate(
        ["Station six inspection", "Pump P-101", "Pressure 42.5 kPa"]
    ):
        draw.text((45, 40 + 100 * i), line, font=font, fill="black")
    scan.save(ROOT / "scan.png")
    scan.save(ROOT / "scan.jpg", quality=92)
    pdf = Canvas(str(ROOT / "scanned-log.pdf"), pagesize=(550, 210), invariant=1)
    pdf.drawImage(ImageReader(scan), 0, 0, 550, 210)
    pdf.save()
    pdf = Canvas(str(ROOT / "schematic.pdf"), pagesize=(640, 450), invariant=1)
    pdf.setFont("Helvetica-Bold", 20)
    pdf.drawString(35, 399, "Station six - process diagram")
    pdf.line(45, 220, 205, 220)
    pdf.circle(240, 220, 35)
    pdf.line(275, 220, 530, 220)
    pdf.circle(530, 220, 22)
    pdf.setFont("Helvetica", 16)
    pdf.drawString(208, 155, "P-101")
    pdf.drawString(495, 155, "PT-202")
    pdf.save()


if __name__ == "__main__":
    generate()
