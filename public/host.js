// @ts-check
import './admin.js'
import { api, busy, notice } from './api.js'
import { connect } from './live.js'

const host = document.getElementById('host')
const { roomId } = host.dataset

const setText = (selector, value) => {
  for (const el of host.querySelectorAll(selector)) el.textContent = value
}

if (!('ended' in host.dataset)) {
  connect(`/ws/host/${roomId}`, {
    onMessage(message) {
      if (message.type !== 'presence') return
      setText('[data-online]', message.online)
      setText('[data-answered]', message.answered)
      const people = document.getElementById('people')
      if (people && message.people !== null) people.innerHTML = message.people
      // Chỉ thay phần ruột để giữ vị trí cuộn. Bỏ qua bảng của câu trước nếu tin tới muộn.
      const roster = host.querySelector(`[data-roster="${message.version}"]`)
      if (roster && message.roster !== null) roster.innerHTML = message.roster
    },
  })
}

host.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const { action, version, copy } = button.dataset
  if (copy) {
    try {
      await navigator.clipboard.writeText(copy)
      notice('Đã sao chép link tham gia.')
    } catch {
      notice(`Link tham gia: ${copy}`)
    }
  }
  if (action) {
    if (action === 'end' && !confirm('Kết thúc phòng ngay? Không mở lại được.')) return
    busy(button, async () => {
      try {
        await api('POST', `/api/rooms/${roomId}/${action}`, { version: Number(version) })
      } catch (err) {
        // 409: đồng hồ hoặc một tab khác vừa chuyển câu, màn hình sẽ tự cập nhật.
        if (err.status !== 409) notice(err.message)
      }
    })
  }
})
