# Công cụ vẽ sơ đồ CDM và mô hình vật lý (PDM) PomoGrow

| File | Nội dung |
|---|---|
| `cdm.py` | Nội dung và bố cục sơ đồ (24 thực thể); sửa thực thể, mối kết hợp ở đây |
| `pdm.py` | Mô hình vật lý kiểu PowerDesigner: cột, kiểu, khóa đọc từ CSDL đang chạy (bật MySQL trước); `NAMES` đối chiếu tên thật với tên tiếng Việt của CDM, `REL` là tên mối kết hợp của từng khóa ngoại. Báo lỗi khi lệch CSDL, in ra chữ nào đè đường nối. Thêm tham số `vang` để vẽ bảng màu vàng |
| `layout.py` | Hàm `fan`, `path`, `crosses` gom đường nối vào một cạnh bảng mà không cắt nhau; `docs/baocao/so_do2.py` cũng dùng |
| `tiles.mjs`, `stitch.py` | Chụp SVG lớn theo từng ô bằng Chrome rồi ghép thành PNG nét |

Hai sơ đồ bố cục ngang, đặt trên trang A4 ngang trong báo cáo (người dùng không in A3) nên chữ trong bảng vẽ to 21–22 px (Hình 3.11, Hình 3.16). Mỗi bảng cao đúng bằng số thuộc tính, không kéo dài; các đường nối tới Người Dùng và Vật Phẩm gom bằng `fan()`. Script tự báo khi đường cắt nhau hoặc chữ đè đường nối.

Xuất lại (chạy trong thư mục này, `clean` là bản sạch, `hl` là bản tô màu phần thay đổi so với CDM gốc):

```bash
python cdm.py clean ../CDM_PomoGrow.svg
node tiles.mjs <thư mục tạm> ../CDM_PomoGrow.svg <thư mục tạm>/cdm 3
python stitch.py <thư mục tạm>/cdm ../CDM_PomoGrow.png
```

Bản tô màu: thay `clean` bằng `hl` và `CDM_PomoGrow` bằng `CDM_PomoGrow_capnhat`.

Mô hình vật lý: `python pdm.py ../PDM_PomoGrow.svg`, rồi chụp và ghép như trên với tên `PDM_PomoGrow`.
