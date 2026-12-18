import { useCallback, useEffect, useState } from 'react';

function formatDate(value) {
  return new Date(value).toLocaleString();
}

export default function ValidationHistory({ refreshKey = 0 }) {
  const [runs, setRuns] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/history');
      if (!response.ok) throw new Error('Could not load saved validation history.');
      const data = await response.json();
      setRuns(data.runs);
      setError('');
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { refresh(); }, [refresh, refreshKey]);

  return <section className="history-panel" aria-labelledby="history-title">
    <div className="history-heading">
      <div><p className="eyebrow">SQLITE DATABASE</p><h2 id="history-title">Saved validation history</h2></div>
      <button className="history-refresh" type="button" onClick={refresh} disabled={loading}>Refresh</button>
    </div>
    <p className="history-description">Each validation is saved locally, so you can review previous results after restarting the app.</p>
    {error ? <p role="alert">{error}</p> : loading ? <p>Loading saved records…</p> : runs.length === 0
      ? <p>No saved validations yet. Validate a catalogue to create your first record.</p>
      : <div className="history-table-wrap"><table className="history-table">
        <thead><tr><th>ID</th><th>Date</th><th>Status</th><th>Products</th><th>Issues</th></tr></thead>
        <tbody>{runs.map((run) => <tr key={run.id}>
          <td>#{run.id}</td><td>{formatDate(run.createdAt)}</td><td><span className={`history-status ${run.status}`}>{run.status}</span></td>
          <td>{run.valid} valid / {run.invalid} invalid</td><td>{run.issues}</td>
        </tr>)}</tbody>
      </table></div>}
  </section>;
}
