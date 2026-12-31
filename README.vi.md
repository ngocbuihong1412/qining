<div align="center">

# Qining.

**Đặt một câu hỏi. Cả phòng cùng trả lời.**

Quiz trực tiếp cho buổi họp và lớp học, chạy trên máy chủ của chính bạn.
Người tham gia không cần tài khoản, không cần cài ứng dụng.

[Chạy thử](#chạy-thử) · [Tính năng](#tính-năng) · [Tài liệu](docs/vi/README.md)

[English](README.md) · **Tiếng Việt** · [Français](README.fr.md) · [日本語](README.ja.md) · [简体中文](README.zh.md) · [العربية](README.ar.md)

<img src="docs/images/hero-vi-light.webp" width="49%" alt="Màn hình người tổ chức khi đang hỏi, bên cạnh điện thoại của người tham gia (giao diện sáng)">
<img src="docs/images/hero-vi-dark.webp" width="49%" alt="Màn hình người tổ chức khi đang hỏi, bên cạnh điện thoại của người tham gia (giao diện tối)">

</div>

## Vì sao có Qining?

"Có ai hỏi gì không?" Cả phòng im lặng. Ai cũng từng gặp cảnh này.

Qining giúp mọi người trong phòng đều có thể trả lời. Bạn gửi một đường link hoặc mã phòng sáu ký tự, mọi người nhập tên và chức vụ, rồi câu trả lời hiện dần trên màn hình của bạn.

Cài đặt cũng gọn: **một tiến trình, một file SQLite, không có bước build.** Câu hỏi và kết quả nằm lại trên máy chủ của bạn.

## Chạy thử

**Bằng Docker**

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
docker compose up -d
```

**Bằng [Bun](https://bun.sh)** 1.3 trở lên

```sh
git clone https://github.com/ngocbuihong1412/qining.git
cd qining
bun install
bun run start
```

Mở <http://localhost:3000>, tạo tài khoản người tổ chức và viết câu hỏi đầu tiên.

**Muốn vào bằng điện thoại?** Điện thoại không mở được `localhost`. Hãy chạy Qining với địa chỉ mạng của máy tính. Với Docker, đặt `PUBLIC_URL` trong file `.env`. Với Bun:

```sh
PUBLIC_URL=http://192.168.1.20:3000 bun run start
```

Muốn đưa lên internet? Xem [Triển khai](docs/vi/start/deployment.md).

## Cách hoạt động

1. **Soạn** bộ câu hỏi ngay trong ứng dụng, hoặc nhập từ Excel.
2. **Mở phòng** rồi gửi link hoặc mã phòng.
3. **Điều khiển trực tiếp.** Tự chuyển câu khi bạn sẵn sàng, hoặc để đồng hồ làm việc đó.
4. **Xem kết quả**, rồi tải về dạng CSV.

## Tính năng

| | |
| --- | --- |
| **Ba loại câu hỏi** | Một đáp án, nhiều đáp án và câu hỏi mở |
| **Ẩn danh hoặc có tên** | Chọn cho từng phòng. Ở phòng ẩn danh, cơ sở dữ liệu không lưu ai đã trả lời câu nào |
| **Theo nhịp của bạn** | Tự bấm chuyển câu, hoặc đặt đồng hồ từ 5 đến 600 giây |
| **Kết quả trực tiếp** | Thấy câu trả lời đến ngay khi câu hỏi còn mở |
| **Nhập từ Excel** | Điền vào file mẫu và tạo nhiều bộ câu hỏi cùng lúc |
| **Sáu ngôn ngữ** | Anh, Việt, Pháp, Nhật, Trung và Ả Rập, có cả bố cục từ phải sang trái |
| **Sáng và tối** | Theo thiết bị, hoặc theo lựa chọn của bạn |
| **Dễ kết nối** | Có REST API, và nhúng được phòng vào trang nội bộ hoặc hệ thống học tập |

## Tài liệu

Tài liệu cũng có sẵn trong ứng dụng, ở đường dẫn `/docs`.

| Tôi muốn… | Xem |
| --- | --- |
| Cài đặt và cấu hình | [Docker](docs/vi/start/docker.md) · [Bun](docs/vi/start/installation.md) · [Cấu hình](docs/vi/start/configuration.md) |
| Đưa lên mạng, sao lưu, nâng cấp | [Triển khai](docs/vi/start/deployment.md) |
| Soạn câu hỏi và mở phòng | [Bộ câu hỏi](docs/vi/use/quizzes.md) · [Excel](docs/vi/use/excel.md) · [Phòng](docs/vi/use/rooms.md) · [Kết quả](docs/vi/use/results.md) |
| Kết nối với hệ thống khác | [REST API](docs/vi/develop/rest-api.md) · [Nhúng](docs/vi/develop/embedding.md) |
| Hiểu mã nguồn | [Kiến trúc](docs/vi/develop/architecture.md) |

## Phát triển

```sh
bun run dev        # tự chạy lại khi mã nguồn thay đổi
bun test
bun run typecheck
```

Viết bằng TypeScript, [Hono](https://hono.dev), [Kysely](https://kysely.dev), SQLite và Handlebars. Phần chạy trên trình duyệt là JavaScript thuần.

## Đóng góp

Báo lỗi, ý tưởng và bản dịch đều được hoan nghênh. Hãy đọc [CONTRIBUTING.md](CONTRIBUTING.md) trước khi mở pull request. Muốn thêm ngôn ngữ, xem [hướng dẫn dịch](docs/vi/develop/translations.md).

Phát hiện lỗi bảo mật? Vui lòng báo riêng theo hướng dẫn trong [SECURITY.md](SECURITY.md).

## Giấy phép

Qining công khai mã nguồn theo giấy phép [FSL-1.1-MIT](LICENSE).

- **Được** dùng miễn phí, kể cả trong nội bộ công ty, và sửa theo ý mình.
- **Không được** đem bán, hoặc cung cấp thành sản phẩm hay dịch vụ cạnh tranh với Qining.
- **Sau hai năm** kể từ ngày phát hành, mỗi phiên bản sẽ dùng được theo giấy phép MIT.

Đây chỉ là phần tóm tắt. Nội dung có hiệu lực là file [LICENSE](LICENSE).

Font Be Vietnam Pro theo giấy phép [SIL Open Font License](public/fonts/OFL.txt).
