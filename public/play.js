// @ts-check
import { api, busy, showError } from './api.js'
import { lang } from './i18n.js'
import { connect } from './live.js'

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

document.addEventListener('submit', (e) => {
  const form = /** @type {HTMLFormElement} */ (e.target)
  e.preventDefault()
  showError(form, '')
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
      showError(form, err.message)
    }
  })
})
