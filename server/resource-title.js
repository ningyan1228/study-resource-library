(function (root) {
  // Never infer missing years or missing words. Keep the original in sourceTitle.
  function cleanTitle(value) {
    return String(value || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '')
      .replace(/^\s*\d{1,3}(?:[、.．]\s*|\s+)(?=\D|20\d{2})/, '')
      .replace(/[【】\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  if (typeof module === 'object' && module.exports) module.exports = { cleanTitle };
  else root.ResourceTitle = { cleanTitle };
})(typeof globalThis === 'object' ? globalThis : this);
