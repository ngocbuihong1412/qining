// @ts-check
import './admin.js'
import { api, busy, showError } from './api.js'

const form = /** @type {HTMLFormElement} */ (document.getElementById('settings'))
const root = document.documentElement

// Xem thử giao diện ngay khi chọn, chưa cần lưu.
form.addEventListener('change', () => {
  const theme = form.elements.theme.value
  if (theme === 'system') delete root.dataset.theme
  else root.dataset.theme = theme
})

form.addEventListener('submit', (e) => {
  e.preventDefault()
  showError(form, '')
  busy(form.querySelector('.primary'), async () => {
    const { theme, language, maxParticipants } = form.elements
    try {
      await api('PUT', '/api/account/settings', {
        theme: theme.value,
        language: language.value,
        maxParticipants: Number(maxParticipants.value),
      })
      // Tải lại để cả trang hiện bằng ngôn ngữ vừa chọn, rồi mới báo đã lưu.
      sessionStorage.setItem('qining:notice', 'settings_saved')
      location.reload()
    } catch (err) {
      showError(form, err.message)
    }
  })
})
