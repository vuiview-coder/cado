"""Tạo bản vẽ DXF mẫu (tấm thép 300 x 200 mm) dùng cho test và nút "Mở bản vẽ mẫu" trong app.

Chạy:  python3 tools/make_sample.py
"""
import json
import math
import pathlib

out = []


def g(code, value):
    out.append(str(code))
    out.append(str(value))


def header():
    g(0, "SECTION"); g(2, "HEADER")
    g(9, "$ACADVER"); g(1, "AC1015")
    g(9, "$INSUNITS"); g(70, 4)  # mm
    g(0, "ENDSEC")


def tables():
    g(0, "SECTION"); g(2, "TABLES")
    g(0, "TABLE"); g(2, "LAYER")
    for name, color in [("0", 7), ("VIEN", 7), ("LO", 4), ("DIM", 3), ("TAM", 1), ("AN", -2)]:
        g(0, "LAYER"); g(2, name); g(70, 0); g(62, color); g(6, "CONTINUOUS")
    g(0, "ENDTAB")
    g(0, "ENDSEC")


def blocks():
    g(0, "SECTION"); g(2, "BLOCKS")
    # Block lỗ Ø20 có dấu tâm, gốc block tại tâm lỗ
    g(0, "BLOCK"); g(8, "0"); g(2, "LO_D20"); g(70, 0); g(10, 0); g(20, 0); g(30, 0)
    g(0, "CIRCLE"); g(8, "LO"); g(10, 0); g(20, 0); g(30, 0); g(40, 10)
    g(0, "LINE"); g(8, "TAM"); g(10, -14); g(20, 0); g(30, 0); g(11, 14); g(21, 0); g(31, 0)
    g(0, "LINE"); g(8, "TAM"); g(10, 0); g(20, -14); g(30, 0); g(11, 0); g(21, 14); g(31, 0)
    g(0, "ENDBLK")
    # Block hình vẽ của kích thước tổng chiều dài (giống *D block AutoCAD tạo ra)
    g(0, "BLOCK"); g(8, "DIM"); g(2, "*D1"); g(70, 1); g(10, 0); g(20, 0); g(30, 0)
    for (x1, y1, x2, y2) in [(0, -2, 0, -32), (300, -2, 300, -32), (0, -25, 300, -25)]:
        g(0, "LINE"); g(8, "DIM"); g(10, x1); g(20, y1); g(30, 0); g(11, x2); g(21, y2); g(31, 0)
    for (x, s) in [(0, 1), (300, -1)]:
        g(0, "SOLID"); g(8, "DIM")
        g(10, x); g(20, -25); g(30, 0)
        g(11, x + 8 * s); g(21, -23.5); g(31, 0)
        g(12, x + 8 * s); g(22, -26.5); g(32, 0)
        g(13, x + 8 * s); g(23, -26.5); g(33, 0)
    g(0, "TEXT"); g(8, "DIM"); g(10, 140); g(20, -22); g(30, 0); g(40, 5); g(1, "300")
    g(0, "ENDBLK")
    g(0, "ENDSEC")


def entities():
    g(0, "SECTION"); g(2, "ENTITIES")
    # Viền tấm 300 x 200 bo góc R15 (LWPOLYLINE có bulge)
    r = 15
    b = math.tan(math.radians(90) / 4)
    pts = [
        (r, 0, 0), (300 - r, 0, b), (300, r, 0), (300, 200 - r, b),
        (300 - r, 200, 0), (r, 200, b), (0, 200 - r, 0), (0, r, b),
    ]
    g(0, "LWPOLYLINE"); g(8, "VIEN"); g(90, len(pts)); g(70, 1)
    for x, y, bu in pts:
        g(10, x); g(20, y)
        if bu:
            g(42, round(bu, 10))
    # 4 lỗ: INSERT mảng 2 cột x 2 hàng
    g(0, "INSERT"); g(8, "LO"); g(2, "LO_D20"); g(10, 30); g(20, 30); g(30, 0)
    g(70, 2); g(71, 2); g(44, 240); g(45, 140)
    # Rãnh ở giữa: 2 đường thẳng + 2 cung R10
    g(0, "LINE"); g(8, "VIEN"); g(10, 110); g(20, 90); g(30, 0); g(11, 190); g(21, 90); g(31, 0)
    g(0, "LINE"); g(8, "VIEN"); g(10, 110); g(20, 110); g(30, 0); g(11, 190); g(21, 110); g(31, 0)
    g(0, "ARC"); g(8, "VIEN"); g(10, 190); g(20, 100); g(30, 0); g(40, 10); g(50, 270); g(51, 90)
    g(0, "ARC"); g(8, "VIEN"); g(10, 110); g(20, 100); g(30, 0); g(40, 10); g(50, 90); g(51, 270)
    # Kích thước tổng chiều dài 300
    g(0, "DIMENSION"); g(8, "DIM"); g(2, "*D1")
    g(10, 300); g(20, -25); g(30, 0); g(11, 150); g(21, -22); g(31, 0)
    g(70, 32); g(1, ""); g(13, 0); g(23, 0); g(33, 0); g(14, 300); g(24, 0); g(34, 0)
    g(42, 300); g(50, 0)
    # Kích thước chiều rộng 200 (không có block, kiểu file cũ không lưu mã 42)
    g(0, "DIMENSION"); g(8, "DIM")
    g(10, 330); g(20, 0); g(30, 0); g(11, 335); g(21, 100); g(31, 0)
    g(70, 0); g(13, 300); g(23, 0); g(33, 0); g(14, 300); g(24, 200); g(34, 0); g(50, 90)
    # Kích thước đường kính lỗ
    g(0, "DIMENSION"); g(8, "DIM"); g(10, 30); g(20, 30); g(30, 0); g(11, 50); g(21, 50); g(31, 0)
    g(70, 3); g(1, "4x%%c<>"); g(15, 37.071); g(25, 37.071); g(35, 0); g(42, 20)
    # Chữ
    g(0, "TEXT"); g(8, "0"); g(10, 100); g(20, 150); g(30, 0); g(40, 8); g(1, "TAM THEP T=10")
    g(0, "MTEXT"); g(8, "0"); g(10, 100); g(20, 60); g(30, 0); g(40, 5); g(1, "{\\fArial|b0;VAT LIEU:}\\PSS400")
    # Đối tượng trên layer tắt → không hiển thị
    g(0, "LINE"); g(8, "AN"); g(10, -500); g(20, -500); g(30, 0); g(11, 900); g(21, 900); g(31, 0)
    g(0, "ENDSEC")


header(); tables(); blocks(); entities()
g(0, "EOF")
text = "\n".join(out) + "\n"

root = pathlib.Path(__file__).resolve().parent.parent
(root / "test").mkdir(exist_ok=True)
(root / "test" / "tam-thep.dxf").write_text(text)
# Nhúng vào app làm bản vẽ mẫu
(root / "src" / "sample.ts").write_text(
    "// Tự sinh bởi tools/make_sample.py — đừng sửa tay\nexport const SAMPLE_NAME = 'tam-thep-mau.dxf';\nexport const SAMPLE_DXF = "
    + json.dumps(text) + ";\n"
)
print("OK", len(text), "bytes")
