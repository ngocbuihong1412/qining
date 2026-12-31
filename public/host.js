// @ts-check
import { localTimes } from './admin.js'
import { api, busy, copyText, notice } from './api.js'
import { confirmDialog } from './confirm.js'
import { t } from './i18n.js'
import { connect } from './live.js'

const host = document.getElementById('host')
const { roomId, joinUrl } = host.dataset

const setText = (selector, value) => {
  for (const el of host.querySelectorAll(selector)) el.textContent = value
}

const showJoinUrl = () => setText('[data-join-text]', joinUrl)
/** Đủ người trả lời thì nhãn chuyển sang màu xanh. */
const markAnswered = () => {
  const pill = host.querySelector('[data-answered-pill]')
  if (!pill) return
  const [answered, joined] = ['answered', 'joined'].map((key) => Number(pill.querySelector(`[data-${key}]`).textContent))
  pill.classList.toggle('good', joined > 0 && answered >= joined)
}
showJoinUrl()
markAnswered()

if (!('ended' in host.dataset)) {
  connect(`/ws/host/${roomId}`, {
    onMessage(message) {
      if (message.type === 'state') {
        showJoinUrl()
        localTimes()
        markAnswered()
      }
      if (message.type !== 'presence') return
      setText('[data-online]', message.online)
      setText('[data-joined]', message.joined)
      setText('[data-answered]', message.answered)
      markAnswered()
      const people = document.getElementById('people')
      if (people && message.people !== null) people.innerHTML = message.people
      // Chỉ thay phần ruột để giữ vị trí cuộn. Bỏ qua bảng của câu trước nếu tin tới muộn.
      const roster = host.querySelector(`[data-roster="${message.version}"]`)
      if (roster && message.roster !== null) roster.innerHTML = message.roster
      const live = host.querySelector(`[data-live="${message.version}"]`)
      if (live && message.live !== null) live.innerHTML = message.live
    },
  })
}

async function endRoom() {
  const ok = await confirmDialog({
    title: t('end_title'),
    message: t('end_text'),
    action: t('end_action'),
  })
  if (!ok) return
  // Đồng hồ có thể đã chuyển câu trong lúc hộp thoại mở, nên đọc lại version. Lệch nữa thì thử thêm vài lần.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const { status, version } = await api('GET', `/api/rooms/${roomId}`)
      if (status !== 'ended') await api('POST', `/api/rooms/${roomId}/end`, { version })
      return
    } catch (err) {
      if (err.status !== 409) return notice(err.message)
    }
  }
  notice(t('end_failed'))
}

// Chọn một người ở màn hình tổng kết: tải lại trang với bộ lọc đó.
host.addEventListener('change', (e) => {
  if (e.target.matches('[data-person-filter]')) e.target.form.requestSubmit()
})

host.addEventListener('click', (e) => {
  const button = e.target.closest('button')
  if (!button) return
  const { action, version, copyLink } = button.dataset
  if (copyLink !== undefined) copyText(joinUrl)
  if (action) {
    if (action === 'end') return endRoom()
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
