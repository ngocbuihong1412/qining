# Triển khai

## Chọn cách chạy

| | Docker | Bun |
| --- | --- | --- |
| Hợp với | Máy chủ chỉ muốn cài một lần | Người muốn sửa mã nguồn, hoặc máy chủ đã có Bun |
| Cần cài | Docker | Bun và Git |
| Tự chạy lại khi lỗi hoặc khởi động lại máy | Có sẵn | Cần trình quản lý dịch vụ như systemd |
| Hướng dẫn | [Docker](docker.md) | [Cài đặt](installation.md) |

Phần còn lại của trang áp dụng cho cả hai cách, trừ chỗ có ghi riêng.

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

Với Docker, đặt `PUBLIC_URL`, `TRUST_PROXY` và `QINING_PORT` trong `.env` như ở trang [Docker](docker.md#cấu-hình). Với Bun, chạy ứng dụng với các biến sau:

```sh
PUBLIC_URL=https://qining.congty.vn TRUST_PROXY=true bun run start
```

## Kiểm tra máy chủ

`GET /healthz` trả về `ok` khi máy chủ đang chạy.

## Sao lưu

Lệnh này lưu một bản sao đầy đủ, kể cả khi ứng dụng đang chạy:

```sh
bun run backup qining-backup.db
```

Nếu không ghi tên file, bản sao nằm cạnh cơ sở dữ liệu, tên có ngày giờ. Đừng tự chép `qining.db` khi ứng dụng đang chạy, vì những thay đổi mới nhất có thể còn ở file khác. Với Docker, xem [Sao lưu](docker.md#sao-lưu).

Muốn khôi phục, hãy dừng ứng dụng, xoá `qining.db-wal` và `qining.db-shm` nếu có, rồi đặt bản sao vào chỗ `qining.db`.

## Nâng cấp

Với Docker, xem [Nâng cấp](docker.md#nâng-cấp). Với Bun:

1. Sao lưu cơ sở dữ liệu.
2. Lấy mã mới bằng `git pull`, rồi chạy `bun install`.
3. Khởi động lại ứng dụng. Cơ sở dữ liệu được nâng cấp tự động khi khởi động.

> Hãy nâng cấp lúc không có phòng nào đang chạy. Kết nối bị ngắt trong lúc khởi động lại. Người tham gia tự nối lại, và phòng có đồng hồ chạy tiếp từ chỗ đang dừng.

## Đăng ký mở

Ai mở được địa chỉ này cũng tạo được tài khoản người tổ chức. Nếu ứng dụng chỉ dành cho nội bộ, hãy [khoá đăng ký](configuration.md#khoá-đăng-ký) sau khi các người tổ chức đã có tài khoản. Bạn cũng có thể đặt nó trong mạng nội bộ hoặc sau một proxy có yêu cầu đăng nhập. Nếu người tham gia đến từ bên ngoài, hãy để mở `/p/`, `/public/`, `/api/public/` và `/ws/play/`.
