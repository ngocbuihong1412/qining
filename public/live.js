// @ts-check
import { t } from './i18n.js'

const state = document.getElementById('state')
const connection = document.querySelector('[data-connection]')

let frame
function runClock({ remainingMs, phase }) {
  cancelAnimationFrame(frame)
  // Đồng hồ nằm trong #state, nên tìm lại sau mỗi lần thay nội dung.
  const clock = state.querySelector('[data-clock]')
  const low = state.querySelector('[data-clock-low]')
  if (!clock) return
  clock.hidden = remainingMs === null
  if (remainingMs === null) return
  // Đếm từ thời lượng còn lại do máy chủ gửi, nên không phụ thuộc giờ trên máy người xem.
  const endsAt = performance.now() + remainingMs
  const tick = () => {
    const left = Math.max(0, endsAt - performance.now())
    const n = Math.ceil(left / 1000)
    const text = phase === 'reveal' ? t('clock_reveal', { n }) : [n / 60, n % 60].map((v) => String(Math.floor(v)).padStart(2, '0')).join(':')
    if (clock.textContent !== text) {
      clock.textContent = text
      if (low) low.textContent = t('clock_question', { n })
    }
    const urgent = phase === 'question' && left <= 5000
    clock.classList.toggle('bad', urgent)
    if (low) low.hidden = !urgent
    if (left > 0) frame = requestAnimationFrame(tick)
  }
  tick()
}

/** Phòng đầy, đã kết thúc hoặc bị xoá: không còn gì để làm ở đây ngoài việc rời đi. */
export function showUnavailable(message) {
  state.innerHTML = `
    <div class="page-head"><div class="heading"><p class="eyebrow"></p><h1 tabindex="-1"></h1></div></div>
    <div class="dock"><a class="button primary"></a></div>`
  state.querySelector('.eyebrow').textContent = t('unavailable')
  state.querySelector('h1').textContent = message
  const home = state.querySelector('a')
  home.href = state.dataset.home
  home.textContent = t('home')
  state.querySelector('h1').focus()
}

/**
 * Giữ kết nối và thay nội dung #state bằng HTML máy chủ gửi tới.
 * @param {string} path
 * @param {{ hello?: object, onMessage?: (m: any) => void, onRejected?: () => void }} handlers
 */
export function connect(path, { hello, onMessage, onRejected } = {}) {
  let retry = 0
  let version = -1
  let key = null
  let stopped = false

  const open = () => {
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}${path}`)
    ws.onopen = () => hello && ws.send(JSON.stringify(hello))
    ws.onmessage = (e) => {
      retry = 0
      connection.hidden = true
      const message = JSON.parse(e.data)
      if (message.type === 'gone') {
        stopped = true
        cancelAnimationFrame(frame)
        showUnavailable(t('room_deleted'))
      } else if (message.type === 'state') {
        if (message.version < version) return
        // Cùng một trạng thái (ví dụ vừa nối lại): giữ nguyên để không mất câu đang trả lời dở.
        if (message.key !== key) {
          const moved = message.version !== version && version !== -1
          version = message.version
          key = message.key
          state.innerHTML = message.html
          if (moved) {
            state.querySelector('[tabindex="-1"]')?.focus({ preventScroll: true })
            scrollTo(0, 0)
          }
        }
        runClock(message)
      }
      onMessage?.(message)
    }
    ws.onclose = (e) => {
      if (stopped) return
      if (e.code === 4401) return onRejected?.()
      connection.hidden = false
      setTimeout(open, Math.min(10_000, 500 * 2 ** retry++) * (0.5 + Math.random() / 2))
    }
  }
  open()
}
