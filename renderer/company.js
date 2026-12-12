'use strict';
// Màn chọn công ty (lúc mở app) và màn "Tạo dữ liệu mới" (khi giấy phép khác công ty của dữ liệu / Cài mới). Hai chế độ, một cửa sổ.
(async () => {
  const api = window.companyApi;
  const root = document.getElementById('root');
  const info = await api.info();
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) { if (k === 'class') n.className = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (v !== null && v !== undefined && v !== false) n.setAttribute(k, v === true ? '' : v); }
    for (const c of kids.flat()) n.append(c instanceof Node ? c : document.createTextNode(String(c)));
    return n;
  };
  const status = el('p', { id: 'status', role: 'status', class: 'status' });
  const btn = (text, onclick, cls = 'btn', extra = {}) => el('button', { type: 'button', class: cls, onclick, ...extra }, text);
  const licenseText = (l) => (l.ok ? `Giấy phép còn ${l.daysLeft} ngày` : (l.reason || 'Giấy phép không dùng được'));

  if (info.mode === 'auth') {
    const user = el('input', { autocomplete: 'username', maxlength: 32, required: true });
    const password = el('input', { type: 'password', autocomplete: 'current-password', maxlength: 128, required: true });
    const form = el('form', { onsubmit: async e => {
      e.preventDefault();
      const response = await api.submit({ user: user.value, password: password.value });
      password.value = '';
      if (!response.ok) status.textContent = response.error;
    } }, el('label', {}, 'Tên đăng nhập quản trị', user), el('label', {}, 'Mật khẩu', password),
      el('div', { class: 'foot' }, btn('Hủy', () => api.cancel(), 'btn ghost'), el('button', { class: 'btn', type: 'submit' }, 'Xác thực')));
    root.append(el('h1', {}, 'Xác thực quản trị công ty'), el('p', {}, info.company.ten + ' · MST ' + info.company.mst), form, status);
    user.focus();
  } else if (info.mode === 'pick') {
    document.title = 'VC Cost — Chọn công ty';
    let chosen = (info.items.find((i) => i.active && i.license.ok && i.dirExists) || info.items.find((i) => i.last && i.license.ok && i.dirExists) || info.items.find((i) => i.license.ok && i.dirExists) || {}).key || null;
    const submitAction = async (it, action) => {
      const args = { [action]: it.key };
      if (it.accountMode === 'account') {
        const name = el('input', { autocomplete: 'username', maxlength: 32, required: true });
        const secret = el('input', { type: 'password', autocomplete: 'current-password', maxlength: 128, required: true });
        const prompt = el('dialog', { 'aria-label': 'Xác thực quản trị công ty' },
          el('form', { method: 'dialog' }, el('h2', {}, it.ten || it.mst), el('label', {}, 'Tên đăng nhập', name),
            el('label', {}, 'Mật khẩu', secret), el('div', { class: 'foot' },
              el('button', { class: 'btn ghost', value: 'cancel', formnovalidate: true }, 'Hủy'),
              el('button', { class: 'btn', value: 'verify' }, 'Xác thực'))));
        root.append(prompt);
        const verified = await new Promise(resolve => {
          prompt.addEventListener('close', () => resolve(prompt.returnValue === 'verify'), { once: true });
          prompt.showModal(); name.focus();
        });
        if (verified) { args.user = name.value; args.password = secret.value; }
        secret.value = '';
        prompt.remove();
        if (!verified) return;
      }
      const result = await api.submit(args);
      if (!result.ok) status.textContent = result.error;
    };
    const removeBtn = (it) => {
      const b = btn('Xóa khỏi danh sách', async () => {
        if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Bấm lại để xác nhận (không xóa dữ liệu)'; setTimeout(() => { delete b.dataset.sure; b.textContent = 'Xóa khỏi danh sách'; }, 5000); return; }
        await submitAction(it, 'remove');
      }, 'btn ghost danger-t', { 'data-remove': it.key, 'aria-label': 'Xóa ' + (it.ten || it.mst) + ' khỏi danh sách' });
      return b;
    };
    const list = el('ul', { class: 'co-list', role: 'radiogroup', 'aria-label': 'Công ty' });
    const open = btn('Mở dữ liệu công ty này', async () => {
      open.disabled = true;
      const r = await api.submit({ key: chosen });
      if (!r.ok) { status.textContent = r.error; open.disabled = false; } else status.textContent = 'Đang mở…';
    }, 'btn', { id: 'open' });
    for (const it of info.items) {
      const usable = it.license.ok && it.dirExists;
      const radio = el('input', { type: 'radio', name: 'company', value: it.key, checked: it.key === chosen, onchange: () => { chosen = it.key; open.disabled = !usable; status.textContent = ''; } });
      list.append(el('li', { class: 'co-item' + (usable ? '' : ' off') },
        el('label', {}, radio, el('span', {},
          el('div', { class: 'co-name' }, it.ten || it.mst, it.active ? ' (đang dùng giấy phép này)' : ''),
          el('div', { class: 'co-meta' }, 'MST ' + it.mst),
          el('div', { class: it.license.ok ? 'co-meta' : 'co-warn' }, licenseText(it.license) + (it.dirExists ? '' : ' — không tìm thấy thư mục dữ liệu (ổ đĩa/USB chưa cắm?)')))),
        el('div', { class: 'co-actions' },
          btn('Cấp lại giấy phép…', () => submitAction(it, 'renew'), it.license.ok ? 'btn ghost' : 'btn', { 'data-renew': it.key, 'aria-label': 'Cấp lại giấy phép cho ' + (it.ten || it.mst) }),
          it.active ? null : removeBtn(it))));
    }
    open.disabled = !chosen;
    root.append(el('h1', {}, 'Chọn công ty'), el('p', { class: 'muted' }, 'Chọn công ty muốn mở. Mỗi công ty có dữ liệu và giấy phép HAK riêng.'),
      list, status,
      el('div', { class: 'foot' },
        btn('Thêm công ty / cấp lại giấy phép…', () => api.submit({ add: true }), 'btn ghost', { id: 'add' }),
        btn('Thoát', () => api.cancel(), 'btn ghost', { id: 'quit' }), open));
    (list.querySelector('input:checked') || list.querySelector('input'))?.focus();
  } else {
    const c = info.company;
    document.title = 'Tạo dữ liệu mới — ' + c.ten;
    let dir = info.suggested || '';
    const dirInput = el('input', { id: 'dir', type: 'text', value: dir, spellcheck: 'false', 'aria-describedby': 'status', 'aria-label': 'Thư mục lưu dữ liệu' });
    const confirmBox = el('input', { type: 'checkbox', id: 'confirm', onchange: () => { status.textContent = ''; } });
    const create = btn('Tạo dữ liệu mới', async () => {
      if (!confirmBox.checked) { status.textContent = 'Hãy tích xác nhận đúng công ty trước khi tạo dữ liệu mới.'; confirmBox.focus(); return; }
      create.disabled = true;
      const r = await api.submit({ dir: dirInput.value, confirmed: true });
      if (!r.ok) { status.textContent = r.error; create.disabled = false; } else { status.classList.add('ok'); status.textContent = 'Đã tạo. Đang mở…'; }
    }, 'btn', { id: 'create' });
    const check = async () => { status.classList.remove('ok'); const v = await api.validate(dirInput.value); status.textContent = v.ok ? '' : v.error; create.disabled = !v.ok; return v.ok; };
    dirInput.addEventListener('input', () => { create.disabled = !dirInput.value.trim(); status.textContent = ''; });
    dirInput.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !create.disabled) create.click(); });
    const dl = (k, v) => [el('dt', {}, k), el('dd', {}, v || '—')];
    root.append(
      el('h1', {}, info.reason === 'new' ? 'Cài mới — tạo dữ liệu cho công ty' : 'Tạo dữ liệu mới cho công ty trong giấy phép'),
      info.reason === 'mismatch' ? el('div', { class: 'co-note', id: 'mismatch' }, info.message || 'Giấy phép thuộc công ty khác với dữ liệu đang có.',
        el('div', {}, 'Dữ liệu cũ KHÔNG bị xóa hay sửa: nó vẫn thuộc công ty cũ và chọn lại được khi mở app.')) : '',
      el('p', { class: 'muted' }, 'Dữ liệu mới sẽ gắn với đúng công ty trong giấy phép bên dưới (thông tin này do HAK cấp, không sửa tại app).'),
      el('dl', { class: 'co-box' }, dl('Công ty', c.ten), dl('Mã số thuế', c.mst), dl('Địa chỉ', c.dia_chi), dl('Điện thoại', c.dien_thoai)),
      el('label', { for: 'dir' }, 'Thư mục lưu dữ liệu của công ty này'),
      el('div', { class: 'dir-row' }, dirInput, btn('Chọn thư mục…', async () => { const p = await api.pickFolder(dirInput.value); if (p) { dirInput.value = p; await check(); create.focus(); } }, 'btn ghost', { id: 'pick' })),
      el('p', { class: 'muted' }, 'Chọn thư mục trống hoặc thư mục mới (cơ sở dữ liệu, sao lưu, tệp nhập/xuất nằm trong đó). Không dùng thư mục dữ liệu của công ty khác.'),
      el('label', { class: 'co-confirm', for: 'confirm' }, confirmBox, ` Tôi xác nhận đây đúng là công ty “${c.ten}” (MST ${c.mst}) và muốn tạo dữ liệu mới cho công ty này.`),
      status,
      el('div', { class: 'foot' }, btn('Hủy', () => api.cancel(), 'btn ghost', { id: 'cancel' }), create));
    dirInput.focus();
  }
})();
