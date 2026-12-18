import { useCallback, useEffect, useRef, useState } from 'react';
import validSample from '../../samples/valid.json?raw';
import syntaxErrorSample from '../../samples/syntax-error.json?raw';
import fiveViolationsSample from '../../samples/five-violations.json?raw';
import { MAX_BYTES, byteLength, downloadCleanJSON, requestValidation } from '../client/catalogue-api.js';

// ?raw deliberately imports the malformed JSON fixture as editable text.
export const SAMPLE_OPTIONS = [
  { key: 'valid', label: 'Valid catalogue', filename: 'valid.json', text: validSample },
  { key: 'syntax-error', label: 'Syntax error', filename: 'syntax-error.json', text: syntaxErrorSample },
  { key: 'five-violations', label: 'Five rule violations', filename: 'five-violations.json', text: fiveViolationsSample },
];

export default function useCatalogue() {
  const [text, setText] = useState(validSample);
  const [filename, setFilename] = useState('valid.json');
  const [selectedSample, setSelectedSample] = useState('valid');
  const [report, setReport] = useState(null);
  const [requestError, setRequestError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(null);
  const [editorResetKey, setEditorResetKey] = useState(0);
  const generation = useRef(0);
  const activeController = useRef(null);
  const busyRef = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      generation.current += 1;
      activeController.current?.abort();
    };
  }, []);

  const changeBusy = useCallback((value) => {
    busyRef.current = value;
    setBusy(value);
  }, []);

  // Every changed input invalidates both the visible report and its export.
  const invalidate = useCallback(() => {
    generation.current += 1;
    activeController.current?.abort();
    activeController.current = null;
    setReport(null);
    setRequestError(null);
    setNotice(null);
    changeBusy(null);
    return generation.current;
  }, [changeBusy]);

  const assignSource = useCallback((value, sourceName, sampleKey = null) => {
    setText(value);
    setFilename(sourceName);
    setSelectedSample(sampleKey);
    setEditorResetKey((key) => key + 1);
  }, []);

  const updateText = useCallback((value) => {
    invalidate();
    setText(value);
    setFilename('catalogue.json · edited');
    setSelectedSample(null);
  }, [invalidate]);

  const loadSample = useCallback((key) => {
    if (busyRef.current) return;
    const sample = SAMPLE_OPTIONS.find((item) => item.key === key);
    if (!sample) return;
    invalidate();
    assignSource(sample.text, sample.filename, sample.key);
  }, [assignSource, invalidate]);

  const clear = useCallback(() => {
    if (busyRef.current) return;
    invalidate();
    assignSource('', 'catalogue.json');
  }, [assignSource, invalidate]);

  const uploadFile = useCallback(async (file) => {
    if (!file || busyRef.current) return;
    const version = invalidate();
    changeBusy('reading');
    try {
      if (file.size > MAX_BYTES) throw new Error('Choose a JSON file of 1 MiB or less.');
      const value = await file.text();
      if (!mounted.current || version !== generation.current) return;
      if (byteLength(value) > MAX_BYTES) throw new Error('This catalogue is larger than 1 MiB. Split it into smaller files and try again.');
      assignSource(value, file.name);
      setNotice({ message: 'File loaded. Select Validate catalogue to check it.', kind: 'success' });
    } catch (error) {
      if (mounted.current && version === generation.current) {
        setNotice({ message: error.message || 'The file could not be read. Please try again.', kind: 'error' });
      }
    } finally {
      if (mounted.current && version === generation.current) changeBusy(null);
    }
  }, [assignSource, changeBusy, invalidate]);

  const validate = useCallback(async () => {
    if (busyRef.current) return;
    const version = invalidate();
    const controller = new AbortController();
    activeController.current = controller;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, 15_000);
    changeBusy('validating');

    try {
      if (byteLength(text) > MAX_BYTES) {
        throw new Error('This catalogue is larger than 1 MiB. Split it into smaller files and try again.');
      }
      const nextReport = await requestValidation(text, controller.signal);
      if (mounted.current && version === generation.current) setReport(nextReport);
    } catch (error) {
      if (!mounted.current || version !== generation.current) return;
      const message = timedOut
        ? 'The server took too long. Check that it is running, then try again.'
        : error.name === 'AbortError' ? 'The request was interrupted. Please try again.'
          : error instanceof TypeError ? 'Cannot reach the server. Start the app with npm run dev or npm start, then reload this page.'
            : error.message || 'Validation could not finish. Please try again.';
      setRequestError(message);
    } finally {
      // Always restore the controls; never let an older request unlock a newer one.
      window.clearTimeout(timeout);
      if (activeController.current === controller) activeController.current = null;
      if (mounted.current && version === generation.current) changeBusy(null);
    }
  }, [changeBusy, invalidate, text]);

  const download = useCallback(() => {
    if (busyRef.current || !report?.validProducts.length) return;
    try {
      downloadCleanJSON(report.validProducts);
      const count = report.validProducts.length;
      setNotice({ message: `Clean JSON prepared: ${count} valid product${count === 1 ? '' : 's'}.`, kind: 'success' });
    } catch (error) {
      setNotice({ message: `Download failed: ${error.message}`, kind: 'error' });
    }
  }, [report]);

  return { text, filename, selectedSample, report, requestError, notice, busy, editorResetKey,
    updateText, loadSample, clear, uploadFile, validate, download };
}
