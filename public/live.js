// @ts-check
import { t } from './i18n.js'

const state = document.getElementById('state')
const clock = document.querySelector('[data-clock]')
const connection = document.querySelector('[data-connection]')

let frame
function runClock({ remainingMs, totalMs, phase }) {
  cancelAnimationFrame(frame)
  clock.hidden = remainingMs === null
  if (remainingMs === null) return
  const bar = clock.querySelector('progress')
  const label = clock.querySelector('span')
  // Đếm từ thời lượng còn lại do máy chủ gửi, nên không phụ thuộc giờ trên máy người xem.
  const endsAt = performance.now() + remainingMs
  const total = totalMs ?? Math.max(remainingMs, 1)
  const tick = () => {
    const left = Math.max(0, endsAt - performance.now())
    bar.value = left / total
    const text = t(phase === 'reveal' ? 'clock_reveal' : 'clock_question', { n: Math.ceil(left / 1000) })
    if (label.textContent !== text) label.textContent = text
    clock.classList.toggle('low', left <= 5000)
    if (left > 0) frame = requestAnimationFrame(tick)
  }
  tick()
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
        clock.hidden = true
        const text = document.createElement('p')
        text.className = 'big-line'
        text.textContent = t('room_deleted')
        state.replaceChildren(text)
      } else if (message.type === 'state') {
        if (message.version < version) return
        // Cùng một trạng thái (ví dụ vừa nối lại): giữ nguyên để không mất câu đang trả lời dở.
        if (message.key !== key) {
          const moved = message.version !== version && version !== -1
          version = message.version
          key = message.key
          state.innerHTML = message.html
          if (moved) {
            state.querySelector('.question')?.focus({ preventScroll: true })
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
