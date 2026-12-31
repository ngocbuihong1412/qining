# REST API

Mọi việc người tổ chức làm được trong ứng dụng đều làm được qua HTTP.

## Quy tắc chung

- Gửi JSON với `Content-Type: application/json`, trừ khi nhập file Excel.
- Với các API quản trị, gửi `Authorization: Bearer API_KEY`. Tạo khoá ở trang **Tích hợp**. Khoá có toàn quyền trên các bộ câu hỏi và phòng của bạn, nên chỉ dùng ở phía máy chủ.
- Thông báo lỗi mặc định bằng tiếng Anh. Gửi `Accept-Language: vi` để nhận tiếng Việt.

```sh
curl https://qining.congty.vn/api/quizzes -H "Authorization: Bearer API_KEY"
```

### Lỗi

```json
{ "error": { "message": "Câu hỏi chưa có nội dung.", "path": ["questions", 1, "text"] } }
```

`path` cho biết vị trí bị lỗi trong dữ liệu bạn gửi. Khi nhập file, `details` liệt kê từng lỗi trong file.

| Mã | Ý nghĩa |
| --- | --- |
| 401 | Thiếu khoá hoặc khoá sai |
| 404 | Không tìm thấy, hoặc thuộc về người khác |
| 409 | Không làm được ở trạng thái hiện tại, ví dụ phòng đã đủ người hoặc đã kết thúc |
| 413 | Nội dung quá lớn |
| 415 | Sai `Content-Type` |
| 422 | Dữ liệu không hợp lệ |
| 429 | Thử quá nhiều lần |

## Tài khoản

| API | Công dụng |
| --- | --- |
| `GET` · `PUT /api/account` | `{"name", "email", "currentPassword"}`. Mật khẩu chỉ cần khi đổi email |
| `PUT /api/account/password` | `{"currentPassword", "newPassword"}` |
| `GET` · `PUT /api/account/settings` | `{"theme": "system"\|"light"\|"dark", "language": "vi", "maxParticipants": 50}` |

## Bộ câu hỏi

| API | Công dụng |
| --- | --- |
| `GET /api/quizzes` | Danh sách |
| `POST /api/quizzes` | Tạo mới |
| `POST /api/quizzes/import` | Tạo các bộ câu hỏi từ file Excel |
| `GET` · `PUT` · `DELETE /api/quizzes/:id` | Đọc, ghi đè toàn bộ, xoá |

```json
{
  "title": "Khởi động họp tuần",
  "questions": [
    { "type": "single", "text": "Thủ đô của Việt Nam?", "options": [{ "text": "Huế" }, { "text": "Hà Nội", "correct": true }] },
    { "type": "multiple", "text": "Số nào chẵn?", "options": [{ "text": "2", "correct": true }, { "text": "3" }, { "text": "4", "correct": true }] },
    { "type": "open", "text": "Bạn mong đợi gì ở buổi họp?", "sampleAnswer": "" }
  ]
}
```

### Nhập file Excel

Gửi thẳng nội dung file trong phần thân của yêu cầu:

```sh
curl https://qining.congty.vn/api/quizzes/import \
  -H "Authorization: Bearer API_KEY" \
  -H "Content-Type: application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" \
  --data-binary @cau-hoi.xlsx
```

Kết quả liệt kê các bộ vừa tạo: `{"quizzes": [{"id", "title", "questionCount"}]}`. Cấu trúc của file nằm ở trang [Nhập từ Excel](../use/excel.md).

## Phòng

| API | Công dụng |
| --- | --- |
| `POST /api/quizzes/:id/rooms` | Mở phòng. Kết quả có `joinUrl` |
| `GET /api/rooms` | Danh sách |
| `GET` · `DELETE /api/rooms/:id` | Đọc, xoá |
| `POST /api/rooms/:id/advance` | Sang bước kế tiếp |
| `POST /api/rooms/:id/end` | Kết thúc phòng |
| `GET /api/rooms/:id/results` | Kết quả các câu đã đóng |
| `GET /api/rooms/:id/results.csv` | Như trên, dạng CSV |

Khi mở phòng, trường nào cũng có thể bỏ trống:

| Trường | Mặc định | Giá trị |
| --- | --- | --- |
| `tracking` | `anonymous` | `anonymous`, `identified` |
| `advance` | `manual` | `manual`, `auto` |
| `seconds` | `60` | 5 đến 600 |
| `showAnswers` | `false` | `true`, `false` |
| `maxParticipants` | theo cấu hình của bạn | 1 đến 1000 |

`advance` và `end` cần `{"version": n}`, với `version` bạn vừa đọc từ phòng. Nếu phòng đã sang bước khác, kết quả là 409.

## API công khai

Dùng để tự dựng giao diện tham gia. Không cần khoá API.

| API | Công dụng |
| --- | --- |
| `GET /api/public/rooms/:code` | Thông tin phòng |
| `POST /api/public/rooms/:code/participants` | Vào phòng với `{"name", "role"}`. Trả về `token`. Mỗi địa chỉ mạng tối đa 300 người một phút |
| `GET /api/public/rooms/:code/state` | Câu hiện tại. Khi phòng kết thúc có thêm `score` và `results` |
| `POST /api/public/rooms/:code/answers` | `{"questionId", "choices": ["A"]}` hoặc `{"questionId", "text"}` |

Với `state` và `answers`, gửi token trong `Authorization: Bearer TOKEN`.
