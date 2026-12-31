# Cấu hình máy chủ

Máy chủ đọc cấu hình từ biến môi trường. Biến nào cũng có thể bỏ trống.

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `PORT` | `3000` | Cổng HTTP và WebSocket |
| `DATABASE_PATH` | `data/qining.db` | File SQLite |
| `PUBLIC_URL` | theo request | Địa chỉ công khai, ví dụ `https://qining.congty.vn` |
| `EMBED_ORIGINS` | trống | Các trang được nhúng phòng bằng iframe, cách nhau bằng dấu phẩy |
| `TRUST_PROXY` | `false` | Đặt `true` nếu proxy của bạn ghi `X-Forwarded-For` |
| `ALLOW_REGISTRATION` | `true` | Đặt `false` để không ai tạo thêm được tài khoản người tổ chức |
| `REVEAL_SECONDS` | `10` | Thời gian hiện đáp án trước khi tự chuyển câu, ở phòng tự chuyển có bật hiện đáp án |

Bun cũng đọc file `.env` trong thư mục dự án:

```sh
PORT=8080
DATABASE_PATH=/var/lib/qining/qining.db
PUBLIC_URL=https://qining.congty.vn
```

## Khi nào cần PUBLIC_URL

Đặt biến này khi ứng dụng chạy sau reverse proxy HTTPS. Link tham gia và độ an toàn của cookie đăng nhập phụ thuộc vào nó.

## Khi nào cần TRUST_PROXY

Số lần thử đăng nhập và số người vào phòng được giới hạn theo địa chỉ mạng. Khi chạy sau proxy, mọi người đều có chung địa chỉ của proxy cho đến khi bạn bật biến này. Nếu người dùng truy cập thẳng vào ứng dụng thì hãy để tắt, vì khi bật họ có thể giả địa chỉ.

## Khoá đăng ký

Tạo đủ các tài khoản bạn cần, rồi đặt `ALLOW_REGISTRATION=false` và khởi động lại ứng dụng. Người tổ chức đã có tài khoản vẫn đăng nhập được, người tham gia vẫn vào phòng được. Khi cần thêm người tổ chức, hãy tạm bật lại.

## Cấu hình riêng của từng người tổ chức

Giao diện, ngôn ngữ và số người tối đa mặc định không nằm ở cấu hình máy chủ. Mỗi người tổ chức tự chỉnh trong ứng dụng. Xem [Cấu hình và ngôn ngữ](../use/settings.md).
