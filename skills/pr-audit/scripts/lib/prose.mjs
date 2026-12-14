const COMMENT_PREFIXES = {
  ts: ['//', '/*', '*'], mts: ['//', '/*', '*'], cts: ['//', '/*', '*'], tsx: ['//', '/*', '*'],
  js: ['//', '/*', '*'], mjs: ['//', '/*', '*'], cjs: ['//', '/*', '*'], jsx: ['//', '/*', '*'],
  vue: ['//', '/*', '*', '<!--'], py: ['#'], sql: ['--'], sh: ['#'], yaml: ['#'], yml: ['#'],
};

/** A line that is written prose: markdown, or a comment line in a known source language. */
export function isProseLine(file, text) {
  const ext = file.split('.').pop().toLowerCase();
  if (ext === 'md') return true;
  const prefixes = COMMENT_PREFIXES[ext];
  if (!prefixes) return false;
  const t = text.trimStart();
  return prefixes.some((p) => t.startsWith(p));
}
