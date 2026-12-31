// @ts-check
import { api, busy, showError } from './api.js'
import { lang } from './i18n.js'
import { connect, showUnavailable } from './live.js'

const { code } = document.getElementById('play').dataset
const storageKey = `qining:${code}`

// Trong iframe, trình duyệt có thể chặn bộ nhớ: khi đó vẫn chơi được, chỉ mất lượt nếu tải lại trang.
const store = {
  get() {
    try {
      return localStorage.getItem(storageKey)
    } catch {
      return null
    }
  },
  set(value) {
    try {
      value ? localStorage.setItem(storageKey, value) : localStorage.removeItem(storageKey)
    } catch {}
  },
}

let token = store.get()

const enter = () =>
  connect(`/ws/play/${code}?lang=${lang}`, {
    hello: { type: 'hello', token },
    onRejected() {
      store.set(null)
      location.reload()
    },
  })

if (token) enter()

/** Đánh dấu ô bị lỗi và đưa câu báo lỗi về ngay dưới ô đó. */
function markField(form, name) {
  for (const input of form.querySelectorAll('[aria-invalid]')) input.removeAttribute('aria-invalid')
  const input = name && form.querySelector(`input[name="${name}"]`)
  if (!input) return
  input.setAttribute('aria-invalid', 'true')
  input.setAttribute('aria-describedby', 'join-error')
  input.after(form.querySelector('[data-error]'))
  input.focus()
}

document.addEventListener('submit', (e) => {
  const form = /** @type {HTMLFormElement} */ (e.target)
  e.preventDefault()
  showError(form, '')
  if (form.id === 'join') markField(form)
  busy(form.querySelector('button'), async () => {
    const data = new FormData(form)
    try {
      if (form.id === 'join') {
        const joined = await api('POST', `/api/public/rooms/${code}/participants`, Object.fromEntries(data))
        token = joined.token
        store.set(token)
        enter()
      } else {
        await api(
          'POST',
          `/api/public/rooms/${code}/answers`,
          { questionId: form.dataset.questionId, choices: data.getAll('choice'), text: data.get('text') ?? '' },
          token,
        )
      }
    } catch (err) {
      if (form.id !== 'join') return showError(form, err.message)
      if (err.status === 409) return showUnavailable(err.message)
      markField(form, err.path?.[0])
      showError(form, err.message)
    }
  })
})
