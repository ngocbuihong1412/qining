// @ts-check
/** Các câu js.* trong locales/, do máy chủ nhúng vào trang theo ngôn ngữ đang hiển thị. */
const messages = JSON.parse(document.getElementById('messages')?.textContent ?? '{}')

/** Ngôn ngữ của trang, ví dụ "vi" hoặc "zh-Hans". */
export const lang = document.documentElement.lang

/** @param {string} key @param {Record<string, string | number>} [params] */
export const t = (key, params = {}) =>
  (messages[key] ?? key).replace(/\{(\w+)\}/g, (whole, name) => String(params[name] ?? whole))
