import { useEffect, useMemo, useRef } from 'react';
import { SAMPLE_OPTIONS } from '../hooks/useCatalogue.js';
import { MAX_BYTES, byteLength } from '../client/catalogue-api.js';
import Icon from './Icon.jsx';

export default function CatalogueEditor({ catalogue }) {
  const { text, filename, selectedSample, busy, notice, editorResetKey,
    updateText, loadSample, clear, uploadFile, validate } = catalogue;
  const inputRef = useRef(null);
  const fileRef = useRef(null);
  const gutterRef = useRef(null);
  const { lines, bytes } = useMemo(() => ({
    lines: text.split('\n').length,
    bytes: byteLength(text),
  }), [text]);
  const lineNumbers = useMemo(() => Array.from({ length: lines }, (_, i) => i + 1).join('\n'), [lines]);

  useEffect(() => {
    if (!inputRef.current) return;
    inputRef.current.scrollTop = 0;
    inputRef.current.scrollLeft = 0;
    if (gutterRef.current) gutterRef.current.scrollTop = 0;
  }, [editorResetKey]);

  async function handleFile(event) {
    const input = event.currentTarget;
    await uploadFile(input.files?.[0]);
    input.value = ''; // Allow selecting the same corrected file a second time.
  }

  function handleKeyDown(event) {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
      event.preventDefault();
      validate();
    }
  }

  function handleClear() {
    clear();
    inputRef.current?.focus();
  }

  return <section className="panel editor-panel" aria-labelledby="input-title">
    <div className="panel-heading">
      <div className="heading-label"><span className="step-number">01</span><h2 id="input-title">Add your catalogue</h2></div>
      <button id="upload-button" className="button button-outline button-small" type="button" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
        <Icon name="upload" />Upload JSON
      </button>
      <input ref={fileRef} id="file-input" type="file" accept=".json,application/json" hidden
        aria-label="Choose a JSON catalogue file" disabled={Boolean(busy)} onChange={handleFile} />
    </div>
    <div className="sample-bar">
      <span className="sample-label">Try a sample</span>
      <div className="sample-options" role="group" aria-label="Sample catalogues">
        {SAMPLE_OPTIONS.map((sample) => <button key={sample.key} type="button" className="sample-button"
          data-sample={sample.key} aria-pressed={selectedSample === sample.key} disabled={Boolean(busy)} onClick={() => loadSample(sample.key)}>
          {sample.label}
        </button>)}
      </div>
    </div>
    <div className="code-editor">
      <div className="editor-topbar"><label htmlFor="catalogue-input" id="file-label"><Icon name="document" />{filename}</label><span>JSON</span></div>
      <div className="editor-body">
        <pre ref={gutterRef} id="line-numbers" className="line-numbers" aria-hidden="true">{lineNumbers}</pre>
        <textarea ref={inputRef} id="catalogue-input" aria-label="Catalogue JSON" aria-describedby="editor-hint input-size"
          value={text} onChange={(event) => updateText(event.target.value)} onKeyDown={handleKeyDown}
          onScroll={(event) => { if (gutterRef.current) gutterRef.current.scrollTop = event.currentTarget.scrollTop; }}
          readOnly={Boolean(busy)} spellCheck={false} autoCapitalize="off" autoComplete="off" wrap="off"
          placeholder={'[\n  { "sku": "POT-001", "name": "Clay cup", "price": 250,\n    "stock": 10, "category": "pottery" }\n]'} />
      </div>
      <div className="editor-bottom">
        <span id="input-size" className={bytes > MAX_BYTES ? 'size-exceeded' : ''}>{bytes.toLocaleString()} bytes <span className="editor-divider">·</span> {lines.toLocaleString()} lines</span>
        <span>UTF-8 <span className="editor-divider">·</span> Max 1 MiB</span>
      </div>
    </div>
    <div className="editor-actions">
      <p id="editor-hint">Paste JSON or upload a file.<span className="shortcut-hint"><kbd>⌘</kbd> / <kbd>Ctrl</kbd> + <kbd>Enter</kbd> to check</span></p>
      <div className="action-buttons">
        <button id="clear-button" type="button" className="button button-quiet" disabled={Boolean(busy)} onClick={handleClear}>Clear</button>
        <button id="validate-button" type="button" className="button button-primary" disabled={Boolean(busy)} onClick={validate}>
          {busy ? <><span className="spinner" aria-hidden="true" />{busy === 'reading' ? 'Reading file…' : 'Validating…'}</> : <>Validate catalogue<Icon name="arrow" /></>}
        </button>
      </div>
    </div>
    <div className="notice-space" aria-live="polite" aria-atomic="true">
      {notice && <p id="notice" className={`notice ${notice.kind === 'error' ? 'danger' : ''}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
        <Icon name={notice.kind === 'error' ? 'alert' : 'check'} />{notice.message}
      </p>}
    </div>
  </section>;
}
