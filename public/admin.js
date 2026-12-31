// @ts-check
import { api, busy, copyText, notice, showError } from './api.js'
import { confirmDialog } from './confirm.js'
import { lang, t } from './i18n.js'

/** Đổi giờ UTC do máy chủ ghi sang giờ của người xem. */
export function localTimes() {
  for (const el of document.querySelectorAll('time')) {
    el.textContent = new Date(el.dateTime).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short', numberingSystem: 'latn' })
  }
}
localTimes()

// Thông báo để lại từ trước khi tải lại trang.
const pending = sessionStorage.getItem('qining:notice')
if (pending) {
  sessionStorage.removeItem('qining:notice')
  notice(t(pending))
}

document.querySelector('[data-logout]')?.addEventListener('click', async () => {
  try {
    await api('POST', '/api/auth/logout', {})
    location.href = '/login'
  } catch (err) {
    notice(err.message)
  }
})

// Trong trang quản trị, ngôn ngữ là một phần của cấu hình tài khoản.
document.querySelector('[data-host-bar] .language nav')?.addEventListener('click', async (e) => {
  const link = e.target.closest('[data-lang]')
  if (!link) return
  e.preventDefault()
  try {
    const settings = await api('GET', '/api/account/settings')
    await api('PUT', '/api/account/settings', { ...settings, language: link.dataset.lang })
    location.reload()
  } catch (err) {
    notice(err.message)
  }
})

for (const button of document.querySelectorAll('[data-copy-from]')) {
  button.addEventListener('click', () => copyText(document.getElementById(button.dataset.copyFrom).value))
}

document.querySelector('[data-auth]')?.addEventListener('submit', (e) => {
  e.preventDefault()
  const form = /** @type {HTMLFormElement} */ (e.currentTarget)
  showError(form, '')
  busy(form.querySelector('button'), async () => {
    try {
      await api('POST', `/api/auth/${form.dataset.auth}`, Object.fromEntries(new FormData(form)))
      location.href = '/admin'
    } catch (err) {
      showError(form, err.message)
    }
  })
})

for (const button of document.querySelectorAll('[data-delete]')) {
  button.addEventListener('click', async () => {
    const { title, confirm: message } = button.dataset
    if (!(await confirmDialog({ title, message, action: t('delete') }))) return
    busy(button, async () => {
      try {
        await api('DELETE', button.dataset.delete)
        location.reload()
      } catch (err) {
        notice(err.message)
      }
    })
  })
}

// Khoá chỉ hiện một lần: bấm Xong là xoá khỏi trang.
function showKey(shown) {
  document.querySelector('[data-api-key-result]').hidden = !shown
  document.querySelector('[data-key-new]').hidden = shown
  document.querySelector('[data-key-card]').classList.toggle('tint', shown)
}
document.querySelector('[data-key-done]')?.addEventListener('click', () => {
  document.getElementById('api-key').value = ''
  showKey(false)
})

const keyButton = document.querySelector('[data-api-key]')
keyButton?.addEventListener('click', () =>
  busy(keyButton, async () => {
    try {
      const { apiKey } = await api('POST', '/api/account/api-key', {})
      document.getElementById('api-key').value = apiKey
      showKey(true)
    } catch (err) {
      notice(err.message)
    }
  }),
)
