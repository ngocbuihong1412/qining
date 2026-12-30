// @ts-check

/** Gọi REST API. Lỗi trả về luôn có message hiển thị được. */
export async function api(method, path, body, token) {
  let res
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new Error('Không kết nối được máy chủ. Hãy kiểm tra mạng rồi thử lại.')
  }
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const error = new Error(data?.error?.message ?? 'Máy chủ gặp lỗi. Hãy thử lại sau ít phút.')
    throw Object.assign(error, { status: res.status, path: data?.error?.path })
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
