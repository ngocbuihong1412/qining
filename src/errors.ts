import type { ContentfulStatusCode } from 'hono/utils/http-status'
import type { z } from 'zod'
import { isMessageKey, t, type Lang, type MessageKey, type Params } from './i18n.js'

interface Extra {
  /** Vị trí lỗi trong dữ liệu gửi lên, ví dụ ['questions', 2, 'text']. */
  path?: (string | number)[]
  /** Giá trị điền vào câu thông báo. */
  params?: Params
  /** Danh sách lỗi cụ thể, khi một lần gửi có thể có nhiều lỗi. */
  details?: (lang: Lang) => string[]
}

/** Lỗi có thông báo hiển thị được cho người dùng. Câu thông báo nằm trong locales/. */
export class AppError extends Error {
  constructor(
    readonly status: ContentfulStatusCode,
    /** Khoá trong locales/, hoặc nguyên văn thông báo của Zod khi không có bản dịch. */
    readonly key: MessageKey | (string & {}),
    readonly extra: Extra = {},
  ) {
    super(key)
  }
}

export const notFound = (what: 'quiz' | 'room' | 'code') => new AppError(404, `error.${what}_not_found` satisfies MessageKey)

/** Thông báo của Zod chưa có trong locales/ thì giữ nguyên văn: nó chỉ ra trường bị sai cho người gọi API. */
export const errorMessage = (lang: Lang, key: MessageKey | (string & {}), params?: Params) =>
  isMessageKey(key) ? t(lang, key, params) : key

/** Giới hạn mà Zod gắn vào lỗi, để điền vào {max} và {min}. */
export const issueParams = (issue: z.core.$ZodIssue): Params =>
  issue.code === 'too_big' ? { max: Number(issue.maximum) } : issue.code === 'too_small' ? { min: Number(issue.minimum) } : {}
