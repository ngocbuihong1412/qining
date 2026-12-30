// @ts-check
import { api, busy, notice, showError } from './api.js'
import { confirmDialog } from './confirm.js'
import { lang, t } from './i18n.js'

for (const el of document.querySelectorAll('time')) {
  el.textContent = new Date(el.dateTime).toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short', numberingSystem: 'latn' })
}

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

const keyButton = document.querySelector('[data-api-key]')
keyButton?.addEventListener('click', () =>
  busy(keyButton, async () => {
    try {
      const { apiKey } = await api('POST', '/api/account/api-key', {})
      const box = document.querySelector('[data-api-key-result]')
      box.querySelector('code').textContent = apiKey
      box.hidden = false
    } catch (err) {
      notice(err.message)
    }
  }),
)
