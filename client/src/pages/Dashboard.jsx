import ResponseTimeChart from '../features/dashboard/ResponseTimeChart.jsx';
import Health from '../components/Health.jsx';
import Observations from '../components/Observations.jsx';
import { stamp, percent, milliseconds, healthLabel, healthStates } from '../utils/observations.js';

export default function Dashboard({ data, hours = 24, onHours, onDetails }) {
  const services = data.services || [];
  const samples = data.history || [];
  const metrics = [
    ['Services', data.serviceCount],
    ...healthStates.map((state) => [
      state,
      services.filter((s) => healthLabel(s.latest) === state).length,
    ]),
    ['Open incidents', data.openIncidents],
    ['Average successful response', milliseconds(data.averageMs)],
  ];
  return (
    <section>
      <div className="section-head">
        <h2>Dashboard</h2>
        <label className="period">
          Period
          <select value={hours} onChange={(e) => onHours(Number(e.target.value))}>
            <option value={1}>Last hour</option>
            <option value={24}>Last 24 hours</option>
            <option value={168}>Last 7 days</option>
          </select>
        </label>
      </div>
      <div className="metrics">
        {metrics.map(([label, value]) => (
          <div className="metric" key={label}>
            <h3>{label}</h3>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="overview">
        <section className="panel">
          <h3>Successful response time</h3>
          <ResponseTimeChart samples={samples} />
        </section>
        <section className="panel uptime">
          <h3>Observed uptime</h3>
          <strong>{percent(data.uptime)}</strong>
          {data.conclusiveChecks > 0 && (
            <>
              <meter aria-label="Observed uptime" min="0" max="100" value={data.uptime} />
              <p>
                {data.successfulChecks} of {data.conclusiveChecks} conclusive checks succeeded in
                the selected period.
              </p>
            </>
          )}
          {data.totalChecks === 0 && <p>No checks recorded in the selected period.</p>}
          {data.unknownChecks > 0 && (
            <p>Checks excluded from uptime (Unknown): {data.unknownChecks}</p>
          )}
        </section>
      </div>
      <section className="panel">
        <h3>Service health</h3>
        {services.length ? (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Latest status</th>
                  <th>Uptime</th>
                  <th>Last checked</th>
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s._id}>
                    <td>
                      <button className="link" onClick={() => onDetails(s._id)}>
                        {s.name}
                      </button>
                    </td>
                    <td>
                      <Health check={s.latest} />
                    </td>
                    <td>{percent(s.uptime)}</td>
                    <td>{stamp(s.latest?.checkedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>No monitored services.</p>
        )}
      </section>
      <section className="panel">
        <h3>Recent incidents</h3>
        {data.recent?.length ? (
          data.recent.map((r) => (
            <div className="activity" key={r._id}>
              <strong>{r.service?.name || 'Unknown service'}</strong>
              <span>{r.closureReason || (r.resolvedAt ? 'Resolved' : 'Open')}</span>
              <time>{stamp(r.openedAt)}</time>
            </div>
          ))
        ) : (
          <p>No recent incidents.</p>
        )}
      </section>
      <section className="panel">
        <h3>Recent checks</h3>
        <Observations showService rows={[...samples].reverse()} />
      </section>
    </section>
  );
}
