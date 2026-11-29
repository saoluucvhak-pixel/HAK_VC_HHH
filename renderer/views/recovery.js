(function () {
  'use strict';
  /**
   * Quên mật khẩu quản trị → phục hồi bằng giấy phép HAK v4.
   * Dùng kênh riêng window.vcApi.recover (không qua App.api / kênh nghiệp vụ). Mọi xác minh mật mã nằm ở tiến trình chính.
   */
  const { h, toast } = App;
  const field = (label, input) => h('label', { class: 'field' }, label, input);

  App.openRecovery = async () => {
    const api = window.vcApi && window.vcApi.recover;
    if (!api) { toast('Phục hồi bằng giấy phép chỉ có trong bản cài đặt VC Cost trên Windows.', true); return; }

    const status = h('p', { role: 'status', 'aria-live': 'polite', class: 'tag red', style: { display: 'none', minHeight: '1.4em' } });
    const say = (text, ok) => { status.textContent = text || ''; status.className = 'tag ' + (ok ? 'green' : 'red'); status.style.display = text ? '' : 'none'; };
    const request = h('textarea', { readonly: true, rows: 4, spellcheck: 'false', 'data-recovery-request': '1', style: { width: '100%', fontFamily: 'var(--mono, monospace)', fontSize: '12px', wordBreak: 'break-all' } });
    const copy = h('button', { class: 'btn ghost', type: 'button', 'data-act': 'recovery-copy', disabled: true }, 'Sao chép mã');
    const response = h('textarea', { rows: 3, spellcheck: 'false', autocomplete: 'off', placeholder: 'HAKA4.…', 'data-recovery-response': '1', style: { width: '100%', fontFamily: 'var(--mono, monospace)', fontSize: '12px', wordBreak: 'break-all' } });
    const verify = h('button', { class: 'btn', type: 'button', 'data-act': 'recovery-verify', disabled: true }, 'Kiểm tra mã');
    const load = h('button', { class: 'btn', type: 'button', 'data-act': 'recovery-import', disabled: true }, 'Nạp file HAK…');
    const who = h('select', { 'data-recovery-user': '1' });
    const pw1 = h('input', { type: 'password', autocomplete: 'new-password', minlength: 8, maxlength: 128, 'data-recovery-pw1': '1' });
    const pw2 = h('input', { type: 'password', autocomplete: 'new-password', maxlength: 128, 'data-recovery-pw2': '1' });
    const apply = h('button', { class: 'btn', type: 'button', 'data-act': 'recovery-apply' }, 'Đặt mật khẩu mới');
    const resetBox = h('section', { hidden: true, 'data-recovery-reset': '1' },
      h('h3', {}, '4. Đặt mật khẩu quản trị mới'), field('Tài khoản quản trị', who), field('Mật khẩu mới (từ 8 ký tự)', pw1), field('Nhập lại mật khẩu mới', pw2), apply);
    const close = h('button', { class: 'btn ghost', type: 'button', 'data-act': 'recovery-close' }, 'Đóng');

    const ov = h('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'recovery-heading', 'data-recovery': '1' },
      h('div', { class: 'modal wide' },
        h('h2', { id: 'recovery-heading' }, 'Quên mật khẩu quản trị'),
        h('p', { class: 'muted' }, 'Cần HAK cấp phản hồi như khi kích hoạt. Giữ cửa sổ này mở trong lúc chờ HAK; đóng cửa sổ là mã yêu cầu mất hiệu lực. Tài khoản và dữ liệu giữ nguyên.'),
        h('section', {}, h('h3', {}, '1. Gửi mã yêu cầu này cho HAK'), request, copy),
        h('section', {}, h('h3', {}, '2. Dán mã trả lời HAKA4 do HAK gửi'), response, verify),
        h('section', {}, h('h3', {}, '3. Nạp file .haksetup do HAK gửi'), load),
        resetBox, status, h('div', { class: 'actions' }, close)));

    const finish = async () => { try { await api.cancel(); } catch { /* đã đóng */ } document.removeEventListener('keydown', onKey, true); ov.remove(); };
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); finish(); } }
    document.addEventListener('keydown', onKey, true);
    close.addEventListener('click', finish);
    const busy = async (btn, fn) => { btn.disabled = true; try { await fn(); } finally { if (btn.isConnected && !btn.dataset.keepDisabled) btn.disabled = false; } };

    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(request.value); say('Đã sao chép. Gửi mã yêu cầu cho người duyệt của HAK.', true); }
      catch { request.focus(); request.select(); say('Bộ nhớ tạm đang bận. Bấm Ctrl+C để sao chép mã.'); }
    });
    response.addEventListener('input', () => { verify.disabled = !response.value.trim(); load.disabled = true; });
    verify.addEventListener('click', () => busy(verify, async () => {
      load.disabled = true;
      const r = await api.verify(response.value);
      if (r.ok) { say('Mã hợp lệ. Bấm Nạp file HAK… và chọn file .haksetup HAK gửi.', true); load.disabled = false; load.focus(); } else say(r.error);
    }));
    load.addEventListener('click', () => busy(load, async () => {
      const r = await api.importFile();
      if (r.canceled) return;
      if (!r.ok) { say(r.error); return; }
      say('Giấy phép HAK hợp lệ. Đặt mật khẩu quản trị mới.', true);
      who.replaceChildren(...(r.admins || []).map((n) => h('option', { value: n }, n)));
      resetBox.hidden = false; load.dataset.keepDisabled = '1'; load.disabled = true; verify.disabled = true; response.readOnly = true;
      pw1.focus();
    }));
    apply.addEventListener('click', () => busy(apply, async () => {
      if (pw1.value.length < 8) { say('Mật khẩu phải từ 8 ký tự.'); pw1.focus(); return; }
      if (pw1.value !== pw2.value) { say('Hai mật khẩu phải giống nhau.'); pw2.focus(); return; }
      const r = await api.reset({ ten_dang_nhap: who.value, mat_khau: pw1.value, mat_khau_lai: pw2.value });
      if (!r.ok) { say(r.error); return; }
      pw1.value = pw2.value = '';
      document.removeEventListener('keydown', onKey, true); ov.remove();
      toast('Đã đặt lại mật khẩu quản trị. Đăng nhập bằng mật khẩu mới.');
      const loginName = document.querySelector('[data-login] input[name=ten]'); if (loginName) loginName.focus();
    }));

    document.body.append(ov);
    const r = await api.start();
    if (!r.ok) { say(r.error); response.disabled = true; return; }
    request.value = r.request; copy.disabled = false; response.focus();
  };
})();
