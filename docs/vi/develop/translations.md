# Bản dịch và tài liệu

## Sửa chữ trong ứng dụng

Mọi câu chữ nằm trong `locales/`, mỗi ngôn ngữ một file JSON. Tiếng Anh là ngôn ngữ chính: câu nào thiếu ở file khác thì hiện bản tiếng Anh.

- Trong mẫu: `{{t "room.limit"}}`, hoặc kèm giá trị `{{t "common.question_n" n=3}}`
- Trong mã máy chủ: `t(lang, 'room.limit')`
- Trong mã trình duyệt: `t('saved')`, cho các khoá bắt đầu bằng `js.`

Giữ nguyên các tên trong ngoặc nhọn, như `{n}`. Kiểm thử sẽ kiểm tra mọi ngôn ngữ có đủ khoá và đúng các tên này.

Khi báo lỗi, hãy dùng `AppError` với một khoá thay vì viết thẳng câu chữ. Câu hiển thị được chọn khi gửi kết quả.

## Thêm ngôn ngữ

1. Chép `locales/en.json` thành file mới, đặt tên theo mã ngôn ngữ, rồi dịch.
2. Thêm mã vào `LANGS` và tên vào `NAMES` trong `src/i18n.ts`. Với ngôn ngữ viết từ phải sang trái, sửa thêm `direction`.
3. Thêm ví dụ và lời nhắc của ngôn ngữ đó vào `scripts/build-templates.py`, rồi tạo lại file Excel mẫu:

```sh
pip install openpyxl
python3 scripts/build-templates.py
```

Chạy lại lệnh này mỗi khi sửa một khoá bắt đầu bằng `excel.`.

> Để bố cục đúng ở cả hai chiều viết, hãy dùng thuộc tính CSS như `margin-inline-start` thay cho `margin-left`, và thêm `dir="auto"` cho nội dung do người dùng nhập.

## Sửa tài liệu này

Tài liệu là các file Markdown trong `docs/`, mỗi ngôn ngữ một thư mục, sắp xếp giống GitBook:

- `SUMMARY.md` là mục lục bên trái. Mỗi tiêu đề `##` bắt đầu một nhóm.
- `README.md` là trang đầu, ở `/docs`.
- Link tới trang khác bằng đường dẫn file, như `[Kết quả](../use/results.md)`. Nhờ vậy link chạy đúng cả trong ứng dụng lẫn trên GitHub.

Để thêm trang, tạo file trong `docs/en/` rồi ghi vào `docs/en/SUMMARY.md`. Để dịch, tạo file cùng đường dẫn trong thư mục của ngôn ngữ kia, và thêm tên trang vào `SUMMARY.md` ở đó. Trang chưa dịch sẽ hiện bản tiếng Anh.

Tài liệu được đọc khi máy chủ khởi động, nên hãy khởi động lại để thấy thay đổi.
