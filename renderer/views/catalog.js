'use strict';
/** Danh mục (config-driven CRUD) + Bảng giá + Giá dầu / kỳ điều chỉnh. */
(() => {
  const { h, fmt, api, call, table, tag } = App;
  let CFG = null;
  const cfg = async () => CFG || (CFG = await api('catalog.config'));

  /** Form sinh từ cấu hình. Trả {box, read()} */
  async function buildForm(c, values = {}) {
    const refs = {};
    for (const f of c.fields) if (f.ref) refs[f.key] = await api('catalog.options', { table: f.ref.table });
    const inputs = {}; const computed = {}; const all = {};
    let lastGroup = null;
    const box = h('div', { class: 'form-grid' }, c.fields.filter((f) => !f.readonly).flatMap((f) => {
      let inp;
      const val = values[f.key] ?? (values.id ? '' : f.default ?? '');
      if (f.type === 'select') {
        const opts = f.ref ? refs[f.key].map((o) => [o.id, o.label]) : f.options.map((o) => [o, (App.STATUS_TAG[o] || [0, o])[1]]);
        inp = h('select', { 'data-f': f.key }, h('option', { value: '' }, '—'), opts.map(([k, l]) => h('option', { value: k, selected: String(val) === String(k) }, l)));
      } else if (f.type === 'textarea') inp = h('textarea', { 'data-f': f.key }, val);
      else inp = h('input', { 'data-f': f.key, type: f.type === 'date' ? 'date' : 'text', value: val, inputmode: f.type === 'number' ? 'decimal' : null });
      if (f.computed) { inp.disabled = true; inp.value = values[f.key] !== undefined && values[f.key] !== null ? String(values[f.key]) : ''; }
      else inputs[f.key] = inp;
      computed[f.key] = f.computed ? inp : computed[f.key];
      all[f.key] = inp;
      const lbl = h('label', { class: 'field' + (f.type === 'textarea' ? ' full' : ''), }, f.label + (f.required ? ' *' : ''), inp, f.hint ? h('span', { class: 'hint' }, f.hint) : null);
      if (f.group && f.group !== lastGroup) { lastGroup = f.group; return [h('h4', { style: 'grid-column:1/-1;margin:10px 0 0;color:var(--green)' }, f.group), lbl]; }
      return [lbl];
    }));
    // Bảng giá: đơn giá áp dụng tự tính theo công thức Excel khi đổi thông số
    if (c.fields.some((f) => f.key === 'don_gia_ap_dung')) wirePriceCalc(all, computed);
    return { box, read: () => Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value])) };
  }

  /** Số nhập kiểu VN ("38,5", "19.250,5") hoặc kiểu JS ("38.563") — cùng quy tắc parseNumber của backend. */
  const parseNum = (v) => window.VnNumber.parseNumber(v);
  const CALC_KEYS = ['phuong_thuc', 'don_gia_goc', 'gia_dau_co_so', 'gia_dau_ap_dung', 'khoang_cach_km', 'dinh_muc_dau', 'khoi_luong_binh_quan'];
  function readNumber(input, { positive = false, required = false } = {}) {
    const raw = input.value;
    if (raw === '' && !required) return undefined;
    const n = parseNum(raw);
    if (raw !== '' && Number.isFinite(n) && (!positive || n > 0)) return n;
    const label = input.closest('label').firstChild.textContent;
    App.toast(`${label}: ${positive ? 'nhập số lớn hơn 0' : 'nhập số hợp lệ'}.`, true);
    input.focus();
    return null;
  }

  /** Gắn tính nhanh: đổi thông số → gọi price.calc → điền ô tự tính + thông báo thiếu thông số. */
  function wirePriceCalc(all, computed, out) {
    const msg = h('div', { class: 'muted', style: 'grid-column:1/-1' });
    let request = 0;
    const run = async () => {
      const current = ++request;
      const o = {};
      if (all.phuong_thuc) o.phuong_thuc = all.phuong_thuc.value;
      for (const k of CALC_KEYS.slice(1)) {
        if (all[k] && all[k].value !== '') { const n = parseNum(all[k].value); if (Number.isFinite(n)) o[k] = n; }
      }
      if (!o.don_gia_goc) { msg.textContent = ''; if (computed.don_gia_ap_dung) computed.don_gia_ap_dung.value = ''; if (computed.don_gia_dieu_chinh) computed.don_gia_dieu_chinh.value = ''; return; }
      const r = await api('price.calc', o);
      if (current !== request) return;
      if (r && r.ok) {
        if (computed.don_gia_ap_dung) computed.don_gia_ap_dung.value = String(r.gia);
        if (computed.don_gia_dieu_chinh) computed.don_gia_dieu_chinh.value = String(r.dieu_chinh);
        msg.textContent = r.breakdown ? `= ${fmt.money(r.breakdown.basePrice)} + ROUND(${r.breakdown.distanceKm} km × ${r.breakdown.fuelNormPer100km}/100 × (${fmt.money(r.breakdown.currentFuelPrice)} − ${fmt.money(r.breakdown.baseFuelPrice)}) ÷ ${r.breakdown.avgTonPerTrip} tấn, −2 chữ số) = ${fmt.money(r.gia)}` : 'Giá cố định: đơn giá áp dụng = đơn giá gốc';
      } else { msg.textContent = r ? r.message : ''; if (computed.don_gia_ap_dung) computed.don_gia_ap_dung.value = ''; }
    };
    for (const k of CALC_KEYS) if (all[k]) { all[k].addEventListener('input', run); all[k].addEventListener('change', run); }
    if (out) out.append(msg); else Object.values(all)[0].closest('.form-grid').append(msg);
    run();
  }

  async function editDialog(table_, row, { parentId = null, onDone, onDelete = null }) {
    if (!App.canWrite(table_)) { App.toast('Bạn không có quyền sửa dữ liệu này (chỉ xem)', true); return; }
    let c = (await cfg())[table_];
    const isPrice = table_ === 'bang_gia_van_chuyen';
    if (isPrice && !row) { App.toast('Bảng giá mới tạo ở "+ Phiên bản giá mới" (đóng giá cũ, mở giá mới đúng ngày hiệu lực)', true); return; }
    // Bảng giá: cửa sổ sửa chỉ còn ghi chú và trạng thái; mọi thông số giá đi qua "Phiên bản giá mới"
    if (isPrice) c = { ...c, fields: c.fields.filter((f) => ['ghi_chu', 'trang_thai'].includes(f.key)) };
    const form = await buildForm(c, row || {});
    if (isPrice) form.box.prepend(h('p', { class: 'muted', style: { gridColumn: '1/-1', margin: '0 0 6px' } }, `${row.ma_bang_gia}: chỉ sửa được ghi chú và trạng thái. Muốn đổi thông số giá, dùng "+ Phiên bản giá mới".`));
    App.modal({ title: `${row ? 'Sửa' : 'Thêm'} ${c.label.toLowerCase()}`, body: form.box,
      actions: [...(row && onDelete ? [{ label: 'Xóa', cls: 'danger', onClick: async () => { await onDelete(); } }] : []), { label: 'Hủy', primary: false }, { label: 'Lưu', onClick: async () => {
        const data = form.read();
        const r = row ? (isPrice ? await App.callConfirm('catalog.update', { table: table_, id: row.id, data }, 'Đã lưu', 'Đổi trạng thái bảng giá') : await call('catalog.update', { table: table_, id: row.id, data }, 'Đã lưu')) : await call('catalog.create', { table: table_, data, parentId }, 'Đã thêm');
        if (!r) return false; onDone && onDone();
      } }] });
  }

  /** Bảng tác động khi mở giá mới: tuyến, giá cũ → giá mới, đóng giá cũ đến ngày nào, mở từ ngày nào, số phiếu tính lại. */
  const impactTable = (items) => table({ columns: [
    { key: 'ma_tuyen', label: 'Tuyến', mono: true }, { key: 'gia_cu', label: 'Giá cũ', fmt: 'money' },
    { key: 'gia_moi', label: 'Giá mới', render: (i) => (i.skip ? h('span', { class: 'tag amber' }, i.skip) : h('b', {}, fmt.money(i.gia_moi))), num: true },
    { key: 'dong_gia_cu_den', label: 'Đóng giá cũ đến', fmt: 'date' }, { key: 'mo_gia_moi_tu', label: 'Mở giá mới từ', fmt: 'date' },
    { key: 'so_phieu_tinh_lai', label: 'Phiếu tính lại', fmt: 'int', num: true }], rows: items, wrapClass: 'tall' });

  async function columnsFor(table_) {
    const c = (await cfg())[table_]; const refs = {};
    for (const f of c.fields) if (f.ref) refs[f.key] = new Map((await api('catalog.options', { table: f.ref.table })).map((o) => [o.id, o.label]));
    return c.columns.map((k) => {
      const f = c.fields.find((x) => x.key === k);
      if (k === 'don_vi_hien_tai') return { key: k, label: (c.extraColumns || {})[k], render: (r) => (r.don_vi_hien_tai ? r.don_vi_hien_tai : h('span', { class: 'tag red' }, 'Chưa gán đơn vị')) };
      if (!f) return { key: k, label: (c.extraColumns || {})[k] || k, num: k === 'so_chuyen' || k === 'so_phieu' };
      if (f.ref) return { key: k, label: f.label, render: (r) => refs[k].get(r[k]) || (r[k] ? `#${r[k]}` : '') };
      if (f.tag) return { key: k, label: f.label, tag: true };
      if (f.money) return { key: k, label: f.label, fmt: 'money' };
      if (f.type === 'date') return { key: k, label: f.label, fmt: 'date' };
      return { key: k, label: f.label, mono: f.mono, num: f.type === 'number' };
    });
  }

  App.register('cat', {
    async render(v, { arg }) {
      const c = (await cfg())[arg];
      const body = h('div', {}); let search = '';
      const cols = await columnsFor(arg);
      const load = App.latestRender(body, async (body) => {
        const rows = await api('catalog.list', { table: arg, search });
        App.clear(body).append(h('div', { class: 'card' }, table({
          columns: [...cols, { key: '_a', label: '', render: (r) => h('span', { class: 'row gap-s' },
            h('button', { class: 'btn ghost sm', 'data-act': 'row-edit', hidden: !App.canWrite(arg), onclick: (e) => { e.stopPropagation(); editDialog(arg, r, { onDone: load }); } }, 'Sửa'),
            (c.children || []).length ? h('button', { class: 'btn ghost sm', onclick: (e) => { e.stopPropagation(); children(r); } }, 'Chi tiết') : null,
            h('button', { class: 'btn ghost sm danger-t', 'data-act': 'row-del', hidden: !App.canWrite(arg), onclick: async (e) => { e.stopPropagation(); if (await App.confirmBox('Xóa', `Xóa ${r[c.displayField]}?`, 'Xóa', 'danger')) { if (await call('catalog.remove', { table: arg, id: r.id }, 'Đã xóa')) load(); } } }, 'Xóa')) }],
          rows, wrapClass: 'tall', onRow: (r) => editDialog(arg, r, { onDone: load }) }), h('p', { class: 'muted' }, `${rows.length} bản ghi`)));
      });
      async function children(parent) {
        const kids = c.children; const cc = (await cfg());
        const holder = h('div', {}); let active = kids[0]; let dlg = null;
        // Tiêu đề dạng đường dẫn: "Xe 43H-010.21 › Lịch sử đơn vị"
        const crumb = (t) => `${c.label} ${parent[c.displayField]} › ${cc[t].label}`;
        // Sau khi thêm/sửa/xóa dòng con: làm mới bảng con VÀ bảng cha (cột tổng hợp như "Đơn vị hiện tại", "Số chuyến")
        const afterChange = () => { draw(); load(); };
        const draw = App.latestRender(holder, async (holder) => {
          const childTable = active;
          if (dlg) dlg.box.querySelector('h2').textContent = crumb(childTable);
          const kcols = await columnsFor(childTable);
          const rows = await api('catalog.list', { table: childTable, parentId: parent.id });
          App.clear(holder).append(h('div', { class: 'tabs' }, kids.map((t) => h('div', { class: 'tab' + (t === childTable ? ' active' : ''), onclick: () => { active = t; draw(); } }, cc[t].label))),
            h('div', { class: 'row end', style: { marginBottom: '8px' } }, h('button', { class: 'btn sm', 'data-act': 'child-add', hidden: !App.canWrite(childTable), onclick: () => editDialog(childTable, null, { parentId: parent.id, onDone: afterChange }) }, '+ Thêm')),
            table({ columns: [...kcols, { key: '_a', label: '', render: (r) => h('span', { class: 'row gap-s' }, h('button', { class: 'btn ghost sm', 'data-act': 'child-edit', hidden: !App.canWrite(childTable), onclick: () => editDialog(childTable, r, { onDone: afterChange }) }, 'Sửa'),
              h('button', { class: 'btn ghost sm danger-t', 'data-act': 'child-del', hidden: !App.canWrite(childTable), onclick: async () => { if (!(await App.confirmBox('Xóa', `Xóa dòng ${cc[childTable].label.toLowerCase()} này của ${parent[c.displayField]}?`, 'Xóa', 'danger'))) return; if (await call('catalog.remove', { table: childTable, id: r.id }, 'Đã xóa')) afterChange(); } }, 'Xóa')) }], rows }));
        });
        dlg = App.modal({ title: crumb(active), wide: true, body: holder, actions: [{ label: 'Đóng', primary: false }], onClose: load });   // đóng bằng nút hoặc click nền đều làm mới bảng cha
        draw();
      }
      v.append(App.pageHead(c.label, null,
        arg === 'xe' && App.navAllowed('import') ? h('button', { class: 'btn ghost', onclick: () => App.go('import') }, 'Import danh mục xe') : null,
        h('input', { placeholder: 'Tìm…', onchange: (e) => { search = e.target.value.trim(); load(); } }), h('button', { class: 'btn', 'data-act': 'add', hidden: !App.canWrite(arg), onclick: () => editDialog(arg, null, { onDone: load }) }, '+ Thêm')), body);
      await load();
    },
  });

  // ------------------------------------------------------------ Bảng giá
  App.register('prices', {
    async render(v) {
      const body = h('div', {});
      const cols = await columnsFor('bang_gia_van_chuyen');
      let load;
      const delRule = async (r) => {
        const msg = r.so_phieu ? `Bảng giá ${r.ma_bang_gia} đang có ${r.so_phieu} phiếu sử dụng. Xóa sẽ gỡ giá khỏi các phiếu đó rồi tính lại ngay (về bảng giá cũ nếu có, không thì phiếu thành "chưa có giá" để bạn nhập giá đúng). Phiếu đã chốt kỳ không bị đổi.` : `Xóa bảng giá ${r.ma_bang_gia}?`;
        if (!(await App.confirmBox('Xóa bảng giá', msg, r.so_phieu ? 'Xóa và tính lại' : 'Xóa', 'danger'))) return;
        const x = await call('price.remove', { id: r.id, recalc: true }, 'Đã xóa bảng giá'); if (x) load();
      };
      load = App.latestRender(body, async (body) => {
        const rows = await api('catalog.list', { table: 'bang_gia_van_chuyen' });
        App.clear(body).append(h('div', { class: 'card' }, table({ columns: [{ key: '_a', label: 'Xóa', render: (r) => h('button', { class: 'btn ghost sm danger-t', 'data-act': 'delprice', title: 'Xóa bảng giá', onclick: (e) => { e.stopPropagation(); delRule(r); } }, 'Xóa') }, ...cols], rows, wrapClass: 'tall', onRow: (r) => editDialog('bang_gia_van_chuyen', r, { onDone: load, onDelete: () => delRule(r) }),
          rowClass: (r) => (r.trang_thai === 'ACTIVE' && !r.den_ngay ? '' : 'dup') }),
        h('p', { class: 'muted' }, 'Giá cũ không bị sửa: dùng "Phiên bản giá mới" để đóng giá cũ (đến ngày X−1) và mở giá mới từ ngày X. Sau khi đổi, các phiếu bị ảnh hưởng được tính lại.')));
      });
      const newVersion = async () => {
        const tuyen = await api('catalog.options', { table: 'tuyen_van_chuyen' }); const dv = await api('catalog.options', { table: 'don_vi_van_chuyen' });
        const rules = await api('catalog.list', { table: 'bang_gia_van_chuyen' });
        const f = {}; const mk = (k, label, el, hint) => { f[k] = el; return h('label', { class: 'field' }, label, el, hint ? h('span', { class: 'hint' }, hint) : null); };
        const inp = (extra) => h('input', { inputmode: 'decimal', ...(extra || {}) });
        const body = h('div', { class: 'form-grid' },
          mk('tuyen_id', 'Tuyến *', h('select', {}, tuyen.map((t) => h('option', { value: t.id }, t.label)))),
          mk('don_vi_van_chuyen_id', 'Đơn vị (trống = mọi đơn vị)', h('select', {}, h('option', { value: '' }, '—'), dv.map((t) => h('option', { value: t.id }, t.label)))),
          mk('tu_ngay', 'Áp dụng từ ngày *', h('input', { type: 'date' })),
          mk('phuong_thuc', 'Phương thức', h('select', {}, h('option', { value: 'CO_DINH' }, 'Giá cố định'), h('option', { value: 'DIEU_CHINH_DAU' }, 'Điều chỉnh theo giá dầu'))),
          mk('don_gia_goc', 'Đơn giá gốc (đ/tấn) *', inp()), mk('vat_percent', 'VAT (%)', inp()),
          mk('gia_dau_co_so', 'Giá dầu cơ sở (đ/lít)', inp()), mk('gia_dau_ap_dung', 'Giá dầu áp dụng (đ/lít)', inp()),
          mk('khoang_cach_km', 'Khoảng cách (km, khứ hồi)', inp()), mk('dinh_muc_dau', 'Định mức dầu (L/100km)', inp()),
          mk('khoi_luong_binh_quan', 'KL bình quân (tấn/chuyến)', inp()),
          mk('don_gia_ap_dung', 'Đơn giá áp dụng (tự tính)', inp({ disabled: true })),
          mk('ghi_chu', 'Ghi chú', h('input', {})));
        const priceFields = [...CALC_KEYS, 'vat_percent'];
        const defaults = {};
        const prefill = (reset) => {
          const route = Number(f.tuyen_id.value);
          const carrier = Number(f.don_vi_van_chuyen_id.value) || null;
          const date = f.tu_ngay.value;
          const current = date ? rules.filter((r) => r.tuyen_id === route && (r.don_vi_van_chuyen_id || null) === carrier
            && !r.loai_hang && r.trang_thai === 'ACTIVE' && r.tu_ngay <= date && (!r.den_ngay || r.den_ngay >= date))
            .sort((a, b) => b.tu_ngay.localeCompare(a.tu_ngay))[0] : undefined;
          for (const key of priceFields) {
            if (!reset && f[key].value !== defaults[key]) continue;
            f[key].value = String(current?.[key] ?? (key === 'phuong_thuc' ? 'CO_DINH' : ''));
            defaults[key] = f[key].value;
          }
          f.don_gia_goc.dispatchEvent(new Event('input'));
          return current;
        };
        f.tuyen_id.addEventListener('change', () => prefill(true));
        f.don_vi_van_chuyen_id.addEventListener('change', () => prefill(true));
        f.tu_ngay.addEventListener('change', () => prefill(false));
        wirePriceCalc(f, { don_gia_ap_dung: f.don_gia_ap_dung }, body);
        prefill(true);
        App.modal({ title: 'Phiên bản giá mới (chỉ nhập thông số — đơn giá tự tính)', body, wide: true,
        actions: [{ label: 'Hủy', primary: false }, { label: 'Tạo', onClick: async () => {
          const base = prefill(false);
          if (!f.tu_ngay.value || !f.don_gia_goc.value) { App.toast('Cần ngày áp dụng và đơn giá gốc', true); return false; }
          const o = { tuyen_id: Number(f.tuyen_id.value), don_vi_van_chuyen_id: f.don_vi_van_chuyen_id.value ? Number(f.don_vi_van_chuyen_id.value) : null, tu_ngay: f.tu_ngay.value, ghi_chu: f.ghi_chu.value || undefined };
          o.phuong_thuc = f.phuong_thuc.value;
          for (const k of [...CALC_KEYS.slice(1), 'vat_percent']) {
            const value = readNumber(f[k], { positive: k === 'don_gia_goc' });
            if (value === null) return false;
            if (value !== undefined) o[k] = value;
          }
          if ((o.vat_percent === undefined && !base) || o.vat_percent < 0 || o.vat_percent > 100) {
            App.toast(o.vat_percent === undefined ? 'Cần nhập VAT cho bảng giá đầu tiên.' : 'VAT phải trong khoảng 0–100%.', true);
            f.vat_percent.focus();
            return false;
          }
          const r = await call('price.createVersion', o, 'Đã tạo bảng giá mới (đơn giá tự tính) và tính lại phiếu');
          if (!r) return false; load();
        } }] });
      };
      v.append(App.pageHead('Bảng giá', 'Theo tuyến + thời gian hiệu lực; giá riêng đơn vị ưu tiên hơn giá chung', h('button', { class: 'btn', 'data-act': 'newversion', onclick: newVersion }, '+ Phiên bản giá mới')), body);
      await load();
    },
  });

  // ------------------------------------------------------------ Giá dầu
  // ------------------------------------------------------------ Bảng tính đơn giá (như sheet "Giá dầu + Giá VC")
  App.register('pricecalc', {
    async render(v) {
      const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; // ngày theo giờ máy, không phải UTC
      const f = {}; const mk = (k, label, el, hint) => { f[k] = el; return h('label', { class: 'field' }, label, el, hint ? h('span', { class: 'hint' }, hint) : null); };
      const out = h('div', {});
      const params = () => {
        const gia_dau = readNumber(f.gia_dau, { positive: true });
        if (gia_dau === null) return null;
        return { tu_ngay: f.tu_ngay.value || undefined, den_ngay: f.den_ngay.value || undefined, don_vi_id: f.don_vi.value || undefined, ngay: f.ngay.value || today, gia_dau,
          dau_tu: gia_dau === undefined ? f.dau_tu.value || undefined : undefined,
          dau_den: gia_dau === undefined ? f.dau_den.value || undefined : undefined };
      };
      const withParams = (action) => () => {
        const args = params();
        if (args) return action(args);
      };
      const n0 = (x) => (x === undefined || x === null ? '' : fmt.money(x)); const n2 = (x) => (x === undefined || x === null ? '' : fmt.money2(x));
      const cols = [
        { key: 'ma_tuyen', label: 'Tuyến', mono: true }, { key: 'noi_xuat', label: 'Nơi xuất' }, { key: 'noi_den', label: 'Nơi đến' },
        { key: 'phuong_thuc', label: 'Phương thức', render: (r) => (r.thieu ? h('span', { class: 'muted' }, r.thieu) : r.phuong_thuc === 'DIEU_CHINH_DAU' ? 'Theo dầu' : 'Cố định') },
        { key: 'don_gia_goc', label: 'I.1 Giá cơ sở', render: (r) => n0(r.don_gia_goc), num: true },
        { key: 'gia_dau_co_so', label: 'I.2 Dầu cơ sở', render: (r) => n0(r.gia_dau_co_so), num: true },
        { key: 'km', label: 'I.3 Km', render: (r) => (r.km ?? ''), num: true },
        { key: 'tan_bq', label: 'I.4 Tấn BQ', render: (r) => (r.tan_bq ?? ''), num: true },
        { key: 'lit_chuyen', label: 'I.5 Lít/chuyến', render: (r) => n2(r.lit_chuyen), num: true },
        { key: 'gia_dau_ap_dung', label: 'I.6 Dầu áp dụng', render: (r) => n2(r.gia_dau_ap_dung), num: true },
        { key: 'chenh_dau', label: 'I.7 Chênh dầu', render: (r) => n2(r.chenh_dau), num: true },
        { key: 'cp_chenh_chuyen', label: 'II.1 CP chênh/chuyến', render: (r) => n0(r.cp_chenh_chuyen), num: true },
        { key: 'dc_tan', label: 'II.2 Điều chỉnh/tấn', render: (r) => n0(r.dc_tan), num: true },
        { key: 'dieu_chinh', label: 'II.3 Làm tròn', render: (r) => n0(r.dieu_chinh), num: true },
        { key: 'gia_moi', label: 'III.1 ĐƠN GIÁ', render: (r) => h('b', {}, n0(r.gia_moi)), num: true },
        { key: 'gia_hien_hanh', label: 'Giá hiện hành', render: (r) => n0(r.gia_hien_hanh), num: true },
        { key: 'chenh', label: 'Chênh', render: (r) => (r.gia_moi === undefined ? '' : n0(r.gia_moi - r.gia_hien_hanh)), num: true },
      ];
      const calc = async () => {
        const args = params(); if (!args) return;
        const r = await call('price.sheet', args); if (!r) return;
        App.clear(out).append(h('div', { class: 'card' },
          h('p', { class: 'muted' }, r.gia_dau_ap_dung !== null ? `Giá dầu áp dụng: ${fmt.money2(r.gia_dau_ap_dung)} đ/lít${r.so_ngay_gia ? ` (bình quân ${r.so_ngay_gia} ngày)` : ' (giả định)'}` : 'Đang dùng giá dầu áp dụng lưu trong từng bảng giá.'),
          table({ columns: cols, rows: r.rows, wrapClass: 'tall' }),
          h('p', { class: 'muted' }, 'Công thức: Đơn giá = I.1 + ROUND( ROUND( I.5 × (I.6 − I.2) ÷ I.4 , 0), −2 ), với I.5 = Km × Định mức ÷ 100. Thông số do bạn nhập ở "Bảng giá"; ở đây chỉ tính và xem trước.')));
      };
      const apply = async () => {
        const gd = readNumber(f.gia_dau, { positive: true, required: true });
        if (gd === null) return;
        App.modal({ title: 'Áp dụng thành bảng giá mới', body: h('div', {}, h('p', {}, 'Tạo phiên bản bảng giá mới cho các bảng giá điều chỉnh theo dầu (giá chung và giá riêng theo đơn vị vận chuyển/loại hàng), hiệu lực từ ngày: '), mk('ap', '', h('input', { type: 'date', value: f.ngay.value || today }))),
          actions: [{ label: 'Hủy', primary: false }, { label: 'Áp dụng', onClick: async () => {
            // Bước xem trước bắt buộc: tuyến nào đóng giá cũ ngày nào, mở giá mới bao nhiêu, bao nhiêu phiếu được tính lại
            const pv = await call('price.previewApply', { ngay_ap_dung: f.ap.value, gia_dau: gd }); if (!pv) return false;
            const okItems = pv.items.filter((i) => !i.skip);
            if (!okItems.length) { App.toast('Không có tuyến nào áp dụng được', true); return false; }
            const tong = okItems.reduce((s, i) => s + i.so_phieu_tinh_lai, 0);
            App.modal({ title: `Xem trước: mở giá mới từ ${fmt.date(pv.ngay_ap_dung)}`, wide: true,
              body: h('div', {}, impactTable(pv.items), h('p', { class: 'muted' }, `${okItems.length} bảng giá sẽ có phiên bản mới (gồm giá riêng theo đơn vị vận chuyển/loại hàng, ghi trong [ ]); ${fmt.int(tong)} phiếu chưa chốt sẽ chuyển sang giá mới.`)),
              actions: [{ label: 'Quay lại', primary: false }, { label: `Xác nhận tạo ${okItems.length} bảng giá`, onClick: async () => {
                const r = await call('price.applySheet', { ngay_ap_dung: f.ap.value, gia_dau: gd }, 'Đã tạo bảng giá mới và tính lại phiếu'); if (!r) return false; App.toast(`Đã tạo ${r.created} bảng giá${r.skipped && r.skipped.length ? `, bỏ qua ${r.skipped.length} bảng giá (xem lý do ở bước xem trước)` : ''}`); calc();
              } }] });
            return false;
          } }] });
      };
      v.append(App.pageHead('Bảng tính đơn giá', 'Tính đơn giá vận chuyển theo công thức Excel từ thông số bảng giá; đổi giá dầu để xem trước',
        h('span', { class: 'row gap-s' },
          h('button', { class: 'btn ghost', onclick: withParams((args) => App.printPreview('priceSheet', args)) }, 'Xem trước bản in'),
          h('button', { class: 'btn ghost', 'data-act': 'xlsx', title: 'Bản Excel để in và ký', onclick: withParams((args) => App.exportXlsx('export.priceSheet', args)) }, 'Xuất Excel'), h('button', { class: 'btn ghost', 'data-act': 'pdf', onclick: withParams((args) => App.exportXlsx('export.priceSheetPdf', args)) }, 'Xuất PDF'), h('button', { class: 'btn', 'data-act': 'apply', onclick: apply }, 'Áp dụng thành bảng giá mới'))),
      h('div', { class: 'card' }, h('div', { class: 'form-grid' },
        mk('ngay', 'Tính theo bảng giá hiệu lực ngày', h('input', { type: 'date', value: today })),
        mk('gia_dau', 'Giá dầu áp dụng (đ/lít)', h('input', { inputmode: 'decimal' }), 'Bỏ trống = dùng bình quân khoảng ngày bên dưới / giá lưu sẵn'),
        mk('don_vi', 'Bên B ký (tùy chọn)', h('select', {}, h('option', { value: '' }, '— Để trống —'), ((await api('catalog.options', { table: 'don_vi_van_chuyen' })) || []).map((o) => h('option', { value: o.id }, o.label))), 'Hiện thông tin Bên B trên bản in'),
        mk('tu_ngay', 'Kèm giá trị cước phiếu cân từ ngày (tùy chọn)', h('input', { type: 'date' })), mk('den_ngay', '… đến ngày', h('input', { type: 'date' })),
        mk('dau_tu', 'Hoặc bình quân giá dầu từ ngày', h('input', { type: 'date' })), mk('dau_den', '… đến ngày', h('input', { type: 'date' })),
        h('div', { class: 'field' }, h('button', { class: 'btn', 'data-act': 'calc', onclick: calc }, 'Tính'))), ), out);
      await calc();
    },
  });

  App.register('fuel', {
    async render(v) {
      const body = h('div', {});
      const pcols = await columnsFor('gia_dau');
      const load = App.latestRender(body, async (body) => {
        const [prices, periods] = await Promise.all([api('catalog.list', { table: 'gia_dau' }), api('price.fuelPeriods')]);
        App.clear(body).append(
          h('div', { class: 'card' }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, 'Kỳ điều chỉnh giá theo dầu'), h('button', { class: 'btn', 'data-act': 'newperiod', onclick: newPeriod }, '+ Kỳ điều chỉnh mới')),
            table({ columns: [{ key: 'ma_ky', label: 'Mã kỳ', mono: true }, { key: 'tu_ngay_tham_chieu', label: 'Tham chiếu từ', fmt: 'date' }, { key: 'den_ngay_tham_chieu', label: 'đến', fmt: 'date' }, { key: 'gia_dau_binh_quan', label: 'Giá dầu BQ', fmt: 'money2' },
              { key: 'ngay_ap_dung', label: 'Áp dụng từ', fmt: 'date' }, { key: 'trang_thai', label: 'Trạng thái', tag: true }, { key: '_a', label: '', render: (k) => h('span', { class: 'row gap-s' }, h('button', { class: 'btn ghost sm', onclick: () => preview(k) }, k.trang_thai === 'NHAP' ? 'Xem trước & duyệt' : 'Xem'), h('button', { class: 'btn ghost sm danger-t', 'data-act': 'delperiod', title: 'Xóa kỳ', onclick: async () => { if (await App.confirmBox('Xóa kỳ điều chỉnh', k.trang_thai === 'NHAP' ? `Xóa kỳ ${k.ma_ky}?` : `Xóa kỳ ${k.ma_ky}? Các bảng giá do kỳ này sinh ra sẽ được gỡ và bảng giá cũ mở lại. Phiếu đang dùng các bảng giá đó (chưa chốt kỳ) sẽ được tính lại giá.`, 'Xóa và tính lại', 'danger')) { if (await call('price.removeFuelPeriod', { id: k.id, recalc: true }, 'Đã xóa kỳ')) load(); } } }, 'Xóa')) }], rows: periods, empty: 'Chưa có kỳ điều chỉnh' })),
          h('div', { class: 'card' }, h('div', { class: 'row' }, h('h3', { class: 'grow' }, 'Giá dầu theo ngày'), h('span', { class: 'row gap-s' }, h('button', { class: 'btn ghost', 'data-act': 'importfuel', onclick: importFuel }, 'Import từ file…'), h('button', { class: 'btn ghost', 'data-act': 'addfuel', 'data-table': 'gia_dau', onclick: () => editDialog('gia_dau', null, { onDone: load }) }, '+ Thêm giá'))),
            table({ columns: [{ key: '_a', label: 'Xóa', render: (r) => h('button', { class: 'btn ghost sm danger-t', 'data-act': 'delfuel', 'data-table': 'gia_dau', title: 'Xóa giá dầu ghi nhầm', onclick: async (e) => { e.stopPropagation(); if (await App.confirmBox('Xóa giá dầu', `Xóa giá dầu ngày ${r.ngay}?`, 'Xóa', 'danger')) { if (await call('catalog.remove', { table: 'gia_dau', id: r.id }, 'Đã xóa')) load(); } } }, 'Xóa') }, ...pcols], rows: prices, onRow: (r) => editDialog('gia_dau', r, { onDone: load, onDelete: async () => { if (await App.confirmBox('Xóa giá dầu', `Xóa giá dầu ngày ${r.ngay}?`, 'Xóa', 'danger')) { if (await call('catalog.remove', { table: 'gia_dau', id: r.id }, 'Đã xóa')) load(); } } }), wrapClass: 'tall' })));
      });
      async function importFuel() {
        const f = await App.pickFile(); if (!f) return;
        const r = await call('fuel.importPreview', f); if (!r) return;
        const lbl = { NEW: 'Mới', SAME: 'Không đổi', CHANGED: 'Khác giá đã có', INVALID: 'Dòng lỗi', DUP_IN_FILE: 'Trùng trong file' };
        const cb = h('input', { type: 'checkbox' });
        App.modal({ title: `Import giá dầu — sheet "${r.sheet}"`, wide: true,
          body: h('div', {}, h('p', {}, Object.entries(r.counts).map(([k, n]) => `${lbl[k] || k}: ${n}`).join(' · ')),
            r.counts.CHANGED ? h('label', { class: 'row gap-s' }, cb, 'Ghi đè các ngày đã có nhưng khác giá') : null,
            table({ columns: [{ key: 'source_row', label: 'Dòng', num: true }, { key: 'ngay', label: 'Ngày', fmt: 'date' }, { key: 'loai_dau', label: 'Loại dầu' }, { key: 'gia', label: 'Giá', fmt: 'money2' }, { key: 'gia_cu', label: 'Giá đang có', fmt: 'money2' }, { key: 'status', label: 'Kết quả', render: (x) => lbl[x.status] || x.status }], rows: r.rows, wrapClass: 'tall' })),
          actions: [{ label: 'Hủy', primary: false }, { label: 'Ghi giá dầu', onClick: async () => { const x = await call('fuel.importCommit', { token: r.token, overwrite: cb.checked }, 'Đã import giá dầu'); if (!x) return false; App.toast(`Thêm ${x.created}, ghi đè ${x.updated}, bỏ qua ${x.skipped}`); load(); } }] });
      }
      async function preview(k) {
        const p = await call('price.previewFuel', { id: k.id }); if (!p) return;
        App.modal({ title: `Xem trước kỳ ${k.ma_ky} — giá dầu BQ ${fmt.money2(p.gia_dau_binh_quan ?? p.ky.gia_dau_binh_quan)} (${p.so_ngay_gia} ngày)`, wide: true,
          body: h('div', {}, p.canh_bao ? h('p', { class: 'tag amber', 'data-act': 'fuelchanged' }, k.trang_thai === 'NHAP' ? `${p.canh_bao} Kỳ này không duyệt được: xóa kỳ nháp và tạo lại.` : p.canh_bao) : null, table({ columns: [{ key: 'ma_tuyen', label: 'Tuyến', mono: true }, { key: 'gia_cu', label: 'Giá cũ', fmt: 'money' }, { key: 'gia_moi', label: 'Giá mới', fmt: 'money' },
            { key: 'dong_gia_cu_den', label: 'Đóng giá cũ đến', fmt: 'date' }, { key: 'mo_gia_moi_tu', label: 'Mở giá mới từ', fmt: 'date' }, { key: 'so_phieu_tinh_lai', label: 'Phiếu tính lại', fmt: 'int', num: true },
            { key: 'b', label: 'Chi tiết tính', render: (i) => (i.skip ? h('span', { class: 'tag amber' }, i.skip) : h('span', { class: 'mono' }, `${i.breakdown.distanceKm}km × ${i.breakdown.fuelNormPer100km}L/100km = ${fmt.money2(i.breakdown.fuelLitPerTrip)}L · chênh dầu ${fmt.money2(i.breakdown.fuelDiff)} → điều chỉnh ${fmt.money(i.breakdown.adjustmentFinal)}`)) }], rows: p.items })),
          actions: [{ label: 'Đóng', primary: false }, ...(k.trang_thai === 'NHAP' && !p.gia_dau_doi ? [{ label: 'Duyệt & tạo bảng giá mới', onClick: async () => { const n = p.items.filter((i) => !i.skip); const t = n.reduce((s, i) => s + (i.so_phieu_tinh_lai || 0), 0); if (!(await App.confirmBox('Duyệt kỳ giá dầu', `Tạo ${n.length} bảng giá mới từ ${fmt.date(p.ky.ngay_ap_dung)}, đóng giá cũ đến ngày liền trước và tính lại ${fmt.int(t)} phiếu chưa chốt. Tiếp tục?`, 'Duyệt & tạo'))) return false; const r = await call('price.approveFuel', { id: k.id }, 'Đã duyệt, bảng giá mới đã tạo và tính lại'); if (!r) return false; load(); } }] : [])] });
      }
      async function newPeriod() {
        const f = {}; const mk = (k, l, el) => { f[k] = el; return h('label', { class: 'field' }, l, el); };
        App.modal({ title: 'Kỳ điều chỉnh giá dầu mới', body: h('div', { class: 'form-grid' }, mk('ma_ky', 'Mã kỳ *', h('input', {})), mk('loai_dau', 'Loại dầu *', h('input', { value: 'DO 0,05S-II' })),
          mk('tu', 'Tham chiếu từ ngày *', h('input', { type: 'date' })), mk('den', 'Đến ngày *', h('input', { type: 'date' })), mk('ap', 'Áp dụng từ ngày *', h('input', { type: 'date' })), mk('cv', 'Số công văn', h('input', {}))),
        actions: [{ label: 'Hủy', primary: false }, { label: 'Tạo', onClick: async () => {
          const r = await call('price.createFuelPeriod', { ma_ky: f.ma_ky.value, loai_dau: f.loai_dau.value, tu_ngay_tham_chieu: f.tu.value, den_ngay_tham_chieu: f.den.value, ngay_ap_dung: f.ap.value, so_cong_van: f.cv.value || null }, 'Đã tạo kỳ (nháp)');
          if (!r) return false; load();
        } }] });
      }
      v.append(App.pageHead('Giá dầu & điều chỉnh giá', 'Bình quân giá dầu kỳ tham chiếu → xem trước → duyệt → sinh bảng giá mới'), body);
      await load();
    },
  });
})();
