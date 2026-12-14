import { isProseLine } from '../prose.mjs';

/** A lone 一 before the unit is an article (记一条日志、这一处), not a count; 十一 and digits still count. */
const COUNT_RE = /(?<![一二两三四五六七八九十\d,])(?:\d+(?:,\d{3})*|(?!一\s*(?:处|个|条))[一二两三四五六七八九十]+)\s*(?:处|个端点|个接口|个字段|条)/;
const FORWARD_RE = /下一(?:层|个)\s*PR|上层\s*PR|下层\s*PR/;
const CLAIM_RE = /实测|已验证|与此前.{0,10}一致/;
const SOURCE_RE = /\d{4}-\d{2}-\d{2}|https?:\/\/|#\d+/;
const TEST_SECTION_RE = /^##\s*(?:测试|验证)[^\n]*\n([\s\S]*?)(?=^##\s|(?![\s\S]))/m;
const SHA_RE = /\b[0-9a-f]{7,40}\b/g;

const result = (id, findings) => ({ id, status: findings.length ? 'fail' : 'pass', findings });

/** Added prose lines from the diff plus every line of the PR body (file: null). */
function proseLines(ctx) {
  const lines = ctx.diff.addedLines.filter((l) => isProseLine(l.file, l.text));
  if (ctx.prBody) ctx.prBody.split('\n').forEach((text, i) => lines.push({ file: null, line: i + 1, text, inBody: true }));
  return lines;
}

const at = (l) => ({ file: l.file, line: l.line });

export function hardcodedCount(ctx) {
  const findings = [];
  for (const l of proseLines(ctx)) {
    const fwd = FORWARD_RE.exec(l.text);
    if (fwd) findings.push({ ...at(l), message: `前瞻描述「${fwd[0]}」：只写本 PR 成立的行为` });
    const cnt = COUNT_RE.exec(l.text);
    if (cnt) findings.push({ ...at(l), message: `写死计数「${cnt[0]}」：数量会随代码漂移，改成不依赖计数的写法或给出出处` });
  }
  return result('hardcoded-count', findings);
}

export function unsourcedClaim(ctx) {
  const findings = [];
  for (const l of proseLines(ctx)) {
    const m = CLAIM_RE.exec(l.text);
    if (m && !SOURCE_RE.test(l.text)) findings.push({ ...at(l), message: `「${m[0]}」没有出处：补日期、接口或样本链接，或改成不断言的写法` });
  }
  return result('unsourced-claim', findings);
}

export function historyWording(ctx) {
  const patterns = ctx.options?.patterns;
  if (!Array.isArray(patterns) || patterns.length === 0) return { id: 'history-wording', status: 'skip', findings: [] };
  const res = patterns.map((p) => new RegExp(p));
  const findings = [];
  for (const l of ctx.diff.addedLines) {
    if (l.file.startsWith('.changeset/') || !isProseLine(l.file, l.text)) continue;
    const hit = res.map((re) => re.exec(l.text)).find(Boolean);
    if (hit) findings.push({ ...at(l), message: `变更史措辞「${hit[0]}」：注释和文档只写当前语义` });
  }
  return result('history-wording', findings);
}

export function prBodySha(ctx) {
  const skip = { id: 'pr-body-sha', status: 'skip', findings: [] };
  if (!ctx.prBody) return skip;
  const section = TEST_SECTION_RE.exec(ctx.prBody);
  if (!section) return skip;
  const shas = [...new Set(section[1].match(SHA_RE) ?? [])];
  if (shas.length === 0) return skip;
  if (shas.some((s) => ctx.head.startsWith(s))) return result('pr-body-sha', []);
  return result('pr-body-sha', [{ file: null, line: null, message: `PR 正文测试段引用 ${shas.join(', ')}，HEAD 是 ${ctx.head.slice(0, 7)}：重跑验证并更新` }]);
}
