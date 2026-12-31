// @ts-check
import './admin.js'
import { api, busy, showError } from './api.js'

const form = /** @type {HTMLFormElement} */ (document.getElementById('room'))
const seconds = /** @type {HTMLElement} */ (form.querySelector('[data-seconds]'))

/** Hiện giải thích của lựa chọn đang chọn. Thời gian mỗi câu chỉ cần khi tự chuyển theo giờ. */
function sync() {
  const chosen = new FormData(form)
  const values = [...chosen.values()]
  for (const hint of form.querySelectorAll('[data-hint]')) hint.hidden = !values.includes(hint.dataset.hint)
  seconds.hidden = form.elements.advance.value !== 'auto'
  // Ô đang ẩn không được chặn việc gửi form.
  form.elements.seconds.disabled = seconds.hidden
}
form.addEventListener('change', sync)
sync()

form.addEventListener('submit', (e) => {
  e.preventDefault()
  showError(form, '')
  busy(form.querySelector('.actions .primary'), async () => {
    const { tracking, advance, showAnswers, maxParticipants } = form.elements
    try {
      const room = await api('POST', `/api/quizzes/${form.dataset.quizId}/rooms`, {
        tracking: tracking.value,
        advance: advance.value,
        showAnswers: showAnswers.value === 'on',
        maxParticipants: Number(maxParticipants.value),
        ...(advance.value === 'auto' ? { seconds: Number(form.elements.seconds.value) } : {}),
      })
      location.href = `/admin/rooms/${room.id}`
    } catch (err) {
      showError(form, err.message)
    }
  })
})
