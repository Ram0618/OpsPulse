import ErrorNotice from '../components/ErrorNotice.jsx';
import { useState } from 'react';
import ServiceForm from '../features/services/ServiceForm.jsx';
import ServiceCard from '../features/services/ServiceCard.jsx';
import ServiceDialog from '../components/ServiceDialog.jsx';
import { healthLabel, healthStates } from '../utils/observations.js';
export default function Services({ services, mutate, busy, onDetails }) {
  const [action, setAction] = useState(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const visible = services.filter((service) => {
    const health = healthLabel(service.latest);
    return (
      (!status || status === health) &&
      (service.name + ' ' + service.url).toLowerCase().includes(search.trim().toLowerCase())
    );
  });
  function close() {
    setAction(null);
    setError('');
  }
  return (
    <section>
      <h2>Services</h2>
      <div className="columns">
        <ServiceForm mutate={mutate} busy={busy} />
        <div>
          {!!services.length && (
            <div className="filters">
              <label>
                Find service
                <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <label>
                Health
                <select value={status} onChange={(e) => setStatus(e.target.value)}>
                  <option value="">All</option>
                  {healthStates.map((state) => (
                    <option key={state}>{state}</option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {!services.length && <p>No services yet. Add a service to start monitoring.</p>}
          {!!services.length && !visible.length && <p>No services match these filters.</p>}
          {visible.map((service) => (
            <ServiceCard
              key={service._id}
              service={service}
              busy={busy}
              mutate={mutate}
              onDetails={onDetails}
              onEdit={() => setAction({ type: 'edit', service })}
              onDelete={() => setAction({ type: 'delete', service })}
            />
          ))}
        </div>
      </div>
      {action && (
        <ServiceDialog
          busy={busy}
          title={action.type === 'edit' ? 'Edit service' : 'Delete service'}
          onClose={close}
        >
          {action.type === 'edit' ? (
            <ServiceForm service={action.service} mutate={mutate} busy={busy} onClose={close} />
          ) : (
            <>
              <p>
                Delete <strong>{action.service.name}</strong> and its check and incident history?
              </p>
              <ErrorNotice message={error} />
              <div className="actions">
                <button autoFocus className="secondary" disabled={busy} onClick={close}>
                  Keep service
                </button>
                <button
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await mutate('/services/' + action.service._id, 'DELETE', undefined, setError)
                    )
                      close();
                  }}
                >
                  {busy ? 'Deleting…' : 'Confirm deletion'}
                </button>
              </div>
            </>
          )}
        </ServiceDialog>
      )}
    </section>
  );
}
