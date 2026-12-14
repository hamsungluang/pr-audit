import { readFileSync } from 'node:fs';

export const CORE_READERS = Object.freeze(['test-strength', 'text-impl', 'text-quality', 'sibling-reuse', 'correctness', 'rules-compliance']);
/** design-scope has no reader: reported as uncovered, still counted in backtest recall. */
export const CORE_DIMENSIONS = Object.freeze([...CORE_READERS, 'design-scope']);

const SEVERITIES = ['must', 'should', 'minor', 'unknown'];
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isStr = (v) => typeof v === 'string' && v.length > 0;

/** @returns {string[]} one message per invalid field; empty when valid */
export function validateFinding(obj, dimensions) {
  if (!obj || typeof obj !== 'object') return ['finding: not an object'];
  const errs = [];
  const req = (field, ok, why) => { if (!ok) errs.push(`${field}: ${why}`); };
  req('pr', isNum(obj.pr), 'number required');
  req('reviewId', isNum(obj.reviewId), 'number required');
  req('reviewer', isStr(obj.reviewer), 'non-empty string required');
  req('round', isNum(obj.round) && obj.round >= 1, 'number >= 1 required');
  req('commitId', typeof obj.commitId === 'string' && /^[0-9a-f]{40}$/.test(obj.commitId), '40-char hex required');
  req('fid', isStr(obj.fid), 'non-empty string required');
  req('dimension', dimensions.includes(obj.dimension), `one of ${dimensions.join(', ')}`);
  req('severity', SEVERITIES.includes(obj.severity), `one of ${SEVERITIES.join(', ')}`);
  req('summary', isStr(obj.summary), 'non-empty string required');
  req('url', typeof obj.url === 'string' && obj.url.startsWith('https://'), 'https:// URL required');
  req('excludeFromRecall', typeof obj.excludeFromRecall === 'boolean', 'boolean required');
  return errs;
}

export function readFindings(path, dimensions) {
  const out = [];
  readFileSync(path, 'utf8').split('\n').forEach((raw, i) => {
    if (!raw.trim()) return;
    let obj;
    try { obj = JSON.parse(raw); } catch (e) { throw new Error(`${path} line ${i + 1}: invalid JSON (${e.message})`); }
    const errs = validateFinding(obj, dimensions);
    if (errs.length) throw new Error(`${path} line ${i + 1}: ${errs.join('; ')}`);
    out.push(obj);
  });
  return out;
}

/** Fixed sections every reader prompt (core or profile extra) must have. */
export const READER_HEADINGS = Object.freeze(['## 输入', '## 只看什么', '## 怎么查', '## 不要报', '## 输出格式']);
