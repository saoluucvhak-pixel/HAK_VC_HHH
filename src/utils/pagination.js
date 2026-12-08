'use strict';

function pageNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(Number.MAX_SAFE_INTEGER, Math.max(0, Math.trunc(number))) : fallback;
}

module.exports = { pageNumber };
