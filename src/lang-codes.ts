export function normalizeLang(code: string): string {
  const [base = '', ...rest] = code.replace('_', '-').split('-');
  const lower = base.toLowerCase();
  if (lower === 'zh') return rest.some((r) => /^(hant|tw|hk|mo)$/i.test(r)) ? 'zh-Hant' : 'zh-Hans';
  return { iw: 'he', no: 'nb', fil: 'tl', in: 'id' }[lower] ?? lower;
}
