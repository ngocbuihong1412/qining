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

## Tài liệu

Tài liệu nằm trong thư mục `docs/` và được hiển thị ngay trong ứng dụng, ở đường dẫn `/docs`:

- Cài đặt: [biến môi trường](docs/vi/start/configuration.md), [triển khai, sao lưu, nâng cấp](docs/vi/start/deployment.md)
- Sử dụng: [soạn câu hỏi](docs/vi/use/quizzes.md), [nhập từ Excel](docs/vi/use/excel.md), [điều khiển phòng](docs/vi/use/rooms.md), [cấu hình và ngôn ngữ](docs/vi/use/settings.md)
- Phát triển: [kiến trúc](docs/vi/develop/architecture.md), [REST API](docs/vi/develop/rest-api.md), [bản dịch và tài liệu](docs/vi/develop/translations.md)

English documentation: [docs/en](docs/en/README.md).

## Giấy phép

FSL-1.1-MIT. Font Be Vietnam Pro theo giấy phép SIL OFL (`public/fonts/OFL.txt`).
