'use strict';
const { DEFAULT_FUEL_TYPE } = require('../utils/fuelType');
/**
 * Bảng giá & kỳ điều chỉnh giá dầu.
 * - Không sửa bảng giá cũ: tạo phiên bản mới từ ngày X, đóng bảng cũ = X − 1 (BR-PRICE-06).
 * - Kỳ điều chỉnh dầu: bình quân giá dầu trong kỳ tham chiếu → xem trước → duyệt → sinh bảng giá mới cho mọi tuyến
 *   có phương thức DIEU_CHINH_DAU (BR-FUEL-*). Lưu breakdown từng bước vào `cong_thuc`.
 */
const { computeFuelAdjustment, derivePrice } = require('./FuelAdjustmentService');
const { toDb, fromDb } = require('../utils/dbMoney');
const { ValidationError } = require('./CatalogService');

const { dayBefore } = require('../utils/datetime');
const { parseNumber } = require('../utils/vnNumber');

class PriceService {
  constructor(db, audit, cost) { this.db = db; this.audit = audit; this.cost = cost; }

  _rule(r) {
    if (!r) return r;
    for (const k of ['don_gia_goc', 'don_gia_dieu_chinh', 'don_gia_ap_dung', 'gia_dau_co_so', 'gia_dau_ap_dung']) r[k] = fromDb(r[k]);
    r.cong_thuc = r.cong_thuc ? JSON.parse(r.cong_thuc) : null;
    return r;
  }

  /** Bảng giá đang hiệu lực của tuyến tại ngày (giá chung, mọi loại hàng). */
  activeRule(tuyenId, date, carrierId = null) {
    return this._rule(this.db.get(`SELECT * FROM bang_gia_van_chuyen WHERE tuyen_id=? AND trang_thai='ACTIVE'
      AND ${carrierId ? 'don_vi_van_chuyen_id = ?' : 'don_vi_van_chuyen_id IS NULL'} AND loai_hang IS NULL
      AND tu_ngay <= ? AND (den_ngay IS NULL OR den_ngay >= ?) ORDER BY tu_ngay DESC LIMIT 1`,
    carrierId ? [tuyenId, carrierId, date, date] : [tuyenId, date, date]));
  }

  /**
   * Tác động của việc mở các bảng giá mới từ `ngay` — mỗi kế hoạch {item, base}: item có tuyen_id/gia_moi/skip, base là bảng giá gốc (chung hoặc riêng
   * đơn vị/loại hàng). Ghi vào item: giá cũ đóng đến ngày nào, giá mới mở từ ngày nào, bao nhiêu phiếu CHƯA CHỐT sẽ dùng bảng giá mới, bao nhiêu phiếu
   * ĐÃ CHỐT đang dùng giá cũ từ ngày đó (sẽ chặn). Số phiếu tính lại được mô phỏng cùng lúc mọi bảng giá mới của đợt bằng đúng logic tra giá:
   * phiếu HHH dùng bảng giá riêng HHH chỉ được tính vào bảng giá đó, phiếu từ phiên bản giá kế tiếp trở đi không được tính.
   */
  _impactAll(ngay, plans) {
    const sameKey = (r, k) => r.tuyen_id === k.tuyen_id && (r.don_vi_van_chuyen_id ?? null) === k.don_vi_van_chuyen_id && (r.loai_hang ?? null) === k.loai_hang;
    const live = plans.filter((pl) => !pl.item.skip);
    const tmpId = new Map(live.map((pl, i) => [pl, `moi-${i}`]));
    const used = this.cost && live.length ? this.cost.simulateRules((rules) => {
      const added = [];
      for (const pl of live) {
        const k = { tuyen_id: pl.item.tuyen_id, don_vi_van_chuyen_id: pl.base?.don_vi_van_chuyen_id ?? null, loai_hang: pl.base?.loai_hang ?? null };
        const b = pl.base && rules.find((r) => r.id === pl.base.id);
        if (b && (b.den_ngay === null || b.den_ngay >= ngay)) b.den_ngay = dayBefore(ngay);
        // như _insertVersion: bảng giá mới dừng ngay trước phiên bản kế tiếp cùng tuyến/đơn vị/loại hàng
        const next = rules.filter((r) => sameKey(r, k) && r.tu_ngay > ngay).sort((x, y) => x.tu_ngay.localeCompare(y.tu_ngay))[0];
        added.push({ ...k, id: tmpId.get(pl), trang_thai: 'ACTIVE', tu_ngay: ngay, den_ngay: next ? dayBefore(next.tu_ngay) : null,
          don_gia_ap_dung: pl.item.gia_moi, don_vi_tinh: pl.base?.don_vi_tinh ?? 'DONG_TAN', vat_percent: pl.base?.vat_percent ?? null });
      }
      return rules.concat(added);
    }, { fromDate: ngay }) : null;
    for (const pl of plans) {
      const { item, base } = pl;
      let tinhLai = 0;
      if (!item.skip && used) tinhLai = used.get(tmpId.get(pl)) || 0;
      else if (!item.skip) {   // không có CostService: đếm thô theo tuyến/đơn vị/loại hàng
        const w = ['tuyen_id = ?', "trang_thai = 'ACTIVE'", 'ngay_can >= ?', 'chot_ky_id IS NULL']; const p = [item.tuyen_id, ngay];
        if (base?.don_vi_van_chuyen_id) { w.push('don_vi_van_chuyen_id = ?'); p.push(base.don_vi_van_chuyen_id); }
        if (base?.loai_hang) { w.push('loai_hang = ?'); p.push(base.loai_hang); }
        tinhLai = this.db.get(`SELECT COUNT(*) n FROM phieu_can WHERE ${w.join(' AND ')}`, p).n;
      }
      Object.assign(item, {
        dong_gia_cu_den: base && !item.skip ? dayBefore(ngay) : null, ma_gia_cu: base ? base.ma_bang_gia : null, mo_gia_moi_tu: item.skip ? null : ngay,
        so_phieu_tinh_lai: tinhLai,
        // cùng điều kiện chặn của _insertVersion: phiếu đã chốt đang dùng giá cũ từ ngày áp dụng
        so_phieu_da_chot: base && !item.skip ? this.db.get('SELECT COUNT(*) n FROM phieu_can WHERE bang_gia_id=? AND chot_ky_id IS NOT NULL AND ngay_can >= ?', [base.id, ngay]).n : 0,
      });
    }
    return plans.map((pl) => pl.item);
  }

  /** Lý do bỏ qua khi đã có bảng giá ACTIVE cùng tuyến/đơn vị/loại hàng với `base` (mặc định: giá chung) bắt đầu đúng ngày áp dụng — mở thêm sẽ trùng ngày; không có thì undefined. */
  _sameDaySkip(tuyenId, ngay, base = null) {
    const r = this.db.get(`SELECT ma_bang_gia FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND tuyen_id=? AND IFNULL(don_vi_van_chuyen_id,0)=IFNULL(?,0)
      AND IFNULL(loai_hang,'')=IFNULL(?,'') AND tu_ngay=? LIMIT 1`, [tuyenId, base?.don_vi_van_chuyen_id ?? null, base?.loai_hang ?? null, ngay]);
    return r ? `Đã có bảng giá ${r.ma_bang_gia} bắt đầu đúng ngày áp dụng ${ngay}` : undefined;
  }

  /** Bảng giá riêng (gắn đơn vị VC và/hoặc loại hàng) ACTIVE của tuyến hiệu lực tại ngày. */
  _specificRules(tuyenId, date) {
    return this.db.all(`SELECT * FROM bang_gia_van_chuyen WHERE tuyen_id=? AND trang_thai='ACTIVE'
      AND (don_vi_van_chuyen_id IS NOT NULL OR loai_hang IS NOT NULL) AND tu_ngay <= ? AND (den_ngay IS NULL OR den_ngay >= ?) ORDER BY id`, [tuyenId, date, date]).map((x) => this._rule(x));
  }

  /** Nhãn tuyến cho bảng giá riêng: "DH-TIENSA [HHH/DAM_KEO]". */
  _ruleLabel(maTuyen, base) {
    if (!base || !(base.don_vi_van_chuyen_id || base.loai_hang)) return maTuyen;
    const dv = base.don_vi_van_chuyen_id ? this.db.get('SELECT ma FROM don_vi_van_chuyen WHERE id=?', [base.don_vi_van_chuyen_id])?.ma : '';
    return `${maTuyen} [${[dv, base.loai_hang].filter(Boolean).join('/')}]`;
  }

  /**
   * Kế hoạch "Áp dụng bảng tính đơn giá": mọi bảng giá điều chỉnh theo dầu hiệu lực ngay trước ngày áp dụng — giá chung của tuyến
   * VÀ giá riêng theo đơn vị VC / loại hàng (PriceResolver ưu tiên giá riêng, bỏ sót thì phiếu HHH giữ giá cũ) — kèm giá mới hoặc lý do bỏ qua.
   */
  _sheetPlan({ ngay_ap_dung, gia_dau }, { impact = true } = {}) {
    if (!ngay_ap_dung || !(Number(gia_dau) > 0)) throw new ValidationError('Cần ngày áp dụng và giá dầu áp dụng');
    const baseDate = dayBefore(ngay_ap_dung);
    const sh = this.priceSheet({ ngay: baseDate, gia_dau });
    const plans = [];
    for (const r of sh.rows) {
      if (r.phuong_thuc === 'DIEU_CHINH_DAU') {
        const skip = r.thieu ? 'Thiếu thông số để tính giá' : this._sameDaySkip(r.tuyen_id, ngay_ap_dung);
        plans.push({ base: this.activeRule(r.tuyen_id, baseDate), thieu: !!r.thieu,
          item: { tuyen_id: r.tuyen_id, ma_tuyen: r.ma_tuyen, gia_cu: r.gia_hien_hanh, gia_moi: r.thieu ? null : r.gia_moi, skip } });
      }
      const km = this.db.get('SELECT khoang_cach_km FROM tuyen_van_chuyen WHERE id=?', [r.tuyen_id])?.khoang_cach_km;
      for (const base of this._specificRules(r.tuyen_id, baseDate).filter((b) => b.phuong_thuc === 'DIEU_CHINH_DAU')) {
        let d = null, thieu = null;
        try {
          d = derivePrice({ phuong_thuc: 'DIEU_CHINH_DAU', don_gia_goc: base.don_gia_goc, gia_dau_co_so: base.gia_dau_co_so, gia_dau_ap_dung: Number(gia_dau),
            khoang_cach_km: base.khoang_cach_km ?? km, dinh_muc_dau: base.dinh_muc_dau, khoi_luong_binh_quan: base.khoi_luong_binh_quan,
            rounding: base.quy_tac_lam_tron_json ? JSON.parse(base.quy_tac_lam_tron_json) : undefined });
        } catch (e) { thieu = e.message; }
        plans.push({ base, thieu: !!thieu, derived: d,
          item: { tuyen_id: r.tuyen_id, ma_tuyen: this._ruleLabel(r.ma_tuyen, base), ma_tuyen_goc: r.ma_tuyen, base_rule_id: base.id, base_ma: base.ma_bang_gia,
            don_vi_van_chuyen_id: base.don_vi_van_chuyen_id ?? null, loai_hang: base.loai_hang ?? null,
            gia_cu: base.don_gia_ap_dung, gia_moi: d ? d.appliedPrice : null, skip: thieu || this._sameDaySkip(r.tuyen_id, ngay_ap_dung, base) } });
      }
    }
    if (impact) this._impactAll(ngay_ap_dung, plans);
    return { baseDate, plans };
  }

  /** Xem trước "Áp dụng bảng tính đơn giá": từng bảng giá điều chỉnh theo dầu (chung và riêng đơn vị/loại hàng) → giá cũ/mới + tác động. KHÔNG ghi dữ liệu. */
  previewApplySheet({ ngay_ap_dung, gia_dau }) {
    const { plans } = this._sheetPlan({ ngay_ap_dung, gia_dau });
    return { ngay_ap_dung, gia_dau: Number(gia_dau), items: plans.map((pl) => pl.item) };
  }

  /** Thông số phiên bản giá: đơn giá gốc > 0; khoảng cách km, định mức dầu không âm (như đường danh mục chặn đơn giá ≤ 0). */
  _assertVersionParams({ don_gia_goc, khoang_cach_km, dinh_muc_dau }) {
    const num = (v) => (v === undefined || v === null || v === '' ? null : Number(v));
    const goc = num(don_gia_goc);
    if (goc !== null && !(goc > 0)) throw new ValidationError('Đơn giá gốc phải > 0');
    for (const [v, label] of [[khoang_cach_km, 'Khoảng cách (km)'], [dinh_muc_dau, 'Định mức dầu']]) {
      const n = num(v);
      if (n !== null && !(n >= 0)) throw new ValidationError(`${label} không được âm`);
    }
  }

  /** Đóng bảng giá cũ (nếu mở/chồng) rồi tạo bảng giá mới. Dùng trong transaction của caller. */
  _insertVersion(base, newRule) {
    // Mọi đường tạo giá (phiên bản mới, bảng tính, kỳ giá dầu) đều qua đây: không để bảng giá ACTIVE có đơn giá ≤ 0 (phiếu ra 0 đ hoặc âm mà vẫn OK).
    this._assertVersionParams({ don_gia_goc: newRule.don_gia_goc, khoang_cach_km: newRule.khoang_cach_km, dinh_muc_dau: newRule.dinh_muc_dau });
    if (!(Number(newRule.don_gia_ap_dung) > 0)) throw new ValidationError(`Đơn giá áp dụng của bảng giá ${newRule.ma_bang_gia} phải > 0 (tính ra ${fromDb(newRule.don_gia_ap_dung)} đ)`);
    // Chỉ mở lại giá cũ khi xóa phiên bản đã thực sự rút ngắn hiệu lực của nó.
    newRule.bang_gia_goc_id = null;
    if (base && (base.den_ngay === null || base.den_ngay >= newRule.tu_ngay)) {
      if (base.tu_ngay >= newRule.tu_ngay) throw new ValidationError(`Bảng giá mới phải bắt đầu sau ${base.tu_ngay} (bảng ${base.ma_bang_gia})`);
      const locked = this.db.get(`SELECT COUNT(*) n FROM phieu_can WHERE bang_gia_id=? AND chot_ky_id IS NOT NULL AND ngay_can >= ?`, [base.id, newRule.tu_ngay]).n;
      if (locked) throw new ValidationError(`${locked} phiếu đã chốt đang dùng giá ${base.ma_bang_gia} sau ngày ${newRule.tu_ngay} — mở khóa kỳ trước`);
      this.db.run('UPDATE bang_gia_van_chuyen SET den_ngay = ? WHERE id = ?', [dayBefore(newRule.tu_ngay), base.id]);
      this.audit.log('CLOSE_PRICE', 'bang_gia_van_chuyen', base.id, { den_ngay: base.den_ngay }, { den_ngay: dayBefore(newRule.tu_ngay) });
      newRule.bang_gia_goc_id = base.id;
    }
    // Bảng giá mới không được chồng lên bảng giá bắt đầu sau nó (cùng tuyến/đơn vị/loại hàng): chặn den_ngay ở ngày liền trước.
    const next = this.db.get(`SELECT * FROM bang_gia_van_chuyen WHERE tuyen_id=? AND trang_thai='ACTIVE' AND IFNULL(don_vi_van_chuyen_id,0)=IFNULL(?,0)
      AND IFNULL(loai_hang,'')=IFNULL(?,'') AND tu_ngay > ? ORDER BY tu_ngay LIMIT 1`, [newRule.tuyen_id, newRule.don_vi_van_chuyen_id ?? null, newRule.loai_hang ?? null, newRule.tu_ngay]);
    if (next && (newRule.den_ngay === null || newRule.den_ngay === undefined || newRule.den_ngay >= next.tu_ngay)) newRule.den_ngay = dayBefore(next.tu_ngay);
    // Sau khi đã đóng bảng cũ và chặn trước bảng sau, mọi bảng giá ACTIVE cùng tuyến/đơn vị/loại hàng còn trùng hiệu lực
    // (thường là bảng bắt đầu ĐÚNG ngày áp dụng) sẽ làm mọi phiếu từ ngày đó thành MULTIPLE_PRICE → chặn, không lặng lẽ tạo chồng.
    const clash = this._clashingRule(newRule);
    if (clash) throw new ValidationError(`Đã có bảng giá ${clash.ma_bang_gia} hiệu lực từ ${clash.tu_ngay}${clash.den_ngay ? ` đến ${clash.den_ngay}` : ''} trùng với bảng giá mới từ ${newRule.tu_ngay}. Xóa bảng giá đó hoặc chọn ngày áp dụng khác.`);
    const cols = Object.keys(newRule);
    const id = this.db.run(`INSERT INTO bang_gia_van_chuyen(${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`, cols.map((k) => newRule[k])).id;
    this.audit.log('CREATE_PRICE', 'bang_gia_van_chuyen', id, null, newRule);
    return id;
  }

  /** Bảng giá ACTIVE cùng tuyến/đơn vị/loại hàng có hiệu lực chồng lên [tu_ngay, den_ngay] của bảng giá sắp tạo (null = không có). */
  _clashingRule(rule, excludeId = null) {
    return this.db.get(`SELECT id, ma_bang_gia, tu_ngay, den_ngay FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND tuyen_id=?
      AND IFNULL(don_vi_van_chuyen_id,0)=IFNULL(?,0) AND IFNULL(loai_hang,'')=IFNULL(?,'') AND id<>IFNULL(?,0)
      AND tu_ngay <= ? AND IFNULL(den_ngay,'9999-12-31') >= ? ORDER BY tu_ngay LIMIT 1`,
    [rule.tuyen_id, rule.don_vi_van_chuyen_id ?? null, rule.loai_hang ?? null, excludeId, rule.den_ngay || '9999-12-31', rule.tu_ngay]) || null;
  }

  /** Tạo phiên bản giá cố định mới cho 1 tuyến từ ngày X. */
  /**
   * Tạo phiên bản bảng giá mới từ ngày X. Chỉ nhập THÔNG SỐ; đơn giá áp dụng tự tính (derivePrice).
   * Thông số bỏ trống thì kế thừa từ bảng giá hiện hành (vd đổi km → giá mới tự tính lại).
   * `don_gia` (cũ) = đơn giá gốc.
   */
  createVersion({ tuyen_id, tu_ngay, don_gia, don_gia_goc, vat_percent, don_vi_tinh, ma_bang_gia, ghi_chu, don_vi_van_chuyen_id = null,
    phuong_thuc, gia_dau_co_so, gia_dau_ap_dung, khoang_cach_km, dinh_muc_dau, khoi_luong_binh_quan }, { skipRecalc = false, baseDate = tu_ngay } = {}) {
    return this.db.tx(() => {
      const base = this.activeRule(tuyen_id, baseDate, don_vi_van_chuyen_id) || null;
      const tuyen = this.db.get('SELECT ma_tuyen, khoang_cach_km FROM tuyen_van_chuyen WHERE id=?', [tuyen_id]);
      const pick = (v, d) => (v === undefined || v === null || v === '' ? d : v);
      const vat = pick(vat_percent, base?.vat_percent);
      if (vat == null) throw new ValidationError('Cần nhập VAT cho bảng giá đầu tiên.');
      const vatRate = parseNumber(vat);
      if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) throw new ValidationError('VAT phải trong khoảng 0–100%.');
      const p = {
        phuong_thuc: pick(phuong_thuc, base ? base.phuong_thuc : 'CO_DINH'),
        don_gia_goc: pick(pick(don_gia_goc, don_gia), base ? base.don_gia_goc : null),
        gia_dau_co_so: pick(gia_dau_co_so, base ? base.gia_dau_co_so : null),
        gia_dau_ap_dung: pick(gia_dau_ap_dung, base ? base.gia_dau_ap_dung : null),
        khoang_cach_km: pick(khoang_cach_km, base?.khoang_cach_km ?? tuyen.khoang_cach_km),
        dinh_muc_dau: pick(dinh_muc_dau, base?.dinh_muc_dau ?? null),
        khoi_luong_binh_quan: pick(khoi_luong_binh_quan, base?.khoi_luong_binh_quan ?? null),
      };
      this._assertVersionParams(p);
      let r;
      try { r = derivePrice({ ...p, rounding: base?.quy_tac_lam_tron_json ? JSON.parse(base.quy_tac_lam_tron_json) : undefined }); }
      catch (e) { throw new ValidationError(e.message); }
      const exists = (code) => this.db.get('SELECT id FROM bang_gia_van_chuyen WHERE ma_bang_gia=?', [code]);
      const prefix = ma_bang_gia || `${tuyen.ma_tuyen}-${tu_ngay}`;
      let code = prefix;
      if (ma_bang_gia && exists(code)) throw new ValidationError(`Mã bảng giá “${code}” đã tồn tại`);
      for (let suffix = 2; !ma_bang_gia && exists(code); suffix++) code = `${prefix}-${suffix}`;
      const id = this._insertVersion(base, {
        ma_bang_gia: code, tuyen_id, don_vi_van_chuyen_id, tu_ngay, den_ngay: null,
        phuong_thuc: p.phuong_thuc, don_gia_goc: toDb(p.don_gia_goc), don_gia_dieu_chinh: toDb(r.adjustment), don_gia_ap_dung: toDb(r.appliedPrice),
        don_vi_tinh: don_vi_tinh || base?.don_vi_tinh || 'DONG_TAN', vat_percent: vatRate,
        gia_dau_co_so: p.gia_dau_co_so === null ? null : toDb(p.gia_dau_co_so), gia_dau_ap_dung: p.gia_dau_ap_dung === null ? null : toDb(p.gia_dau_ap_dung),
        dinh_muc_dau: p.dinh_muc_dau, khoi_luong_binh_quan: p.khoi_luong_binh_quan, khoang_cach_km: p.khoang_cach_km,
        quy_tac_lam_tron_json: base?.quy_tac_lam_tron_json ?? null, cong_thuc: r.breakdown ? JSON.stringify(r.breakdown) : null,
        ghi_chu: ghi_chu ?? null, trang_thai: 'ACTIVE',
      });
      if (this.cost && !skipRecalc) { this.cost.recalc({ tuyenId: tuyen_id }); this.cost.recalc({ unresolved: true }); }
      return id;
    });
  }

  /**
   * BẢNG TÍNH ĐƠN GIÁ VẬN CHUYỂN (như sheet "Giá dầu + Giá VC"): từng tuyến, từng bước I.1…III.1.
   * @param {{ngay:string, gia_dau?:number, dau_tu?:string, dau_den?:string, loai_dau?:string}} o
   *   gia_dau: giá dầu áp dụng giả định; hoặc dau_tu/dau_den: lấy bình quân bảng giá dầu; bỏ trống = giá dầu áp dụng đang lưu ở bảng giá.
   */
  priceSheet({ ngay, gia_dau = null, dau_tu = null, dau_den = null, loai_dau = DEFAULT_FUEL_TYPE } = {}) {
    if (!ngay) throw new ValidationError('Cần ngày hiệu lực');
    let dauSo = null, soNgay = null;
    if (gia_dau !== null && gia_dau !== undefined && gia_dau !== '') dauSo = Number(gia_dau);
    else if (dau_tu && dau_den) {
      const ps = this.db.all('SELECT gia FROM gia_dau WHERE loai_dau=? AND ngay BETWEEN ? AND ? ORDER BY ngay', [loai_dau, dau_tu, dau_den]).map((x) => fromDb(x.gia));
      if (!ps.length) throw new ValidationError('Không có giá dầu trong khoảng ngày đã chọn');
      dauSo = ps.reduce((a, b) => a + b, 0) / ps.length; soNgay = ps.length;
    }
    const routes = this.db.all(`SELECT t.*, dx.ten noi_xuat, dd.ten noi_den FROM tuyen_van_chuyen t JOIN dia_diem dx ON dx.id=t.noi_xuat_id JOIN dia_diem dd ON dd.id=t.noi_den_id WHERE t.trang_thai='ACTIVE' ORDER BY t.ma_tuyen`);
    const rows = [];
    for (const t of routes) {
      const r = this.activeRule(t.id, ngay);
      if (!r) { rows.push({ tuyen_id: t.id, ma_tuyen: t.ma_tuyen, noi_xuat: t.noi_xuat, noi_den: t.noi_den, thieu: 'Chưa có bảng giá hiệu lực' }); continue; }
      const row = { tuyen_id: t.id, ma_tuyen: t.ma_tuyen, noi_xuat: t.noi_xuat, noi_den: t.noi_den, bang_gia: r.ma_bang_gia, phuong_thuc: r.phuong_thuc, vat_percent: r.vat_percent, don_vi_tinh: r.don_vi_tinh,
        don_gia_goc: r.don_gia_goc, gia_hien_hanh: r.don_gia_ap_dung, km: r.khoang_cach_km };
      if (r.phuong_thuc !== 'DIEU_CHINH_DAU') { Object.assign(row, { gia_moi: r.don_gia_goc, dieu_chinh: 0 }); rows.push(row); continue; }
      try {
        const b = computeFuelAdjustment({ basePrice: r.don_gia_goc, baseFuelPrice: r.gia_dau_co_so, currentFuelPrice: dauSo ?? r.gia_dau_ap_dung,
          distanceKm: r.khoang_cach_km ?? t.khoang_cach_km, fuelNormPer100km: r.dinh_muc_dau, avgTonPerTrip: r.khoi_luong_binh_quan,
          rounding: r.quy_tac_lam_tron_json ? JSON.parse(r.quy_tac_lam_tron_json) : undefined });
        Object.assign(row, { gia_dau_co_so: b.baseFuelPrice, gia_dau_ap_dung: b.currentFuelPrice, dinh_muc: b.fuelNormPer100km, tan_bq: b.avgTonPerTrip, km: b.distanceKm,
          lit_chuyen: b.fuelLitPerTrip, chenh_dau: b.fuelDiff, cp_chenh_chuyen: b.costDiffPerTrip, dc_tan_raw: b.adjustmentPerTonRaw, dc_tan: b.adjustmentPerTon, dieu_chinh: b.adjustmentFinal, gia_moi: b.appliedPrice });
      } catch (e) { row.thieu = e.message; }
      rows.push(row);
    }
    return { ngay, gia_dau_ap_dung: dauSo, so_ngay_gia: soNgay, rows };
  }

  /**
   * Áp dụng bảng tính thành phiên bản bảng giá mới từ ngày X cho mọi bảng giá điều chỉnh theo dầu: giá chung của tuyến và giá riêng
   * theo đơn vị VC / loại hàng (cùng kế hoạch với previewApplySheet).
   */
  applySheet({ ngay_ap_dung, gia_dau }) {
    return this.db.tx(() => {
      const { baseDate, plans } = this._sheetPlan({ ngay_ap_dung, gia_dau }, { impact: false });
      const candidates = plans.filter((pl) => !pl.thieu);
      if (!candidates.length) throw new ValidationError('Không có tuyến nào điều chỉnh theo dầu để áp dụng');
      // Bảng giá đã có phiên bản bắt đầu đúng ngày áp dụng: bỏ qua (như duyệt kỳ giá dầu) thay vì để cả đợt hỏng vì trùng ngày
      const skipped = plans.filter((pl) => pl.item.skip).map(({ item }) => ({ tuyen_id: item.tuyen_id, ma_tuyen: item.ma_tuyen, skip: item.skip }));
      const todo = candidates.filter((pl) => !pl.item.skip);
      if (!todo.length) throw new ValidationError(`Tất cả ${candidates.length} bảng giá điều chỉnh theo dầu đã có bảng giá bắt đầu đúng ngày ${ngay_ap_dung} — không có gì để áp dụng`);
      const ids = todo.map((pl) => (pl.base && (pl.base.don_vi_van_chuyen_id || pl.base.loai_hang)
        ? this._insertSpecificVersion(pl, ngay_ap_dung, Number(gia_dau))
        : this.createVersion({ tuyen_id: pl.item.tuyen_id, tu_ngay: ngay_ap_dung, gia_dau_ap_dung: Number(gia_dau), ghi_chu: 'Từ bảng tính đơn giá' }, { skipRecalc: true, baseDate })));
      this.cost?.recalc({ all: true });
      return { created: ids.length, skipped };
    });
  }

  /** Phiên bản mới cho bảng giá riêng (đơn vị VC / loại hàng) từ bảng tính: giữ nguyên thông số của bảng gốc, chỉ đổi giá dầu áp dụng. */
  _insertSpecificVersion({ base, item, derived }, ngay, giaDau) {
    const prefix = `${item.ma_tuyen_goc}-${base.id}-${ngay}`;
    let code = prefix;
    for (let suffix = 2; this.db.get('SELECT id FROM bang_gia_van_chuyen WHERE ma_bang_gia=?', [code]); suffix++) code = `${prefix}-${suffix}`;
    return this._insertVersion(base, {
      ma_bang_gia: code, tuyen_id: item.tuyen_id, don_vi_van_chuyen_id: base.don_vi_van_chuyen_id ?? null, loai_hang: base.loai_hang ?? null,
      tu_ngay: ngay, den_ngay: null, phuong_thuc: 'DIEU_CHINH_DAU',
      don_gia_goc: toDb(base.don_gia_goc), don_gia_dieu_chinh: toDb(derived.adjustment), don_gia_ap_dung: toDb(derived.appliedPrice),
      don_vi_tinh: base.don_vi_tinh, vat_percent: base.vat_percent, gia_dau_co_so: toDb(base.gia_dau_co_so), gia_dau_ap_dung: toDb(giaDau),
      dinh_muc_dau: base.dinh_muc_dau, khoi_luong_binh_quan: base.khoi_luong_binh_quan, khoang_cach_km: derived.breakdown.distanceKm,
      quy_tac_lam_tron_json: base.quy_tac_lam_tron_json ?? null, cong_thuc: JSON.stringify(derived.breakdown),
      ghi_chu: 'Từ bảng tính đơn giá', trang_thai: 'ACTIVE',
    });
  }

  /**
   * XÓA bảng giá (chỉ khi KHÔNG có phiếu nào dùng). Bảng giá đã có phiếu dùng thì KHÔNG xóa được:
   * hãy tạo phiên bản giá mới từ ngày áp dụng (bảng cũ tự đóng). Nếu bảng này đã đóng bảng liền trước thì mở lại bảng trước.
   */
  removeRule(id, { recalc = false } = {}) {
    return this.db.tx(() => {
      const r = this.db.get('SELECT * FROM bang_gia_van_chuyen WHERE id=?', [id]);
      if (!r) throw new ValidationError('Không tìm thấy bảng giá');
      const used = this.db.get('SELECT COUNT(*) n FROM phieu_can WHERE bang_gia_id=?', [id]).n;
      let freed = [];
      if (used) {
        const locked = this.db.get('SELECT COUNT(*) n FROM phieu_can WHERE bang_gia_id=? AND chot_ky_id IS NOT NULL', [id]).n;
        if (locked) throw new ValidationError(`Không xóa được bảng giá ${r.ma_bang_gia}: ${locked} phiếu đã chốt kỳ đang dùng. Hãy mở lại kỳ đã chốt hoặc tạo bảng giá mới từ ngày áp dụng.`);
        if (!recalc) throw new ValidationError(`Không xóa được bảng giá ${r.ma_bang_gia}: đang có ${used} phiếu sử dụng. Chọn "xóa và tính lại" để gỡ giá khỏi các phiếu rồi tính lại.`);
        freed = this.db.all('SELECT id FROM phieu_can WHERE bang_gia_id=?', [id]).map((x) => x.id);
        this.db.run('UPDATE phieu_can SET bang_gia_id=NULL WHERE bang_gia_id=?', [id]);
      }
      let reopened = null;
      const prev = this.db.get(`SELECT * FROM bang_gia_van_chuyen WHERE tuyen_id=? AND IFNULL(don_vi_van_chuyen_id,0)=IFNULL(?,0) AND IFNULL(loai_hang,'')=IFNULL(?,'')
        AND id=? AND den_ngay = ?`, [r.tuyen_id, r.don_vi_van_chuyen_id, r.loai_hang, r.bang_gia_goc_id, dayBefore(r.tu_ngay)]);
      if (prev) { this.db.run('UPDATE bang_gia_van_chuyen SET den_ngay=? WHERE id=?', [r.den_ngay, prev.id]); reopened = prev.ma_bang_gia; }
      this.db.run('UPDATE bang_gia_van_chuyen SET bang_gia_goc_id=? WHERE bang_gia_goc_id=?', [prev ? prev.id : null, id]);
      this.db.run('DELETE FROM bang_gia_van_chuyen WHERE id=?', [id]);
      this.audit.log('DELETE_PRICE', 'bang_gia_van_chuyen', id, r, null, `Xóa bảng giá ${r.ma_bang_gia}${reopened ? `; mở lại ${reopened}` : ''}`);
      if (freed.length && this.cost) this.cost.recalc({ ids: freed });
      return { ok: true, mo_lai: reopened, tinh_lai: freed.length };
    });
  }

  // ------------------------------------------------------------- KỲ ĐIỀU CHỈNH GIÁ DẦU
  createFuelPeriod({ ma_ky, loai_dau = DEFAULT_FUEL_TYPE, tu_ngay_tham_chieu, den_ngay_tham_chieu, ngay_ap_dung, so_cong_van, ghi_chu }) {
    const prices = this.db.all('SELECT gia FROM gia_dau WHERE loai_dau=? AND ngay BETWEEN ? AND ? ORDER BY ngay', [loai_dau, tu_ngay_tham_chieu, den_ngay_tham_chieu]);
    if (!prices.length) throw new ValidationError('Không có giá dầu nào trong kỳ tham chiếu');
    const avg = Math.round(prices.reduce((a, p) => a + p.gia, 0) / prices.length); // ×1000 → làm tròn 1/1000 đồng
    const id = this.db.run(`INSERT INTO ky_dieu_chinh_gia_dau(ma_ky, loai_dau, tu_ngay_tham_chieu, den_ngay_tham_chieu, gia_dau_binh_quan, ngay_ap_dung, so_cong_van, ghi_chu)
                            VALUES (?,?,?,?,?,?,?,?)`, [ma_ky, loai_dau, tu_ngay_tham_chieu, den_ngay_tham_chieu, avg, ngay_ap_dung, so_cong_van ?? null, ghi_chu ?? null]).id;
    this.audit.log('CREATE', 'ky_dieu_chinh_gia_dau', id, null, { ma_ky, avg: fromDb(avg), so_ngay: prices.length });
    return id;
  }

  /** Xem trước: mọi tuyến có bảng giá DIEU_CHINH_DAU hiệu lực ngay trước ngày áp dụng. */
  previewFuelPeriod(kyId, { seedTransitionRoutes = new Set() } = {}) {
    const ky = this.db.get('SELECT * FROM ky_dieu_chinh_gia_dau WHERE id=?', [kyId]);
    if (!ky) throw new ValidationError('Không tìm thấy kỳ');
    const raw = this.db.all('SELECT gia FROM gia_dau WHERE loai_dau=? AND ngay BETWEEN ? AND ? ORDER BY ngay', [ky.loai_dau, ky.tu_ngay_tham_chieu, ky.den_ngay_tham_chieu]);
    const prices = raw.map((p) => fromDb(p.gia));
    // Bình quân tính lại từ giá dầu hiện có (cùng cách làm tròn như createFuelPeriod) — đây là giá thực dùng để tính các bảng giá bên dưới.
    // Khác số đã lưu lúc tạo kỳ (giá dầu trong kỳ tham chiếu bị thêm/sửa/xóa sau đó) → báo rõ, approveFuelPeriod chặn duyệt.
    const avgNow = raw.length ? Math.round(raw.reduce((a, p) => a + p.gia, 0) / raw.length) : null;
    const giaDauDoi = avgNow !== ky.gia_dau_binh_quan;
    const canhBao = !giaDauDoi ? null : avgNow === null
      ? `Kỳ tham chiếu ${ky.tu_ngay_tham_chieu} – ${ky.den_ngay_tham_chieu} không còn giá dầu nào (lúc tạo kỳ: bình quân ${fromDb(ky.gia_dau_binh_quan)} đ/lít).`
      : `Giá dầu trong kỳ tham chiếu đã thay đổi sau khi tạo kỳ: bình quân lúc tạo ${fromDb(ky.gia_dau_binh_quan)} đ/lít, nay ${fromDb(avgNow)} đ/lít (${raw.length} ngày).`;
    const before = dayBefore(ky.ngay_ap_dung);
    const routes = this.db.all(`SELECT t.*, dx.ten noi_xuat, dd.ten noi_den FROM tuyen_van_chuyen t JOIN dia_diem dx ON dx.id=t.noi_xuat_id JOIN dia_diem dd ON dd.id=t.noi_den_id WHERE t.trang_thai='ACTIVE' ORDER BY t.ma_tuyen`);
    const items = []; const plans = [];
    for (const t of routes) {
      const generic = this.activeRule(t.id, before) || this.activeRule(t.id, ky.ngay_ap_dung);
      const specific = this.db.all(`SELECT * FROM bang_gia_van_chuyen WHERE tuyen_id=? AND trang_thai='ACTIVE'
        AND (don_vi_van_chuyen_id IS NOT NULL OR loai_hang IS NOT NULL) AND tu_ngay <= ? AND (den_ngay IS NULL OR den_ngay >= ?) ORDER BY id`, [t.id, before, before]).map((x) => this._rule(x));
      const applicable = specific.filter((base) => base.phuong_thuc === 'DIEU_CHINH_DAU');
      if (generic && (generic.phuong_thuc === 'DIEU_CHINH_DAU' || seedTransitionRoutes.has(t.ma_tuyen))) applicable.unshift(generic);
      if (!generic && !specific.length) items.push({ tuyen_id: t.id, ma_tuyen: t.ma_tuyen, skip: 'Chưa có bảng giá' });
      for (const base of applicable) {
        const isSpecific = base && (base.don_vi_van_chuyen_id || base.loai_hang);
        const label = isSpecific ? `${t.ma_tuyen} [${[base.don_vi_van_chuyen_id ? this.db.get('SELECT ma FROM don_vi_van_chuyen WHERE id=?', [base.don_vi_van_chuyen_id])?.ma : '', base.loai_hang].filter(Boolean).join('/')}]` : t.ma_tuyen;
        // Đã có bảng giá cùng tuyến/đơn vị/loại hàng bắt đầu ĐÚNG ngày áp dụng: duyệt sẽ tạo 2 bảng giá trùng ngày → bỏ qua, nêu rõ lý do.
        const sameDay = this.db.get(`SELECT ma_bang_gia FROM bang_gia_van_chuyen WHERE trang_thai='ACTIVE' AND tuyen_id=? AND IFNULL(don_vi_van_chuyen_id,0)=IFNULL(?,0)
          AND IFNULL(loai_hang,'')=IFNULL(?,'') AND tu_ngay=? LIMIT 1`, [t.id, base.don_vi_van_chuyen_id ?? null, base.loai_hang ?? null, ky.ngay_ap_dung]);
        if (sameDay) {
          items.push({ tuyen_id: t.id, ma_tuyen: label, skip: `Đã có bảng giá ${sameDay.ma_bang_gia} bắt đầu đúng ngày áp dụng ${ky.ngay_ap_dung}` });
          continue;
        }
        if (base.gia_dau_co_so === null || !(base.dinh_muc_dau && base.khoi_luong_binh_quan && (base.khoang_cach_km || t.khoang_cach_km))) {
          items.push({ tuyen_id: t.id, ma_tuyen: label, skip: 'Bảng giá không đủ tham số dầu (giá dầu cơ sở, định mức, tấn BQ, km)' });
          continue;
        }
        const b = computeFuelAdjustment({
          basePrice: base.don_gia_goc, baseFuelPrice: base.gia_dau_co_so, fuelPrices: prices,
          distanceKm: base.khoang_cach_km || t.khoang_cach_km, fuelNormPer100km: base.dinh_muc_dau, avgTonPerTrip: base.khoi_luong_binh_quan,
          rounding: base.quy_tac_lam_tron_json ? JSON.parse(base.quy_tac_lam_tron_json) : undefined,
        });
        const item = { tuyen_id: t.id, ma_tuyen: label, ma_tuyen_goc: t.ma_tuyen, noi_xuat: t.noi_xuat, noi_den: t.noi_den, base_rule_id: base.id, base_ma: base.ma_bang_gia,
          gia_cu: base.don_gia_ap_dung, gia_moi: b.appliedPrice, vat_percent: base.vat_percent, breakdown: b };
        items.push(item); plans.push({ item, base });
      }
    }
    this._impactAll(ky.ngay_ap_dung, plans);
    return { ky: { ...ky, gia_dau_binh_quan: fromDb(ky.gia_dau_binh_quan) }, gia_dau_binh_quan: fromDb(avgNow), gia_dau_doi: giaDauDoi, canh_bao: canhBao, so_ngay_gia: prices.length, items };
  }

  approveFuelPeriod(kyId, options) {
    return this.db.tx(() => {
      const pv = this.previewFuelPeriod(kyId, options);
      if (pv.ky.trang_thai !== 'NHAP') throw new ValidationError('Kỳ đã duyệt/hủy');
      // Kỳ lưu bình quân giá dầu lúc tạo (hiện ở danh sách kỳ và "Tại sao phiếu này có giá này"): không duyệt bằng một bình quân khác.
      if (pv.gia_dau_doi) throw new ValidationError(`${pv.canh_bao} Không duyệt được kỳ ${pv.ky.ma_ky}: xóa kỳ nháp này và tạo lại kỳ để lấy bình quân giá dầu mới.`);
      const created = [];
      for (const it of pv.items.filter((i) => !i.skip)) {
        const base = this._rule(this.db.get('SELECT * FROM bang_gia_van_chuyen WHERE id=?', [it.base_rule_id]));
        const id = this._insertVersion(base, {
          ma_bang_gia: `${base.don_vi_van_chuyen_id || base.loai_hang ? `${it.ma_tuyen_goc}-${base.id}` : it.ma_tuyen_goc}-${pv.ky.ngay_ap_dung}`, tuyen_id: it.tuyen_id, don_vi_van_chuyen_id: base.don_vi_van_chuyen_id, loai_hang: base.loai_hang,
          tu_ngay: pv.ky.ngay_ap_dung, den_ngay: null, phuong_thuc: 'DIEU_CHINH_DAU',
          don_gia_goc: toDb(base.don_gia_goc), don_gia_dieu_chinh: toDb(it.breakdown.adjustmentFinal), don_gia_ap_dung: toDb(it.gia_moi),
          don_vi_tinh: base.don_vi_tinh, vat_percent: base.vat_percent, gia_dau_co_so: toDb(base.gia_dau_co_so), gia_dau_ap_dung: toDb(it.breakdown.currentFuelPrice),
          dinh_muc_dau: base.dinh_muc_dau, khoi_luong_binh_quan: base.khoi_luong_binh_quan, khoang_cach_km: it.breakdown.distanceKm,
          quy_tac_lam_tron_json: base.quy_tac_lam_tron_json, cong_thuc: JSON.stringify(it.breakdown), ky_dieu_chinh_id: kyId,
          trang_thai: 'ACTIVE', ghi_chu: `Điều chỉnh theo giá dầu kỳ ${pv.ky.ma_ky}`,
        });
        created.push(id);
      }
      this.db.run(`UPDATE ky_dieu_chinh_gia_dau SET trang_thai='DA_DUYET' WHERE id=?`, [kyId]);
      this.audit.log('APPROVE', 'ky_dieu_chinh_gia_dau', kyId, null, { bang_gia_moi: created });
      if (this.cost) this.cost.recalc({ all: true });
      return { created };
    });
  }

  /** Xóa kỳ điều chỉnh NHÁP (kỳ đã duyệt đã sinh bảng giá → không xóa). */
  /** Xóa kỳ điều chỉnh: kỳ nháp xóa thẳng; kỳ đã duyệt chỉ xóa được khi chưa phiếu nào dùng các bảng giá do kỳ sinh ra (các bảng giá đó bị gỡ, bảng cũ mở lại). */
  removeFuelPeriod(id, { recalc = false } = {}) {
    return this.db.tx(() => {
      const k = this.db.get('SELECT * FROM ky_dieu_chinh_gia_dau WHERE id=?', [id]);
      if (!k) throw new ValidationError('Không tìm thấy kỳ');
      const rules = this.db.all('SELECT * FROM bang_gia_van_chuyen WHERE ky_dieu_chinh_id=?', [id]);
      const used = rules.reduce((a, r) => a + this.db.get('SELECT COUNT(*) n FROM phieu_can WHERE bang_gia_id=?', [r.id]).n, 0);
      if (used && !recalc) throw new ValidationError(`Không xóa được kỳ ${k.ma_ky}: ${used} phiếu đang dùng bảng giá do kỳ này sinh ra. Chọn "xóa và tính lại" để gỡ giá rồi tính lại các phiếu.`);
      for (const r of rules.sort((x, y) => y.tu_ngay.localeCompare(x.tu_ngay))) this.removeRule(r.id, { recalc });
      this.db.run('DELETE FROM ky_dieu_chinh_gia_dau WHERE id=?', [id]);
      this.audit.log('DELETE', 'ky_dieu_chinh_gia_dau', id, k, null, `Xóa kỳ ${k.ma_ky}${rules.length ? `; gỡ ${rules.length} bảng giá` : ''}`);
      return { ok: true, go_bang_gia: rules.length };
    });
  }

  listFuelPeriods() {
    return this.db.all('SELECT * FROM ky_dieu_chinh_gia_dau ORDER BY ngay_ap_dung DESC').map((k) => ({ ...k, gia_dau_binh_quan: fromDb(k.gia_dau_binh_quan) }));
  }

  /** "Tại sao phiếu này có giá này?" */
  explainTicket(ticketId) {
    const t = this.db.get(`SELECT p.*, d.trang_thai AS dot_status FROM phieu_can p
      LEFT JOIN dot_van_chuyen d ON d.id=p.dot_van_chuyen_id WHERE p.id=?`, [ticketId]);
    if (!t) throw new ValidationError('Không tìm thấy phiếu');
    const rule = t.bang_gia_id ? this._rule(this.db.get('SELECT * FROM bang_gia_van_chuyen WHERE id=?', [t.bang_gia_id])) : null;
    const ky = rule && rule.ky_dieu_chinh_id ? this.db.get('SELECT * FROM ky_dieu_chinh_gia_dau WHERE id=?', [rule.ky_dieu_chinh_id]) : null;
    return { ticket: { ...t, don_gia: fromDb(t.don_gia), tien_truoc_vat: fromDb(t.tien_truoc_vat), tien_vat: fromDb(t.tien_vat), tong_tien: fromDb(t.tong_tien) }, rule, ky: ky && { ...ky, gia_dau_binh_quan: fromDb(ky.gia_dau_binh_quan) } };
  }
}

module.exports = { PriceService };
