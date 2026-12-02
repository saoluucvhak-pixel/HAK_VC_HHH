'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { atomicJson } = require('./backupManifest');

const extensions = ['', '-wal', '-shm'];
const journalPath = (dbFile) => dbFile + '.restore-journal.json';

function recoverRestore(dbFile, importsDir) {
  const journal = journalPath(dbFile);
  if (!fs.existsSync(journal)) return;
  if (fs.statSync(journal).size > 4096) throw new Error('Nhật ký khôi phục quá lớn');
  const state = JSON.parse(fs.readFileSync(journal, 'utf8'));
  if (state?.version !== 1 || !Number.isSafeInteger(state.pid) || state.pid < 1 || !['pending', 'committed'].includes(state.phase) ||
      (state.stage !== null && (!importsDir || typeof state.stage !== 'string' || !/^\.restore-imports-[A-Za-z0-9]{6}$/.test(state.stage)))) {
    throw new Error('Nhật ký khôi phục không hợp lệ');
  }
  if (state.pid !== process.pid) {
    let active = true;
    try { process.kill(state.pid, 0); } catch (error) { if (error.code === 'ESRCH') active = false; else throw error; }
    if (active) throw new Error('Tiến trình khác đang khôi phục dữ liệu');
  }
  const stage = state.stage && path.join(path.dirname(importsDir), state.stage);
  const old = dbFile + '.restore-old';
  const temp = dbFile + '.restore-tmp';
  if (state.phase === 'pending') {
    const previous = stage && path.join(stage, 'previous');
    if (previous && fs.existsSync(previous)) {
      const incoming = path.join(stage, 'incoming');
      if (fs.existsSync(importsDir)) {
        if (fs.existsSync(incoming)) throw new Error('Không xác định được thư mục imports khi khôi phục');
        fs.renameSync(importsDir, incoming);
      }
      fs.renameSync(previous, importsDir);
    }
    if (fs.existsSync(old) && fs.existsSync(dbFile) && !fs.existsSync(temp)) {
      fs.renameSync(dbFile, temp);
      for (const ext of extensions.slice(1)) fs.rmSync(dbFile + ext, { force: true });
    }
    for (const ext of extensions) {
      if (!fs.existsSync(old + ext)) continue;
      if (fs.existsSync(dbFile + ext)) throw new Error('Không xác định được tệp CSDL khi khôi phục');
      fs.renameSync(old + ext, dbFile + ext);
    }
  }
  if (!fs.existsSync(dbFile)) throw new Error('Thiếu cơ sở dữ liệu sau khi xử lý nhật ký khôi phục');
  for (const ext of extensions) {
    fs.rmSync(old + ext, { force: true });
    fs.rmSync(temp + ext, { force: true });
  }
  if (stage) fs.rmSync(stage, { recursive: true, force: true });
  fs.rmSync(journal);
}

function saveRestorePhase(dbFile, staged, phase) {
  atomicJson(journalPath(dbFile), { version: 1, pid: process.pid, stage: staged ? path.basename(staged) : null, phase });
}

module.exports = { journalPath, recoverRestore, saveRestorePhase };
