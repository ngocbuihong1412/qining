// @ts-check
import { t } from './i18n.js'

/**
 * Hộp thoại xác nhận cho các thao tác không hoàn tác được.
 * @param {{ title: string, message: string, action: string }} content
 * @returns {Promise<boolean>} true nếu người dùng đồng ý
 */
export function confirmDialog({ title, message, action }) {
  const dialog = document.createElement('dialog')
  dialog.className = 'confirm'
  dialog.setAttribute('role', 'alertdialog')
  dialog.setAttribute('aria-labelledby', 'confirm-title')
  dialog.setAttribute('aria-describedby', 'confirm-message')
  dialog.innerHTML = `
    <form method="dialog" class="stack">
      <h2 id="confirm-title"></h2>
      <p id="confirm-message"></p>
      <div class="actions">
        <button class="secondary" value="cancel" autofocus></button>
        <button class="destructive" value="ok"></button>
      </div>
    </form>`
  // Nội dung do người dùng nhập, nên chỉ gán dạng chữ.
  dialog.querySelector('h2').textContent = title
  dialog.querySelector('p').textContent = message
  dialog.querySelector('.secondary').textContent = t('cancel')
  dialog.querySelector('.destructive').textContent = action
  document.body.append(dialog)
  dialog.showModal()
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      dialog.remove()
      resolve(dialog.returnValue === 'ok')
    })
  })
}
