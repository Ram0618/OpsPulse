import Health from '../../components/Health.jsx';
import { stamp, percent, milliseconds } from '../../utils/observations.js';
export default function ServiceCard({ service, busy, mutate, onDetails, onEdit, onDelete }) {
  return (
    <article className="panel">
      <div className="section-head">
        <h3>{service.name}</h3>
        <Health check={service.latest} />
      </div>
      <p className="endpoint">{service.url}</p>
      <dl className="facts">
        {[
          ['Last HTTP status', service.latest?.httpStatus ?? 'None'],
          ['24h uptime', percent(service.uptime)],
          [
            service.latest?.healthy === true ? 'Successful response' : 'Check duration',
            milliseconds(service.latest?.latencyMs),
          ],
          ['Last checked', stamp(service.latest?.checkedAt)],
          ['Next check', stamp(service.nextDue)],
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {service.latest && service.latest.healthy !== true && (
        <p>{service.latest.failureReason || 'No recorded reason'}</p>
      )}
      <p>Every {service.intervalSeconds} seconds</p>
      <div className="actions">
        <button
          disabled={busy}
          onClick={() => mutate('/services/' + service._id + '/checks', 'POST')}
        >
          Check now
        </button>
        <button className="secondary" disabled={busy} onClick={() => onDetails(service._id)}>
          Details
        </button>
        <button className="secondary" disabled={busy} onClick={onEdit}>
          Edit
        </button>
        <button className="secondary" disabled={busy} onClick={onDelete}>
          Delete
        </button>
      </div>
    </article>
  );
}
