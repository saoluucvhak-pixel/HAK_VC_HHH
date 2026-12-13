'use strict';
/**
 * CHỐT KỲ — khóa số liệu một đợt (tàu) hoặc một khoảng ngày để ký Bảng kê / xuất hóa đơn.
 *  - Chỉ chốt khi MỌI phiếu trong phạm vi đã tính giá (không còn phiếu thiếu giá/xe/đơn vị).
 *  - Chốt = lưu ảnh chụp (snapshot) từng phiếu + tổng theo ĐÚNG quy tắc Bảng kê, gắn chot_ky_id vào phiếu.
 *  - Phiếu đã chốt: không tính lại, không sửa, không hoàn tác import; trigger DB chặn thêm 1 lớp.
 *  - Chốt theo ĐỢT: đợt chuyển KHOA. Mở khóa bắt buộc có lý do, ghi nhật ký; đợt trở lại MO.
 */
const { statementParties } = require('../print/documents');
const { toDb, fromDb } = require('../utils/dbMoney');
const { sum: dsum } = require('../utils/money');
const { ValidationError } = require('./CatalogService');

class ChotKyService {
  constructor(db, { audit, reports }) { Object.assign(this, { db, audit, reports }); }

  _filter(o = {}) {
    const loai = o.loai === 'DOT' ? 'DOT' : 'KY';
    if (loai === 'DOT' && !o.dot_id) throw new ValidationError('Chọn đợt / tàu cần chốt');
    if (loai === 'KY' && (!o.tu_ngay || !o.den_ngay)) throw new ValidationError('Chọn từ ngày – đến ngày của kỳ');
    if (loai === 'KY' && o.tu_ngay > o.den_ngay) throw new ValidationError('Từ ngày phải trước hoặc bằng đến ngày');
    const f = { chua_chot: true };
    if (loai === 'DOT') f.dot_id = Number(o.dot_id); else { f.tu_ngay = o.tu_ngay; f.den_ngay = o.den_ngay; }
    if (o.don_vi_id) f.don_vi_id = Number(o.don_vi_id);
    return { loai, f };
  }

  /** Xem trước: số phiếu, tổng theo Bảng kê, phiếu chưa tính giá (chặn chốt). */
  preview(o, savedStatements) {
    const { loai, f } = this._filter(o);
    const { sql, params } = this.reports.where(f);
    const n = this.db.get(`SELECT COUNT(*) n FROM phieu_can p WHERE ${sql}`, params).n;
    const u = this.reports.where({ ...f, chua_tinh_gia: true });
    const un = this.db.all(`SELECT CASE WHEN p.trang_thai_tinh_gia IN ('OK','LOCKED') THEN 'THIEU_DU_LIEU_GIA' ELSE p.trang_thai_tinh_gia END trang_thai, COUNT(*) so_chuyen
                            FROM phieu_can p WHERE ${u.sql} GROUP BY 1 ORDER BY 2 DESC`, u.params);
    const statements = (savedStatements || this.reports.statements({ ...f, da_tinh_gia: true })).map((s) => ({
      don_vi: s.don_vi.ma, so_chuyen: s.so_chuyen, tong_kg: s.tong_kg, tien_truoc_vat: s.tien_truoc_vat, tien_vat: s.tien_vat, tong_tien: s.tong_tien }));
    const tsum = (k) => Number(dsum(statements.map((s) => Number(s[k]) || 0)));   // Decimal: kg lẻ/tiền không lệch float
    const tot = { so_chuyen: tsum('so_chuyen'), tong_kg: tsum('tong_kg'), tien_truoc_vat: tsum('tien_truoc_vat'), tien_vat: tsum('tien_vat'), tong_tien: tsum('tong_tien') };
    const da = this.reports.where({ ...f, chua_chot: false });
    const daChot = this.db.get(`SELECT COUNT(*) n FROM phieu_can p WHERE ${da.sql} AND p.chot_ky_id IS NOT NULL`, da.params).n;
    const chuaDuyet = this.db.get(`SELECT COUNT(*) n FROM phieu_can p WHERE ${this.reports.where({ ...f, trang_thai_duyet: 'NHAP' }).sql}`, this.reports.where({ ...f, trang_thai_duyet: 'NHAP' }).params).n;
    return { loai, so_phieu: n, chua_duyet: chuaDuyet, chua_tinh_gia: un.reduce((a, x) => a + x.so_chuyen, 0), chua_tinh_theo_ly_do: un, statements, tong: tot, da_chot_truoc_do: daChot,
      chot_duoc: n > 0 && !un.length && !chuaDuyet };
  }

  _ma() {
    // Tháng theo giờ máy (giờ Việt Nam), không theo UTC: chốt lúc 00:00–06:59 ngày 1 vẫn mang mã tháng mới
    const now = new Date();
    const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
    const c = this.db.get(`SELECT COUNT(*) n FROM chot_ky WHERE ma LIKE ?`, [`CK-${ym}-%`]).n;
    return `CK-${ym}-${String(c + 1).padStart(3, '0')}`;
  }

  lock(o) {
    const { loai, f } = this._filter(o);
    return this.db.tx(() => {
      const statements = this.reports.statements({ ...f, da_tinh_gia: true });
      const pv = this.preview(o, statements);
      if (pv.chua_duyet) throw new ValidationError(`Còn ${pv.chua_duyet} phiếu Nháp chưa duyệt trong phạm vi — duyệt (hoặc xóa) xong mới chốt được, để số chốt không bỏ sót phiếu`);
      if (!pv.so_phieu) throw new ValidationError('Không có phiếu nào chưa chốt trong phạm vi này');
      if (pv.chua_tinh_gia) throw new ValidationError(`Còn ${pv.chua_tinh_gia} phiếu chưa tính giá trong phạm vi (${pv.chua_tinh_theo_ly_do.map((x) => `${x.trang_thai}: ${x.so_chuyen}`).join(', ')}). Xử lý xong mới chốt được.`);
      if (loai === 'DOT') {
        const d = this.db.get('SELECT * FROM dot_van_chuyen WHERE id=?', [f.dot_id]);
        if (!d) throw new ValidationError('Đợt không tồn tại');
      }
      const { sql, params } = this.reports.where({ ...f, da_tinh_gia: true });
      const rows = this.db.all(`SELECT p.* FROM phieu_can p WHERE ${sql}`, params);
      const endByCarrier = new Map();
      for (const row of rows) {
        const carrier = row.don_vi_van_chuyen_id;
        if (row.ngay_can > (endByCarrier.get(carrier) || '')) endByCarrier.set(carrier, row.ngay_can);
      }
      for (const st of statements) {
        st.thong_tin_in = statementParties({ db: this.db, settings: this.reports.settings }, st.don_vi,
          f.den_ngay || endByCarrier.get(st.don_vi.id));
      }
      const ma = this._ma();
      const id = this.db.run(`INSERT INTO chot_ky(ma, loai, dot_van_chuyen_id, tu_ngay, den_ngay, don_vi_van_chuyen_id, trang_thai, so_phieu, tong_kg, tien_truoc_vat, tien_vat, tong_tien, ghi_chu, statements_json)
        VALUES (?,?,?,?,?,?, 'DA_CHOT', ?,?,?,?,?, ?,?)`, [ma, loai, f.dot_id || null, f.tu_ngay || null, f.den_ngay || null, f.don_vi_id || null,
        pv.tong.so_chuyen, pv.tong.tong_kg, toDb(pv.tong.tien_truoc_vat), toDb(pv.tong.tien_vat), toDb(pv.tong.tong_tien), o.ghi_chu || null, JSON.stringify(statements)]).id;
      for (const r of rows) {
        this.db.run(`INSERT INTO chot_ky_snapshot(chot_ky_id, phieu_can_id, kl_hang_kg, don_gia, ty_le_vat, tien_truoc_vat, tien_vat, tong_tien, bang_gia_id, don_vi_van_chuyen_id, tuyen_id, snapshot_json)
          VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`, [id, r.id, r.kl_hang_kg, r.don_gia, r.ty_le_vat, r.tien_truoc_vat, r.tien_vat, r.tong_tien, r.bang_gia_id, r.don_vi_van_chuyen_id, r.tuyen_id, JSON.stringify(r)]);
      }
      this.db.run(`UPDATE phieu_can SET chot_ky_id=? WHERE id IN (SELECT phieu_can_id FROM chot_ky_snapshot WHERE chot_ky_id=?)`, [id, id]);
      // Chỉ khóa CẢ ĐỢT khi chốt toàn đợt. Chốt theo một đơn vị chỉ khóa phiếu của đơn vị đó (qua chot_ky_id); khóa cả đợt sẽ làm
      // phiếu của đơn vị khác không duyệt/sửa/xóa/chốt được nữa (bế tắc, chỉ gỡ bằng cách mở khóa kỳ vừa chốt).
      if (loai === 'DOT' && !f.don_vi_id) this.db.run(`UPDATE dot_van_chuyen SET trang_thai='KHOA' WHERE id=?`, [f.dot_id]);
      this.audit.log('LOCK_PERIOD', 'chot_ky', id, null, { ma, loai, so_phieu: rows.length, tong: pv.tong }, o.ghi_chu || null);
      return { id, ma, so_phieu: rows.length, tong: pv.tong };
    });
  }

  list() {
    return this.db.all(`SELECT k.id, k.ma, k.loai, k.dot_van_chuyen_id, k.tu_ngay, k.den_ngay, k.don_vi_van_chuyen_id, k.trang_thai, k.so_phieu, k.tong_kg, k.tien_truoc_vat, k.tien_vat, k.tong_tien, k.ghi_chu, k.chot_luc, k.mo_khoa_luc, k.ly_do_mo_khoa, d.ma_dot, v.ma don_vi FROM chot_ky k LEFT JOIN dot_van_chuyen d ON d.id=k.dot_van_chuyen_id
                        LEFT JOIN don_vi_van_chuyen v ON v.id=k.don_vi_van_chuyen_id ORDER BY k.id DESC`)
      .map((k) => ({ ...k, tien_truoc_vat: fromDb(k.tien_truoc_vat), tien_vat: fromDb(k.tien_vat), tong_tien: fromDb(k.tong_tien) }));
  }

  unlock(id, reason) {
    if (!reason || !String(reason).trim()) throw new ValidationError('Cần ghi lý do mở khóa');
    return this.db.tx(() => {
      const k = this.db.get('SELECT * FROM chot_ky WHERE id=?', [id]);
      if (!k) throw new ValidationError('Không tìm thấy kỳ chốt');
      if (k.trang_thai !== 'DA_CHOT') throw new ValidationError('Kỳ này đã được mở khóa');
      const n = this.db.run(`UPDATE phieu_can SET chot_ky_id=NULL WHERE chot_ky_id=?`, [id]).changes;
      this.db.run(`UPDATE chot_ky SET trang_thai='DA_MO_KHOA', mo_khoa_luc=strftime('%Y-%m-%dT%H:%M:%S','now','localtime'), ly_do_mo_khoa=? WHERE id=?`, [String(reason).trim(), id]);
      if (k.loai === 'DOT' && k.dot_van_chuyen_id && k.don_vi_van_chuyen_id === null) {
        const other = this.db.get(`SELECT COUNT(*) n FROM chot_ky WHERE loai='DOT' AND dot_van_chuyen_id=? AND don_vi_van_chuyen_id IS NULL AND trang_thai='DA_CHOT' AND id<>?`, [k.dot_van_chuyen_id, id]).n;
        if (!other) this.db.run(`UPDATE dot_van_chuyen SET trang_thai='MO' WHERE id=?`, [k.dot_van_chuyen_id]);
      }
      this.audit.log('UNLOCK_PERIOD', 'chot_ky', id, { trang_thai: 'DA_CHOT' }, { trang_thai: 'DA_MO_KHOA', so_phieu: n }, String(reason).trim());
      return { ok: true, so_phieu: n };
    });
  }

}

function closedDatePeriods(db) {
  return db.all(`SELECT ma, tu_ngay, den_ngay, don_vi_van_chuyen_id FROM chot_ky
                 WHERE loai='KY' AND trang_thai='DA_CHOT'`);
}

function closedPeriodForTicket(periods, date, carrier) {
  if (!date) return;
  return periods.find((p) => date >= p.tu_ngay && date <= p.den_ngay
    && (p.don_vi_van_chuyen_id === null || p.don_vi_van_chuyen_id === carrier));
}

function closedPeriodError(period, date) {
  return new ValidationError(`Có phiếu thuộc kỳ đã chốt (${period.ma}), ngày ${date}. Mở khóa kỳ trước khi ghi phiếu.`);
}

function assertOpenForTickets(db, tickets) {
  if (!tickets.length) return;
  const periods = closedDatePeriods(db);
  for (const t of tickets) {
    const date = t.ngay_gio_can_1?.slice(0, 10);
    const hit = closedPeriodForTicket(periods, date, t.don_vi_van_chuyen_id);
    if (hit) throw closedPeriodError(hit, date);
  }
}

module.exports = { ChotKyService, assertOpenForTickets, closedDatePeriods, closedPeriodForTicket, closedPeriodError };
