# Cài đặt

Qining chỉ gồm một tiến trình và một file SQLite. Không cần máy chủ cơ sở dữ liệu riêng, cũng không có bước build.

Trang này hướng dẫn chạy bằng Bun. Muốn chạy trong container, xem [Docker](docker.md).

## Yêu cầu

- [Bun](https://bun.sh) 1.3 trở lên
- Git, để tải mã nguồn

## Cài và chạy

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

Mở `http://localhost:3000`. Các bảng được tạo tự động ở lần chạy đầu, trong `data/qining.db`.

## Các lệnh

| Lệnh | Công dụng |
| --- | --- |
| `bun run start` | Chạy ứng dụng |
| `bun run dev` | Chạy khi phát triển, tự khởi động lại khi mã nguồn thay đổi |
| `bun test` | Chạy kiểm thử |
| `bun run backup` | Lưu một bản sao của cơ sở dữ liệu |
| `bun run typecheck` | Kiểm tra kiểu TypeScript |

## Cho người cùng mạng nội bộ tham gia

Điện thoại không mở được `localhost`. Hãy tìm địa chỉ của máy bạn trong mạng, ví dụ `192.168.1.20`, rồi chạy ứng dụng với địa chỉ đó:

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

Bạn cũng mở ứng dụng bằng chính địa chỉ này để link tham gia đúng. Muốn mọi người vào qua Internet, xem [Triển khai](deployment.md).
