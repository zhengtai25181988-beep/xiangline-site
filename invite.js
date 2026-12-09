const values = new URLSearchParams(window.location.search).getAll('code');
const code = values.length === 1 ? values[0].trim().toUpperCase() : '';
const pattern = /^(?:CA-)?[A-Z2-7]{16}$/;

if (pattern.test(code)) {
  if (code.startsWith('CA-')) {
    document.querySelector('#invite-title').textContent = '领取校园邀请优惠';
  }
  const input = document.querySelector('#invite-code');
  const notice = document.querySelector('[data-invite-notice]');
  input.value = code;
  document.querySelector('[data-invite-details]').hidden = false;
  document.querySelector('[data-copy-code]').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(code);
      notice.textContent = '邀请码已复制，请在乡线应用注册时粘贴。';
    } catch {
      input.focus();
      input.select();
      notice.textContent = '邀请码已选中，请手动复制。';
    }
  });
} else {
  document.querySelector('[data-invite-empty]').hidden = false;
}
