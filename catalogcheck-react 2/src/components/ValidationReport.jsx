import { displayValue } from '../client/catalogue-api.js';
import Icon from './Icon.jsx';

function Summary({ report }) {
  const summary = report && !report.error ? report.summary : null;
  const fields = [
    ['Total products', 'total', 'total-count', ''],
    ['Valid products', 'valid', 'valid-count', 'valid-summary'],
    ['Invalid products', 'invalid', 'invalid-count', 'invalid-summary'],
    ['Problems found', 'issues', 'issue-count', ''],
  ];
  return <div className="summary-grid" aria-label="Validation summary">
    {fields.map(([label, key, id, className]) => <div key={key} className={`summary-item ${className}`}>
      <span>{className && <i className="status-dot" aria-hidden="true" />}{label}</span>
      <strong id={id}>{summary ? summary[key].toLocaleString() : '—'}</strong>
    </div>)}
  </div>;
}

function ErrorBanner({ title, message, help }) {
  return <div id="error-banner" className="error-banner" role="alert">
    <Icon name="alert" /><div><h3 id="error-title">{title}</h3><pre id="error-message">{message}</pre><p id="error-help">{help}</p></div>
  </div>;
}

function ProductRow({ row }) {
  const product = row.product && typeof row.product === 'object' && !Array.isArray(row.product) ? row.product : {};
  const name = typeof product.name === 'string' && product.name.trim() ? product.name : 'Unnamed product';
  const sku = typeof product.sku === 'string' ? product.sku : displayValue(product.sku);
  const category = typeof product.category === 'string' ? product.category : displayValue(product.category);
  const allowedCategory = ['pottery', 'textile', 'woodwork', 'metal'].includes(product.category);
  // React escapes every seller-supplied value; none is treated as HTML.
  return <tr className={row.valid ? '' : 'row-invalid'}>
    <td>{String(row.index).padStart(2, '0')}</td>
    <td><span className="product-name">{name}</span><span className="sku">SKU · {sku}</span></td>
    <td className="value-code">{displayValue(product.price)}</td>
    <td className="value-code">{displayValue(product.stock)}</td>
    <td><span className={`category-chip ${allowedCategory ? '' : 'unknown'}`}>{category}</span></td>
    <td><span className={`result-pill ${row.valid ? 'valid' : 'invalid'}`}><Icon name={row.valid ? 'check' : 'alert'} />{row.valid ? 'Valid' : 'Invalid'}</span>
      {row.errors.length > 0 && <ul className="issue-list">{row.errors.map((error, index) => <li key={`${error.code ?? error.field ?? 'error'}-${index}`}>{error.message}</li>)}</ul>}
    </td>
  </tr>;
}

function ProductTable({ rows }) {
  return <div id="table-wrapper" className="table-wrapper" tabIndex="0" role="region" aria-label="Product validation results">
    <table><caption className="sr-only">One row for every submitted product, with its validation status and all problems.</caption>
      <thead><tr><th scope="col">#</th><th scope="col">Product / SKU</th><th scope="col">Price</th><th scope="col">Stock</th><th scope="col">Category</th><th scope="col" className="result-heading">Result</th></tr></thead>
      <tbody id="report-body">{rows.map((row) => <ProductRow key={row.index} row={row} />)}</tbody>
    </table>
  </div>;
}

export default function ValidationReport({ report, requestError, busy, onDownload }) {
  const syntaxError = report?.status === 'syntax-error';
  const count = report?.validProducts.length ?? 0;
  let description = 'Your results will appear here.';
  let exportNote = 'Validate your catalogue to enable a clean download.';
  if (busy) description = busy === 'reading' ? 'Reading your catalogue file…' : 'Checking the catalogue and every product…';
  else if (requestError) description = 'Please try again after resolving the problem.';
  else if (report?.error) {
    description = syntaxError ? 'JSON syntax needs attention.' : 'The catalogue structure needs attention.';
    exportNote = 'Resolve the catalogue error before downloading.';
  } else if (report) {
    const { valid, invalid, issues } = report.summary;
    description = `${valid} valid, ${invalid} invalid · ${issues ? `${issues} problem${issues === 1 ? '' : 's'} to fix` : 'All checks complete'}.`;
    exportNote = count ? `${count} valid product${count === 1 ? '' : 's'} ready to export · Formatted with 2-space indentation.`
      : 'No valid products to download. Add or correct products, then validate again.';
  }
  return <section id="report-section" className="panel report-panel" aria-labelledby="report-title" aria-busy={Boolean(busy)}>
    <div className="panel-heading report-heading">
      <div className="heading-label"><span className="step-number">02</span><div><h2 id="report-title">Validation report</h2><p id="report-description" aria-live="polite" aria-atomic="true">{description}</p></div></div>
      <button id="download-button" className="button button-primary" type="button" disabled={Boolean(busy) || count === 0} onClick={onDownload}>
        <Icon name="download" />Download clean JSON
      </button>
    </div>
    <Summary report={report} />
    {requestError ? <ErrorBanner title="Validation could not finish" message={requestError} help="Your input is still available above." />
      : report?.error ? <ErrorBanner
        title={syntaxError ? "SyntaxError — we couldn't read this JSON." : 'ValidationError — expected a product array.'}
        message={report.error.message}
        help={syntaxError ? 'Check commas, double quotes, and brackets. Fix the syntax, then validate again.'
          : 'Wrap your product objects in a JSON array: [ { "sku": "POT-001", … } ].'} />
        : report?.rows.length ? <ProductTable rows={report.rows} />
          : <div id="empty-state" className="empty-state">
            <span className="empty-icon"><Icon name={report ? 'document' : 'code'} /></span>
            <h3>{busy ? 'A careful check is underway.' : report ? 'Your catalogue is empty.' : 'A clearer catalogue is one check away.'}</h3>
            <p>{busy ? 'We’re checking the JSON and your product details.' : report ? 'The JSON is valid. Add some products, then validate again.' : 'Add your JSON above, then select Validate catalogue.'}</p>
          </div>}
    <div className="report-footer"><span id="export-note">{exportNote}</span><span><Icon name="shield" />All duplicate SKUs are flagged.</span></div>
  </section>;
}
