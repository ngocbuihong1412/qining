# Nhập từ Excel

Bạn chuẩn bị câu hỏi trong Excel, rồi tạo nhiều bộ câu hỏi cùng lúc.

## Các bước

1. Ở trang **Bộ câu hỏi**, chọn **Nhập Excel**.
2. Tải file mẫu. File này theo ngôn ngữ bạn đang dùng trong ứng dụng.
3. Thay các ví dụ bằng câu hỏi của bạn, rồi lưu file ở dạng `.xlsx`.
4. Bấm **Chọn file Excel** để chọn file, rồi bấm **Nhập file**.

> Mỗi lần nhập luôn tạo bộ câu hỏi mới. Các bộ bạn đang có không bị thay đổi hay ghi đè, kể cả khi trùng tên. Nhập cùng một file hai lần sẽ tạo ra hai bản.

## Cấu trúc của file

**Mỗi sheet là một bộ câu hỏi.** Sao chép sheet để thêm bộ mới, và xoá các sheet ví dụ bạn không cần. Sheet trống được bỏ qua.

| Vị trí trong sheet | Nội dung |
| --- | --- |
| Dòng 1 | Tên bộ câu hỏi. Nếu để trống thì lấy tên của sheet |
| Dòng 2 | Mô tả, không bắt buộc |
| Dòng 4 | Tiêu đề các cột. Hãy giữ nguyên dòng này |
| Từ dòng 5 | Mỗi dòng một câu hỏi |

### Các cột

| Cột | Nội dung |
| --- | --- |
| Hình thức | Một đáp án, Nhiều đáp án hoặc Câu hỏi mở. Chọn trong danh sách |
| Câu hỏi | Nội dung câu hỏi |
| Đáp án A đến Đáp án H | Các đáp án. Ô nào không dùng thì để trống |
| Đáp án đúng | Chữ cái của đáp án đúng, ví dụ `B` hoặc `A, C`. Để trống nếu là câu khảo sát |
| Đáp án gợi ý | Chỉ dùng cho câu hỏi mở, không bắt buộc |

Nếu để trống hình thức, Qining tự suy ra: không có đáp án nào là câu hỏi mở, có nhiều chữ cái đúng là câu nhiều đáp án, còn lại là câu một đáp án.

File làm từ mẫu của ngôn ngữ này vẫn nhập được khi người tổ chức dùng ngôn ngữ khác.

## Khi file có lỗi

Chỉ khi cả file đều đúng thì các bộ câu hỏi mới được tạo. Ứng dụng liệt kê từng lỗi kèm tên sheet và số dòng. Bạn sửa trong Excel, lưu lại, rồi chọn file lần nữa.

### Ô đang ở định dạng ngày hoặc số

Excel tự đổi chữ như `1/2` thành ngày và `50%` thành `0,5`. Các ô trong file mẫu đã được đặt dạng Text để tránh việc này. Nếu bạn dán từ file khác, hãy chỉ dán giá trị, hoặc đổi ô sang dạng Text rồi gõ lại.

## Giới hạn

File tối đa 2 MB và 50 sheet. Các [giới hạn của bộ câu hỏi](quizzes.md#giới-hạn) cũng được áp dụng.
