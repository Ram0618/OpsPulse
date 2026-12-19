import ErrorNotice from '../components/ErrorNotice.jsx';
import Sidebar from './Sidebar.jsx';
import { useMemo, useRef, useState } from 'react';
import { apiClient } from '../services/api.js';
import useWorkspaceData from '../hooks/useWorkspaceData.js';
import Dashboard from '../pages/Dashboard.jsx';
import Services from '../pages/Services.jsx';
import ServiceDetail from '../pages/ServiceDetail.jsx';
import Incidents from '../pages/Incidents.jsx';
export default function Workspace({ token, onLogout }) {
  const api = useMemo(() => apiClient(token, onLogout), [token, onLogout]);
  const [tab, setTab] = useState('dashboard');
  const [detail, setDetail] = useState(null);
  const [page, setPage] = useState(1);
  const [hours, setHours] = useState(24);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('opspulse.theme') || 'light');
  let path = '/' + tab;
  if (tab === 'incidents' && query) path += '?' + query;
  if (tab === 'dashboard' && hours !== 24) path += '?hours=' + hours;
  if (tab === 'services' && detail) path += '/' + detail + '/checks?page=' + page;
  const { data, error, reload } = useWorkspaceData(api, path, tab === 'dashboard');
  async function mutate(path, method, body, onError = setActionError) {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(true);
    setActionError('');
    setNotice(path.endsWith('/checks') ? 'Checking service…' : '');
    try {
      await api(path, { method, body });
      reload();
      setNotice(
        method === 'PATCH'
          ? 'Changes saved.'
          : method === 'DELETE'
            ? 'Service deleted.'
            : path.endsWith('/checks')
              ? 'Check completed.'
              : 'Service added.',
      );
      return true;
    } catch (err) {
      setNotice('');
      onError(err.message);
      return false;
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }
  function navigate(name, id = null) {
    setTab(name);
    setDetail(id);
    setPage(1);
    setNotice('');
    setActionError('');
  }
  return (
    <div className="shell" data-theme={theme}>
      <Sidebar
        tab={tab}
        busy={busy}
        navigate={navigate}
        theme={theme}
        setTheme={setTheme}
        onLogout={onLogout}
      />
      <main className="workspace">
        <header>
          <span>
            Workspace <b>/</b> {tab}
          </span>
          <button className="secondary" onClick={reload}>
            Refresh
          </button>
        </header>
        <ErrorNotice message={error}>
          <button className="secondary" onClick={reload}>
            Retry
          </button>
        </ErrorNotice>
        <ErrorNotice message={actionError} />
        {notice && (
          <p className="notice" role="status">
            {notice}
          </p>
        )}
        {!data && !error && <p role="status">Loading.</p>}
        {data && tab === 'dashboard' && (
          <Dashboard
            data={data}
            hours={hours}
            onHours={setHours}
            onDetails={(id) => navigate('services', id)}
          />
        )}
        {data &&
          tab === 'services' &&
          (detail ? (
            <>
              <button className="back" onClick={() => navigate('services')}>
                &larr; All services
              </button>
              <ServiceDetail data={data} busy={busy} mutate={mutate} onPage={setPage} />
            </>
          ) : (
            <Services
              services={data}
              busy={busy}
              mutate={mutate}
              onDetails={(id) => navigate('services', id)}
            />
          ))}
        {data && tab === 'incidents' && <Incidents data={data} query={query} onQuery={setQuery} />}
      </main>
    </div>
  );
}
