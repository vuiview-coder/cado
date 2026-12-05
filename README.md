# CADo – Đo bản vẽ CAD

App Android và iOS dùng để mở bản vẽ AutoCAD (**DWG** hoặc **DXF**) và đo kích thước **dài, rộng, cao** ngay trên điện thoại.
Viết bằng React Native + Expo: một bộ code chạy được cả hai nền tảng.

---

## Tính năng

**Mở bản vẽ**
- Mở trực tiếp **DWG và DXF** từ bộ nhớ máy, Google Drive, iCloud, hoặc file tải về từ Zalo/email.
- DWG được **tự chuyển sang DXF ngay trên điện thoại**, chạy ngầm, không cần máy chủ. App vẫn nhận ra DWG khi file bị mất đuôi.
- Nút **Lưu DXF**: xuất bản DXF đã chuyển ra Tệp, Drive, Zalo, email…
- **File gần đây** ở trang chủ: mở lại ngay, không phải chuyển DWG lần nữa. Nhấn giữ để xoá khỏi danh sách.
- **Xem bản vẽ mẫu** để thử khi chưa có file.

**Đo kích thước**
- **Kích thước tổng thể**: Dài (X), Rộng (Y), Cao (Z) của bản vẽ, không tính nét ghi kích thước. Khi ẩn bớt layer, số đo tự tính lại theo các layer đang hiện.
- **Chạm vào một nét** để xem chiều dài hoặc chu vi, bán kính, đường kính, diện tích, góc cung, khung bao.
- **Đo 2 điểm**, có bắt điểm (điểm cuối, trung điểm, tâm, góc phần tư, điểm nút). Kết quả gồm khoảng cách, ΔX, ΔY, ΔZ và góc.
- **Danh sách kích thước ghi** (DIMENSION) có sẵn trong bản vẽ.

**Xem bản vẽ**
- Phóng to bằng 2 ngón, kéo bằng 1 ngón, nút **Vừa khung**, bật/tắt **Chữ**.
- **Layer**: bật/tắt từng layer, hiện tất cả, ẩn tất cả, đảo ngược, tìm theo tên. Nhấn giữ một layer để chỉ hiện riêng layer đó.
- Đọc được: LINE, LWPOLYLINE/POLYLINE (có bo cung), CIRCLE, ARC, ELLIPSE, SPLINE, POINT, 3DFACE, polyface mesh, SOLID, TEXT, MTEXT, DIMENSION, và **block** (kể cả block xoay, co giãn, mảng, lồng nhau).

**Cài đặt** (nút bánh răng), được lưu lại giữa các lần mở app
- *Đơn vị & độ chính xác*:
  - Đơn vị mặc định, và đơn vị gán cho file không ghi đơn vị.
  - Số chữ số thập phân.
  - Kiểu số `1.234,5` hoặc `1,234.5`.
  - Đơn vị góc: độ, độ-phút-giây hoặc radian.
- *Bắt điểm*: bật/tắt, chọn loại điểm, chỉnh vùng bắt, bỏ qua nét kích thước.
- *Hiển thị*:
  - Nền xám tối, đen hoặc trắng. Trên nền trắng, nét màu trắng tự thành đen.
  - Vẽ đơn sắc, độ dày nét.
  - Hiện chữ, hiện kích thước ghi.
- *File & bộ nhớ*: file gần đây, xoá lịch sử, **tải sẵn bộ đọc DWG**.
- *Khác*: khôi phục mặc định, phiên bản, giấy phép.

---

## 1. Chạy thử trên điện thoại

Cần có: máy tính cài **Node.js 20+** (https://nodejs.org), và app **Expo Go** trên điện thoại (tải ở CH Play hoặc App Store).

```bash
cd cad-measure
npm install
npx expo install expo@latest     # nâng lên Expo SDK mới nhất cho khớp với Expo Go
npx expo install --fix           # chỉnh các thư viện cho đúng phiên bản SDK
npx expo start
```

Quét mã QR: trên Android dùng Expo Go, trên iPhone dùng app Camera. Điện thoại và máy tính phải dùng **chung Wi-Fi**. Nếu không kết nối được, chạy `npx expo start --tunnel`.

## 2. Build file APK để cài và chia sẻ

```bash
npm install -g eas-cli
eas login                    # tài khoản expo.dev miễn phí
npm run build:apk            # = eas build -p android --profile preview
```

- Lần đầu, EAS hỏi có tạo khoá ký (keystore) không: chọn **Yes**.
- Khoảng 10–20 phút sau sẽ có **link tải APK**. Gửi link cho ai cũng cài được (cho phép "Cài từ nguồn không xác định" khi Android hỏi).
- Đưa lên CH Play: chạy `npm run build:aab`. Cần tài khoản Google Play Developer, phí 25 USD trả một lần.
- Mỗi lần ra bản mới: tăng `version` và `android.versionCode` trong `app.json`.

**Build ngay trên máy (không xếp hàng)**: cần Android Studio cài sẵn Android SDK và JDK 17.

```bash
npx expo prebuild -p android
cd android && ./gradlew assembleRelease     # Windows: gradlew.bat assembleRelease
```

File APK nằm ở `android/app/build/outputs/apk/release/`.

## 3. Thông tin app

| | |
|---|---|
| Tên hiển thị | CADo |
| Mã gói | `com.cadoapp.measure`. Muốn đổi thì đổi **trước lần phát hành đầu tiên**. |
| Icon, ảnh khởi động | thư mục `assets/` |
| Bộ nhận diện | tên, màu, kiểu chữ trong bảng thiết kế "CADo – Nhận diện thương hiệu" |

---

## Đọc file DWG như thế nào

DWG là định dạng đóng của Autodesk. App dùng **LibreDWG**, thư viện mã nguồn mở của GNU, đã được dịch sang WebAssembly qua gói `@mlightcad/libredwg-web` 0.9.0:

1. Khi bạn chọn file `.dwg`, app tạo một **WebView ẩn** (1×1 pixel, không hiển thị).
2. File được gửi vào WebView theo từng phần. LibreDWG đọc file và trả về dữ liệu bản vẽ.
3. `src/dwg/dwgToDxf.ts` chuyển dữ liệu đó thành DXF, rồi đi qua cùng bộ đọc/đo như file DXF.

Lưu ý:
- **Lần đầu cần Internet** để tải bộ đọc (~8 MB, từ cdn.jsdelivr.net). Sau đó bộ đọc được lưu lại nên dùng được khi không có mạng. Có thể tải trước trong *Cài đặt → Tải sẵn bộ đọc DWG*.
- LibreDWG đọc DWG từ R13 đến 2018 trở lên. File rất mới hoặc có đối tượng đặc biệt có thể bị thiếu một phần. Khi đó hãy xuất DXF từ AutoCAD (`SAVEAS`) hoặc dùng ODA File Converter.
- **Giấy phép**: LibreDWG dùng GPL-3.0. CADo phát hành theo **AGPL-3.0**, tương thích với GPL-3.0 (xem mục Giấy phép bên dưới).

## Giới hạn hiện tại

- Khối đặc 3D (3DSOLID / REGION / BODY) chưa hiển thị và chưa tính vào chiều cao. App có cảnh báo khi gặp. Bản vẽ 3D làm từ 3DFACE, mesh hoặc polyline 3D thì vẫn đo được chiều cao.
- Chưa vẽ mẫu tô (HATCH), ảnh chèn (IMAGE), layout giấy (Paper space).
- Chưa hỗ trợ DXF nhị phân. AutoCAD mặc định lưu DXF dạng chữ nên ít gặp.
- File DWG rất lớn (vài chục MB) có thể chậm hoặc thiếu bộ nhớ trên máy yếu.

## Cấu trúc code

```
App.tsx                          Điều hướng: trang chủ ↔ xem bản vẽ, Cài đặt
src/dxf/parser.ts                Bộ đọc DXF, lọc layer
src/dxf/geometry.ts              Toán hình: ma trận block/OCS, cung, bulge, B-spline, diện tích
src/dxf/pick.ts                  Chọn đối tượng, bắt điểm theo loại
src/dwg/DwgEngine.tsx            WebView ẩn chạy LibreDWG (WebAssembly) để đọc DWG
src/dwg/dwgToDxf.ts              Chuyển dữ liệu LibreDWG → DXF
src/components/DrawingCanvas.tsx Vẽ bằng SVG, zoom/kéo bằng cử chỉ
src/components/InfoPanel.tsx     Bảng kích thước (Tổng thể / Đối tượng / Kích thước ghi)
src/components/LayerSheet.tsx    Bảng bật/tắt layer
src/screens/                     Trang chủ, xem bản vẽ, Cài đặt
src/settings/                    Lưu cài đặt, file gần đây
test/run.ts                      Kiểm tra tự động:  npm test
tools/make_sample.py             Sinh lại bản vẽ mẫu
```

## Giấy phép

CADo là phần mềm mã nguồn mở theo giấy phép **GNU Affero General Public License v3.0** (file `LICENSE`).
Mã nguồn: https://github.com/vuiview-coder/cado

Thư viện dùng kèm: LibreDWG / libredwg-web (GPL-3.0), React Native, Expo và các gói khác theo giấy phép riêng của chúng.
AutoCAD và DWG là nhãn hiệu của Autodesk, Inc. CADo không liên kết với Autodesk.
