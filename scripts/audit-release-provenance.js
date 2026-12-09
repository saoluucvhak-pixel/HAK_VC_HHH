'use strict';
/**
 * Hậu kiểm xuất xứ bộ cài phát hành (VC Cost) — chỉ ĐỌC, không sửa Release.
 *   node scripts/audit-release-provenance.js <tag> <thư-mục-chứa-asset> [--expect-setup=<sha>] [--expect-portable=<sha>] [--out=<file.json>]
 * Kiểm: SHA-256 tự tính của 2 EXE; SHA256SUMS.txt; BUILD_INFO.json (version/sourceSha/workflowRun/checksums);
 *       tag → commit; package.json tại commit; run "Windows build" (name/event/conclusion/head_sha);
 *       byte của artifact `vc-cost-installers` trong run đó == asset của Release; run "Release" đã dùng đúng run_id.
 * Cần `gh` đã đăng nhập (REST). Không in secret.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');

const REPO = process.env.AUDIT_REPO || 'saoluucvhak-pixel/HAK_VC_HHH';
const [tag, dir, ...rest] = process.argv.slice(2);
if (!tag || !dir) { console.error('Cách dùng: audit-release-provenance.js <tag> <dir> [--expect-setup=..] [--expect-portable=..] [--out=..]'); process.exit(2); }
const opt = Object.fromEntries(rest.filter((a) => a.startsWith('--')).map((a) => { const i = a.indexOf('='); return [a.slice(2, i < 0 ? undefined : i), i < 0 ? true : a.slice(i + 1)]; }));
const ver = tag.replace(/^v/, '');
const checks = [];
function check(id, ok, detail) { checks.push({ id, ok: !!ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${id}  ${detail ?? ''}`); }
const sha256 = (f) => crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const gh = (p, extra = []) => execFileSync('gh', ['api', ...extra, p], { encoding: 'utf8', maxBuffer: 1 << 28 });
const ghJson = (p) => JSON.parse(gh(p));

const setupName = `VC-Cost-${ver}-Setup.exe`; const portableName = `VC-Cost-${ver}-Portable.exe`;
const setupSha = sha256(path.join(dir, setupName)); const portableSha = sha256(path.join(dir, portableName));
check('EXE.SETUP.SHA256', !opt['expect-setup'] || setupSha === opt['expect-setup'], `${setupSha}${opt['expect-setup'] ? ` (kỳ vọng ${opt['expect-setup']})` : ''}`);
check('EXE.PORTABLE.SHA256', !opt['expect-portable'] || portableSha === opt['expect-portable'], `${portableSha}${opt['expect-portable'] ? ` (kỳ vọng ${opt['expect-portable']})` : ''}`);

const sums = fs.readFileSync(path.join(dir, 'SHA256SUMS.txt'), 'utf8').replace(/\r/g, '').split('\n').filter(Boolean).sort();
const wantSums = [`${portableSha}  ${portableName}`, `${setupSha}  ${setupName}`].sort();
check('SHA256SUMS.MATCH', JSON.stringify(sums) === JSON.stringify(wantSums), sums.join(' | '));

const bi = JSON.parse(fs.readFileSync(path.join(dir, 'BUILD_INFO.json'), 'utf8'));
check('BUILD_INFO.VERSION', bi.versions?.app === ver, bi.versions?.app);
check('BUILD_INFO.KIND', bi.kind === 'production-candidate' && bi.runner === 'Windows', `${bi.kind}/${bi.runner}`);
check('BUILD_INFO.CHECKSUMS', JSON.stringify([...bi.checksums].sort()) === JSON.stringify(wantSums), 'checksums == SHA tự tính');

const rel = ghJson(`repos/${REPO}/releases/tags/${tag}`);
check('RELEASE.STATE', !rel.draft && !rel.prerelease, `draft=${rel.draft} prerelease=${rel.prerelease} published=${rel.published_at}`);
const relDigests = Object.fromEntries(rel.assets.map((a) => [a.name, (a.digest || '').replace('sha256:', '')]));
check('RELEASE.ASSET.DIGEST', relDigests[setupName] === setupSha && relDigests[portableName] === portableSha, 'digest GitHub == SHA tự tính');
check('RELEASE.ASSET.SET', JSON.stringify(rel.assets.map((a) => a.name).sort()) === JSON.stringify(['BUILD_INFO.json', 'SHA256SUMS.txt', portableName, setupName].sort()), rel.assets.map((a) => a.name).join(','));

const ref = ghJson(`repos/${REPO}/git/ref/${'tags/' + tag}`);
let tagCommit = ref.object.sha;
if (ref.object.type === 'tag') tagCommit = ghJson(`repos/${REPO}/git/tags/${ref.object.sha}`).object.sha;
check('TAG.COMMIT', tagCommit === bi.sourceSha, `tag→${tagCommit} BUILD_INFO.sourceSha=${bi.sourceSha}`);
check('RELEASE.TARGET', rel.target_commitish === bi.sourceSha, rel.target_commitish);

const pkg = JSON.parse(Buffer.from(ghJson(`repos/${REPO}/contents/package.json?ref=${bi.sourceSha}`).content, 'base64').toString('utf8'));
check('SOURCE.PACKAGE.VERSION', pkg.version === ver && pkg.build?.appId === 'vn.hak.vccost', `${pkg.version} appId=${pkg.build?.appId}`);

const run = ghJson(`repos/${REPO}/actions/runs/${bi.workflowRun}`);
check('CI.RUN', run.name === 'Windows build' && run.event === 'workflow_dispatch' && run.conclusion === 'success' && run.head_sha === bi.sourceSha && String(run.run_attempt) === String(bi.attempt), `${run.name}/${run.event}/${run.conclusion}/${run.head_sha?.slice(0, 7)}/att${run.run_attempt}`);

const arts = ghJson(`repos/${REPO}/actions/runs/${bi.workflowRun}/artifacts`).artifacts.filter((a) => a.name === 'vc-cost-installers' && !a.expired);
if (arts.length === 1) {
  const ext = fs.mkdtempSync(path.join(dir, '_artifact-'));
  execFileSync('gh', ['run', 'download', String(bi.workflowRun), '-R', REPO, '-n', 'vc-cost-installers', '-D', ext]);
  const same = [setupName, portableName].every((n) => fs.existsSync(path.join(ext, n)) && sha256(path.join(ext, n)) === sha256(path.join(dir, n)));
  check('ARTIFACT.BYTES==RELEASE', same, `artifact ${arts[0].id} (run ${bi.workflowRun}) byte-identical với asset Release`);
} else check('ARTIFACT.BYTES==RELEASE', false, `artifact vc-cost-installers không còn (${arts.length}) — không đối chiếu được byte`);

async function verifyReleaseWorkflow() {
  const declared = /^Release workflow run: (\d+)\s*$/m.exec(rel.body || '')?.[1];
  const endpoint = `repos/${REPO}/actions/workflows/release.yml/runs?event=workflow_dispatch&per_page=30`;
  const candidates = declared
    ? [ghJson(`repos/${REPO}/actions/runs/${declared}`)]
    : ghJson(endpoint).workflow_runs.filter((candidate) => candidate.conclusion === 'success');
  const releaseTime = Date.parse(rel.published_at);
  const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN ||
    execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
  for (const candidate of candidates) {
    if (candidate.path !== '.github/workflows/release.yml' || candidate.event !== 'workflow_dispatch'
        || candidate.conclusion !== 'success' || Date.parse(candidate.created_at) > releaseTime
        || Date.parse(candidate.updated_at) < releaseTime) continue;
    const jobs = ghJson(`repos/${REPO}/actions/runs/${candidate.id}/jobs`).jobs;
    const job = jobs.find(({ name, conclusion }) => name === 'release' && conclusion === 'success');
    if (!job) continue;
    try {
      // Consume workflow logs as data. Never print the raw response or its redirect URL.
      const response = await fetch(`https://api.github.com/repos/${REPO}/actions/jobs/${job.id}/logs`, {
        headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' },
        signal: AbortSignal.timeout(30000),
      });
      if (!response.ok) continue;
      const log = await response.text();
      if (new RegExp(`(?:RUN_ID:\\s*|build_run=)${bi.workflowRun}\\b`).test(log) && log.includes(bi.sourceSha)) {
        return candidate.id;
      }
    } catch { /* A missing or unreadable log cannot count as evidence. */ }
  }
  return null;
}

verifyReleaseWorkflow().then((runId) => {
  check('RELEASE.WORKFLOW.USED_RUN', !!runId, runId
    ? `Release run ${runId} dùng run_id ${bi.workflowRun}` : 'Không tìm được log xác nhận đúng run_id và commit nguồn');
  const out = { tag, repo: REPO, sourceSha: bi.sourceSha, workflowRun: bi.workflowRun, releaseRun: runId, setupSha, portableSha, ok: checks.every((c) => c.ok), checks };
  if (opt.out) fs.writeFileSync(opt.out, JSON.stringify(out, null, 2));
  process.exitCode = out.ok ? 0 : 1;
}).catch((error) => {
  console.error('Không xác minh được lượt phát hành:', error.name);
  process.exitCode = 1;
});
