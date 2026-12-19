import Pagination from '../components/Pagination.jsx';
import { stamp } from '../utils/observations.js';
import Observations from '../components/Observations.jsx';
export default function ServiceDetail({ data, onPage, busy, mutate }) {
  const { service, items, page, hasMore } = data;
  return (
    <section>
      <h2>{service.name}</h2>
      <p className="endpoint">{service.url}</p>
      <div className="panel actions">
        <span>Every {service.intervalSeconds} seconds</span>
        <span>Next check {stamp(service.nextDue)}</span>
        <button
          disabled={busy}
          onClick={() => mutate('/services/' + service._id + '/checks', 'POST')}
        >
          Check now
        </button>
      </div>
      <section className="panel">
        <h3>Check history</h3>
        <Observations rows={items} />
        <Pagination page={page} hasMore={hasMore} onPage={onPage} showPage />
      </section>
    </section>
  );
}
