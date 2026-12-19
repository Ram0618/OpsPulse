import Pagination from '../components/Pagination.jsx';

function duration(start, end) {
  const seconds = Math.max(
    0,
    Math.floor(((end ? Date.parse(end) : Date.now()) - new Date(start).getTime()) / 1000),
  );
  if (seconds < 60) return seconds + ' s';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' min';
  return Math.floor(seconds / 3600) + ' h ' + Math.floor((seconds % 3600) / 60) + ' min';
}
export default function Incidents({ data, query, onQuery }) {
  function search(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    for (const [key, value] of new FormData(event.currentTarget)) if (value) params.set(key, value);
    onQuery(params.toString());
  }
  function page(number) {
    const params = new URLSearchParams(query);
    params.set('page', number);
    onQuery(params.toString());
  }
  const params = new URLSearchParams(query);
  return (
    <section>
      <h2>Incidents</h2>
      <form onSubmit={search} className="filters">
        <label>
          Service name
          <input name="search" defaultValue={params.get('search') || ''} />
        </label>
        <label>
          Status
          <select name="status" defaultValue={params.get('status') || ''}>
            <option value="">All</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
          </select>
        </label>
        <label>
          From
          <input type="date" name="from" defaultValue={params.get('from') || ''} />
        </label>
        <label>
          Through
          <input type="date" name="to" defaultValue={params.get('to') || ''} />
        </label>
        <button>Apply filters</button>
      </form>
      {data.items.length ? (
        <div className="panel">
          <table>
            <thead>
              <tr>
                <th>Service</th>
                <th>Status</th>
                <th>Opening failure</th>
                <th>Opened</th>
                <th>Resolved</th>
                <th>Duration</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((row) => (
                <tr key={row._id}>
                  <td>
                    {row.serviceName}
                    <div className="endpoint">{row.url || 'URL not recorded'}</div>
                  </td>
                  <td>
                    <span className={'badge ' + (row.resolvedAt ? 'operational' : 'unhealthy')}>
                      {row.closureReason || (row.resolvedAt ? 'Resolved' : 'Open')}
                    </span>
                  </td>
                  <td>{row.failureReason || 'No recorded reason'}</td>
                  <td>{new Date(row.openedAt).toLocaleString()}</td>
                  <td>{row.resolvedAt ? new Date(row.resolvedAt).toLocaleString() : 'Ongoing'}</td>
                  <td>{duration(row.openedAt, row.resolvedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>No incidents match these filters.</p>
      )}
      <Pagination page={data.page} hasMore={data.hasMore} onPage={page} />
    </section>
  );
}
