# Triển khai

## Nơi chạy cần có gì

- **Ổ đĩa được giữ lại.** Toàn bộ dữ liệu nằm trong một file SQLite. Với nền tảng dùng ổ đĩa tạm thời, hãy gắn một volume và trỏ `DATABASE_PATH` vào đó.
- **Hỗ trợ WebSocket.** Proxy phải chuyển tiếp kết nối WebSocket ở `/ws/`.
- **Một tiến trình cho mỗi cơ sở dữ liệu.** Kết nối và đồng hồ nằm trong bộ nhớ, nên đừng chạy nhiều bản của ứng dụng trên cùng một file.

## Chạy sau Nginx

```nginx
server {
  server_name qining.congty.vn;
  client_max_body_size 3m;

  location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  }
}
```

Chạy ứng dụng với các biến sau:

```sh
PUBLIC_URL=https://qining.congty.vn TRUST_PROXY=true bun run start
```

## Kiểm tra máy chủ

`GET /healthz` trả về `ok` khi máy chủ đang chạy.

## Sao lưu

Dừng ứng dụng rồi chép file cơ sở dữ liệu. Muốn sao lưu khi ứng dụng đang chạy, hãy dùng công cụ dòng lệnh của SQLite, vì nó lấy cả những thay đổi chưa ghi vào file chính:

```sh
sqlite3 data/qining.db ".backup 'qining-backup.db'"
```

## Nâng cấp

1. Sao lưu cơ sở dữ liệu.
2. Lấy mã mới bằng `git pull`, rồi chạy `bun install`.
3. Khởi động lại ứng dụng. Cơ sở dữ liệu được nâng cấp tự động khi khởi động.

> Hãy nâng cấp lúc không có phòng nào đang chạy. Kết nối bị ngắt trong lúc khởi động lại. Người tham gia tự nối lại, và phòng có đồng hồ chạy tiếp từ chỗ đang dừng.

## Đăng ký mở

Ai mở được địa chỉ này cũng tạo được tài khoản người tổ chức. Nếu ứng dụng chỉ dành cho nội bộ, hãy đặt nó trong mạng nội bộ hoặc sau một proxy có yêu cầu đăng nhập. Nếu người tham gia đến từ bên ngoài, hãy để mở `/p/`, `/public/`, `/api/public/` và `/ws/play/`.
