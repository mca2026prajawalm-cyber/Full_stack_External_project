export const MAX_BYTES = 1024 * 1024;

/** Count UTF-8 bytes, rather than JavaScript's UTF-16 string length. */
export function byteLength(text) {
  return new TextEncoder().encode(text).byteLength;
}

/** Keep unexpected server responses out of the React rendering path. */
export function isValidationReport(value) {
  if (!value || typeof value !== 'object') return false;
  const statuses = ['valid', 'invalid', 'syntax-error', 'structure-error'];
  if (!statuses.includes(value.status) || !Array.isArray(value.rows) || !Array.isArray(value.validProducts)) return false;
  if (!value.summary || !['total', 'valid', 'invalid', 'issues'].every(
    (key) => Number.isSafeInteger(value.summary[key]) && value.summary[key] >= 0,
  )) return false;
  if (!value.rows.every((row) => row && Number.isSafeInteger(row.index) && row.index > 0
    && typeof row.valid === 'boolean' && Array.isArray(row.errors)
    && row.errors.every((error) => error && typeof error.message === 'string'))) return false;

  const hasCatalogueError = ['syntax-error', 'structure-error'].includes(value.status);
  if (hasCatalogueError) {
    return value.error && typeof value.error.name === 'string' && typeof value.error.message === 'string'
      && value.rows.length === 0 && value.validProducts.length === 0;
  }
  return value.error === null && value.summary.total === value.rows.length
    && value.summary.valid === value.validProducts.length
    && value.summary.valid + value.summary.invalid === value.summary.total;
}

/** The Node.js backend owns all parsing and business-rule validation. */
export async function requestValidation(rawText, signal) {
  const response = await fetch('/api/validate', {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    body: rawText,
    signal,
  });
  let report;
  try {
    report = await response.json();
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('The server returned an unreadable response. Check that CATALOGCHECK is running, then try again.');
  }
  if (!response.ok && !['syntax-error', 'structure-error'].includes(report?.status)) {
    throw new Error(typeof report?.error?.message === 'string'
      ? report.error.message : 'The server could not validate this catalogue. Please try again.');
  }
  if (!isValidationReport(report)) {
    throw new Error('The server returned an unexpected report. Please restart the app and try again.');
  }
  return report;
}

/** Task 4: export the accepted records with two-space indentation. */
export function createCleanJSON(validProducts) {
  return `${JSON.stringify(validProducts, null, 2)}\n`;
}

export function downloadCleanJSON(validProducts) {
  const blob = new Blob([createCleanJSON(validProducts)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'catalogue-clean.json';
  try {
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // Give the browser time to begin reading the Blob before releasing its URL.
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** Quoted strings stay visibly different from actual numbers. */
export function displayValue(value) {
  if (value === undefined) return 'Missing';
  const text = JSON.stringify(value) ?? String(value);
  return text.length > 160 ? `${text.slice(0, 157)}…` : text;
}
