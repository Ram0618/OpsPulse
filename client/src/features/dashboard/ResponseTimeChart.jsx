import {
  ScatterChart,
  Scatter,
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { stamp, milliseconds } from '../../utils/observations.js';
export default function ResponseTimeChart({ samples }) {
  const responses = samples
    .filter((check) => check.healthy)
    .map((check) => ({
      ...check,
      time: new Date(check.checkedAt).getTime(),
    }));
  return responses.length ? (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart>
          <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="var(--edge)" />
          <XAxis
            type="number"
            dataKey="time"
            domain={['dataMin', 'dataMax']}
            tickFormatter={(v) =>
              new Date(v).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            }
            minTickGap={40}
          />
          <YAxis type="number" dataKey="latencyMs" unit=" ms" width={65} />
          <Tooltip
            content={({ active, payload }) => {
              const check = payload?.[0]?.payload;
              return active && check ? (
                <div className="chart-tip">
                  <strong>{check.service?.name || 'Unknown service'}</strong>
                  <div>{check.url || 'URL not recorded'}</div>
                  <div>{stamp(check.checkedAt)}</div>
                  <div>{milliseconds(check.latencyMs)}</div>
                </div>
              ) : null;
            }}
          />
          <Scatter data={responses} fill="var(--accent)" isAnimationActive={false} />
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <p className="empty">No successful responses in the latest samples.</p>
  );
}
