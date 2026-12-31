// @ts-check
import { lang, t } from './i18n.js'

/** Gọi REST API. body là Blob thì gửi nguyên nội dung file. Lỗi trả về luôn có message hiển thị được. */
export async function api(method, path, body, token) {
  const isFile = body instanceof Blob
  let res
  try {
    res = await fetch(path, {
      method,
      headers: {
        // Để thông báo lỗi cùng ngôn ngữ với trang, không theo ngôn ngữ của trình duyệt.
        'Accept-Language': lang,
        ...(body === undefined ? {} : { 'Content-Type': isFile ? body.type : 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined || isFile ? body : JSON.stringify(body),
    })
  } catch {
    throw new Error(t('network'))
  }
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? t('server'))
    throw Object.assign(error, { status: res.status, path: data?.error?.path, details: data?.error?.details })
  }
  return data
}

export function showError(scope, message) {
  const el = scope.querySelector('[data-error]')
  el.textContent = message
  el.hidden = !message
}

let noticeTimer
export function notice(message) {
  const el = document.getElementById('notice')
  el.textContent = message
  el.hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = setTimeout(() => (el.hidden = true), 4000)
}

/** Chép vào bộ nhớ tạm. Trình duyệt không cho thì hiện nội dung để tự chép. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    notice(t('copied'))
  } catch {
    notice(t('copy_failed', { link: text }))
  }
}

/** Khoá nút trong lúc chờ, để bấm hai lần không gửi hai yêu cầu. */
export async function busy(button, work) {
  if (button.disabled) return
  button.disabled = true
  try {
    return await work()
  } finally {
    button.disabled = false
  }
}
