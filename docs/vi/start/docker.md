# Docker

Docker chạy Qining mà không cần cài Bun. Dữ liệu nằm trong một volume, tách khỏi ứng dụng.

## Yêu cầu

- [Docker](https://docs.docker.com/get-started/get-docker/) có Docker Compose
- Git, để tải mã nguồn

## Khởi động

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

Mở `http://localhost:3000`. Lần đầu sẽ lâu hơn vì phải dựng image. Sau đó, ứng dụng tự chạy lại khi Docker hoặc máy khởi động lại.

| Lệnh | Công dụng |
| --- | --- |
| `docker compose ps` | Kiểm tra ứng dụng có đang chạy tốt không |
| `docker compose logs -f` | Theo dõi log |
| `docker compose down` | Dừng. Dữ liệu vẫn được giữ |

> `docker compose down -v` xoá luôn volume, cùng mọi tài khoản, bộ câu hỏi và kết quả trong đó.

## Cấu hình

Tạo file `.env` cạnh `compose.yaml`:

```sh
PUBLIC_URL=https://qining.congty.vn
TRUST_PROXY=true
QINING_PORT=127.0.0.1:3000
```

Rồi chạy lại `docker compose up -d` để áp dụng.

`QINING_PORT` là cổng trên máy của bạn. Khi có `127.0.0.1:` ở đầu, chỉ chính máy đó truy cập được, đúng với trường hợp chạy sau reverse proxy. Các biến còn lại xem ở [Cấu hình máy chủ](configuration.md). `PORT` và `DATABASE_PATH` cố định bên trong container.

Muốn điện thoại cùng mạng vào được, chỉ cần đặt `PUBLIC_URL`, ví dụ `PUBLIC_URL=http://192.168.1.20:3000`.

## Dùng image có sẵn

Mỗi bản phát hành cũng có một image, cho máy Intel/AMD và ARM. Cách này không cần mã nguồn:

```sh
docker run -d --name qining --restart unless-stopped \
  -p 3000:3000 -v qining-data:/app/data \
  -e PUBLIC_URL=https://qining.congty.vn \
  ghcr.io/ngocbuihong1412/qining:1
```

Tag `1` luôn theo bản 1.x mới nhất. Muốn giữ đúng một phiên bản, hãy ghi đầy đủ, ví dụ `1.0.0`.

## Sao lưu

Làm được khi ứng dụng đang chạy. Lệnh đầu lưu một bản sao trong volume, lệnh sau chép nó về máy bạn:

```sh
docker compose exec qining bun run backup data/backup.db
docker compose cp qining:/app/data/backup.db .
```

Lệnh sao lưu không ghi đè file đã có, nên mỗi lần hãy dùng một tên mới.

## Nâng cấp

[Sao lưu](#sao-lưu) trước, rồi chạy:

```sh
git pull
docker compose up -d --build
```

Cơ sở dữ liệu được nâng cấp tự động khi khởi động. Hãy nâng cấp lúc không có phòng nào đang chạy.
