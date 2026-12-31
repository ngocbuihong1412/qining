# Kiến trúc

Qining là một dự án duy nhất, render ở máy chủ: TypeScript trên Bun, Hono cho HTTP và WebSocket, SQLite qua Kysely, và Handlebars cho HTML. Mã phía trình duyệt là các module JavaScript thuần, nên không có bước build.

## Các thư mục

```
src/server.ts      khởi động HTTP và WebSocket
src/app.ts         ghép route, header bảo mật, xử lý lỗi
src/rooms.ts       phòng: trạng thái, đồng hồ, câu trả lời, thống kê
src/live.ts        đẩy HTML do máy chủ render qua WebSocket
src/quizzes.ts     bộ câu hỏi
src/excel.ts       đọc file .xlsx thành bộ câu hỏi
src/auth.ts        tài khoản, phiên, khoá API, cấu hình
src/i18n.ts        ngôn ngữ và các câu hiển thị
src/docs.ts        dựng các trang từ docs/
src/db.ts          các bảng và migration
src/routes/        trang web, REST API, WebSocket, tài liệu
views/             mẫu Handlebars
public/            CSS, JavaScript trình duyệt, file Excel mẫu
locales/           mỗi ngôn ngữ một file JSON
docs/              tài liệu này, mỗi ngôn ngữ một thư mục
scripts/           sao lưu cơ sở dữ liệu, tạo file Excel mẫu
tests/             kiểm thử
```

## Phòng được cập nhật trực tiếp thế nào

1. Người tổ chức hoặc đồng hồ chuyển phòng sang bước kế tiếp. `rooms.ts` ghi trạng thái mới vào SQLite.
2. `live.ts` render mẫu tương ứng cho từng kết nối, theo ngôn ngữ của người đó.
3. Trình duyệt thay nội dung trang bằng HTML nhận được.

Các cập nhật trực tiếp dùng chung mẫu với lần tải trang đầu tiên.

Mỗi lần thay đổi, `version` của phòng tăng lên. Lệnh gửi tới phải ghi rõ version mà nó dựa vào, nên hai lệnh trùng nhau không làm nhảy câu.

## Thay đổi cơ sở dữ liệu

Thêm migration mới vào cuối `migrations` trong `src/db.ts`. Nó tự chạy ở lần khởi động kế tiếp. Không sửa migration đã phát hành, và đặt giá trị mặc định cho cột mới sao cho dữ liệu cũ vẫn chạy như trước.

## Kiểm thử

`bun test` chạy một máy chủ thật ở cổng còn trống với cơ sở dữ liệu tạm, rồi gọi qua HTTP và WebSocket. Trước khi gửi thay đổi, hãy chạy thêm `bun run typecheck`.

GitHub Actions chạy cả hai cho mỗi pull request, rồi khởi động image Docker để kiểm tra. Tag `v*` sẽ phát hành bản mới kèm image.
