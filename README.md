# Qining

Bộ câu hỏi phản ứng nhanh cho buổi họp và lớp học trực tuyến. Người tổ chức soạn câu hỏi, mở phòng rồi gửi link. Mọi người vào bằng tên và chức vụ, không cần tài khoản, và cùng trả lời từng câu theo nhịp của người tổ chức.

## Chạy

Cần [Bun](https://bun.sh) 1.3 trở lên.

```sh
bun install
bun run dev     # phát triển, tự nạp lại
bun run start   # chạy thật
bun test
```

Mở http://localhost:3000. Dữ liệu nằm trong một file SQLite, bảng được tạo tự động ở lần chạy đầu.

| Biến môi trường | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `PORT` | `3000` | Cổng HTTP và WebSocket |
| `DATABASE_PATH` | `data/qining.db` | File SQLite |
| `PUBLIC_URL` | theo request | Địa chỉ công khai, ví dụ `https://qining.congty.vn`. Cần đặt khi chạy sau reverse proxy HTTPS, để link tham gia và cookie đúng |
| `EMBED_ORIGINS` | trống | Các trang được nhúng phòng bằng iframe, cách nhau bằng dấu phẩy |
| `TRUST_PROXY` | `false` | Đặt `true` nếu proxy của bạn ghi `X-Forwarded-For` |
| `REVEAL_SECONDS` | `10` | Thời gian hiện đáp án trước khi tự chuyển câu, ở phòng có bật hiện đáp án |

Reverse proxy phải chuyển tiếp WebSocket ở `/ws/`. Ứng dụng giữ kết nối và đồng hồ trong bộ nhớ, nên chỉ chạy **một tiến trình** cho mỗi cơ sở dữ liệu.

## Cách hoạt động

Hai kênh:

- **Quản trị** (`/admin`): soạn bộ câu hỏi, mở phòng, điều khiển, xem và tải kết quả.
- **Công khai** (`/p/MÃ_PHÒNG`): tham gia và trả lời.

Một phòng đi qua các bước: chờ → câu hỏi → câu tiếp theo … → tổng kết. Nếu bật **Hiện đáp án sau mỗi câu** khi mở phòng, giữa hai câu có thêm bước đáp án và thống kê.

- **Chuyển câu**: người tổ chức tự bấm, hoặc tự chuyển theo giờ (mặc định 60 giây mỗi câu). Ở chế độ tự chuyển vẫn bấm chuyển sớm được.
- **Đáp án**: mặc định chỉ hiện khi phòng kết thúc. Lúc đó mỗi người tham gia thấy điểm, câu trả lời của mình và đáp án các câu đã hỏi.
- **Tổng kết**: người tổ chức xem số câu trả lời đúng, sai ở mỗi câu và danh sách người tham gia. Ở chế độ rõ ràng, lọc được theo từng người.
- **Một lượt**: mỗi người trả lời mỗi câu một lần, không sửa, không quay lại.
- **Khảo sát**: câu không đánh dấu đáp án đúng thì chỉ có thống kê, không chấm đúng sai.
- **Phòng giữ bản sao câu hỏi**: sửa bộ câu hỏi sau khi mở phòng không ảnh hưởng phòng đó.

### Ẩn danh nghĩa là gì

Ở chế độ ẩn danh, cơ sở dữ liệu không lưu ai đã trả lời gì. Mỗi câu trả lời chỉ kèm một mã băm từ token nằm trên máy người tham gia, đủ để chặn trả lời hai lần. Người tổ chức vẫn thấy danh sách người có mặt. Khi phòng chỉ có một hai người, thống kê tự nó có thể cho biết ai trả lời gì.

Màn hình chủ phòng luôn hiện đáp án và số câu trả lời đúng, sai từ lúc câu còn mở. Ở chế độ rõ ràng còn có ai trả lời gì. Đừng chiếu màn hình này cho cả phòng nếu chưa muốn lộ đáp án.

Trang quản trị chọn sẵn chế độ rõ ràng khi mở phòng. REST API mặc định là ẩn danh.

Chế độ theo dõi không đổi được sau khi mở phòng, và người tham gia được báo trước khi vào.

## Cấu trúc

```
src/server.ts      khởi động HTTP + WebSocket
src/app.ts         ghép route, header bảo mật, xử lý lỗi
src/rooms.ts       phòng: trạng thái, đồng hồ, câu trả lời, thống kê
src/live.ts        đẩy HTML do máy chủ render qua WebSocket
src/quizzes.ts     bộ câu hỏi
src/auth.ts        tài khoản, phiên, khoá API
src/routes/        trang SSR, REST API, WebSocket
views/             Handlebars
public/            CSS và JavaScript trình duyệt, không cần bước build
```

Trạng thái trực tiếp được render bằng cùng các partial Handlebars với trang SSR, nên trình duyệt chỉ thay nội dung mà không cần framework.

## REST API

Mọi nội dung gửi lên là JSON. Lỗi có dạng `{"error": {"message": "…", "path": ["questions", 1, "text"]}}`.

**Quản trị**, dùng `Authorization: Bearer KHOÁ_API` (tạo ở mục Tích hợp):

| | |
| --- | --- |
| `GET` · `PUT /api/account` | Thông tin tài khoản: `{"name", "email", "currentPassword"}`. `currentPassword` chỉ cần khi đổi email |
| `PUT /api/account/password` | `{"currentPassword", "newPassword"}` |
| `GET /api/quizzes` · `POST /api/quizzes` | Danh sách, tạo mới |
| `GET` · `PUT` · `DELETE /api/quizzes/:id` | Đọc, ghi đè toàn bộ, xoá |
| `POST /api/quizzes/:id/rooms` | Mở phòng: `{"tracking": "anonymous"\|"identified", "advance": "manual"\|"auto", "seconds": 60, "showAnswers": false}`. Trả về `joinUrl` |
| `GET /api/rooms` · `GET` · `DELETE /api/rooms/:id` | Danh sách, đọc, xoá phòng |
| `POST /api/rooms/:id/advance` · `/end` | Sang bước kế, kết thúc. Gửi `{"version": n}` với `version` vừa đọc từ phòng. Lệch thì trả 409, nhờ vậy hai lệnh trùng nhau không nhảy cóc |
| `GET /api/rooms/:id/results` · `/results.csv` | Kết quả các câu đã đóng |

Ví dụ một bộ câu hỏi:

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

**Công khai**, dành cho hệ thống tự dựng giao diện tham gia:

| | |
| --- | --- |
| `GET /api/public/rooms/:code` | Thông tin phòng |
| `POST /api/public/rooms/:code/participants` | Vào phòng: `{"name", "role"}`. Trả về `token` |
| `GET /api/public/rooms/:code/state` | Câu hiện tại, kèm `Authorization: Bearer token`. Khi phòng kết thúc có thêm `score` và `results` |
| `POST /api/public/rooms/:code/answers` | `{"questionId", "choices": ["A"]}` hoặc `{"questionId", "text"}` |

## Giấy phép

FSL-1.1-MIT. Font Be Vietnam Pro theo giấy phép SIL OFL (`public/fonts/OFL.txt`).
