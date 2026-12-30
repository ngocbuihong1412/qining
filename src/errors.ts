import type { ContentfulStatusCode } from 'hono/utils/http-status'

/** Lỗi có thông báo hiển thị được cho người dùng. */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    message: string,
    /** Vị trí lỗi trong dữ liệu gửi lên, ví dụ ['questions', 2, 'text']. */
    readonly path?: (string | number)[],
  ) {
    super(message)
  }
}

export const notFound = (what = 'nội dung này') => new AppError(404, `Không tìm thấy ${what}.`)
