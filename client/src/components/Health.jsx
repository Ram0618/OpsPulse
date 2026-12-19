import { healthLabel } from '../utils/observations.js';
export default function Health({ check }) {
  const state = healthLabel(check);
  return <span className={'badge ' + state.toLowerCase()}>{state}</span>;
}
