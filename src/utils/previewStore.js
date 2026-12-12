'use strict';
/**
 * Phiên xem trước giữ trong RAM (Map token → dữ liệu, có `createdAt`): tự dọn phiên quá hạn và giới hạn số phiên
 * để mở nhiều file mà không commit/hủy cũng không làm bộ nhớ phình.
 */
const PREVIEW_TTL_MS = 2 * 60 * 60 * 1000;
const PREVIEW_MAX = 10;

function prunePreviews(map, { ttlMs = PREVIEW_TTL_MS, now = Date.now() } = {}) {
  for (const [k, v] of map) if (now - ((v && v.createdAt) || 0) > ttlMs) map.delete(k);
}

/** Lưu phiên mới: dọn quá hạn, rồi bỏ phiên cũ nhất nếu vượt giới hạn. */
function setPreview(map, token, value, { ttlMs = PREVIEW_TTL_MS, max = PREVIEW_MAX } = {}) {
  prunePreviews(map, { ttlMs });
  map.set(token, { ...value, createdAt: Date.now() });
  while (map.size > max) map.delete(map.keys().next().value);
}

/** Lấy phiên còn hạn (đã dọn quá hạn) hoặc undefined. */
function getPreview(map, token, { ttlMs = PREVIEW_TTL_MS } = {}) {
  prunePreviews(map, { ttlMs });
  return map.get(token);
}

module.exports = { PREVIEW_TTL_MS, PREVIEW_MAX, prunePreviews, setPreview, getPreview };
