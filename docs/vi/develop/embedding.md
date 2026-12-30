# Nhúng phòng

Hiện một phòng ngay trong trang nội bộ, như intranet hoặc hệ thống học tập.

## 1. Cho phép trang được nhúng

Trình duyệt chỉ hiện phòng trong iframe nếu máy chủ cho phép trang đó. Thêm địa chỉ của trang vào `EMBED_ORIGINS`, rồi khởi động lại ứng dụng:

```sh
EMBED_ORIGINS=https://intranet.congty.vn,https://hoc.congty.vn
```

## 2. Thêm iframe

```html
<iframe src="https://qining.congty.vn/p/ROOM_CODE?lang=vi" width="100%" height="640"></iframe>
```

Thay `ROOM_CODE` bằng mã phòng. `lang` không bắt buộc. Nếu bỏ đi, phòng dùng ngôn ngữ của người tổ chức.

Chỉ nhúng được trang tham gia. Trang quản trị không bao giờ nhúng được.

## Mở phòng từ hệ thống của bạn

1. Tạo khoá API ở trang **Tích hợp** và giữ khoá trên máy chủ của bạn.
2. Tạo bộ câu hỏi bằng `POST /api/quizzes`, hoặc dùng bộ có sẵn.
3. Mở phòng bằng `POST /api/quizzes/:id/rooms`, rồi đặt `code` nhận được vào iframe.
4. Sau khi phòng kết thúc, đọc kết quả từ `GET /api/rooms/:id/results`.

Chi tiết nằm ở trang [REST API](rest-api.md).

## Bộ nhớ trình duyệt

Một số trình duyệt chặn bộ nhớ trong iframe. Phòng vẫn chạy, nhưng người tham gia nào tải lại trang sẽ phải vào lại và chiếm thêm một chỗ.
