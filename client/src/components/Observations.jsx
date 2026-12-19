import { stamp, milliseconds } from '../utils/observations.js';
import Health from './Health.jsx';
export default function Observations({ rows, showService = false }) {
  if (!rows?.length) return <p className="empty">No checks in this period.</p>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            <th>Checked at</th>
            {showService && <th>Service</th>}
            <th>Endpoint at check</th>
            <th>Result</th>
            <th>Successful response</th>
            <th>Check duration</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((check, i) => (
            <tr key={check._id || i}>
              <td>{stamp(check.checkedAt)}</td>
              {showService && <td>{check.service?.name || 'Unknown service'}</td>}
              <td>{check.url || 'URL not recorded'}</td>
              <td>
                <Health check={check} />{' '}
                {check.failureReason ||
                  (check.httpStatus != null
                    ? 'HTTP ' + check.httpStatus
                    : 'No recorded status or reason')}
              </td>
              <td>{milliseconds(check.healthy ? check.latencyMs : null)}</td>
              <td>{milliseconds(check.latencyMs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
