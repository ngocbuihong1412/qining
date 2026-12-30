// @ts-check
import './admin.js'
import { api, busy, notice, showError } from './api.js'
import { t } from './i18n.js'

const profile = /** @type {HTMLFormElement} */ (document.getElementById('profile'))
const password = /** @type {HTMLFormElement} */ (document.getElementById('password'))

// Chỉ hỏi mật khẩu khi email thực sự thay đổi.
const confirmEmail = /** @type {HTMLElement} */ (profile.querySelector('[data-confirm-email]'))
const passwordInput = confirmEmail.querySelector('input')
function syncEmail() {
  const { email } = profile.elements
  const changed = email.value.trim().toLowerCase() !== email.defaultValue
  confirmEmail.hidden = !changed
  passwordInput.required = changed
  if (!changed) passwordInput.value = ''
}
profile.addEventListener('input', syncEmail)
syncEmail()

profile.addEventListener('submit', (e) => {
  e.preventDefault()
  showError(profile, '')
  busy(profile.querySelector('button'), async () => {
    try {
      const saved = await api('PUT', '/api/account', Object.fromEntries(new FormData(profile)))
      profile.elements.name.value = saved.name
      profile.elements.email.value = profile.elements.email.defaultValue = saved.email
      syncEmail()
      notice(t('account_saved'))
    } catch (err) {
      showError(profile, err.message)
    }
  })
})

password.addEventListener('submit', (e) => {
  e.preventDefault()
  showError(password, '')
  busy(password.querySelector('button'), async () => {
    try {
      await api('PUT', '/api/account/password', Object.fromEntries(new FormData(password)))
      password.reset()
      notice(t('password_changed'))
    } catch (err) {
      showError(password, err.message)
    }
  })
})
