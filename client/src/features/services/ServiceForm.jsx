import ErrorNotice from '../../components/ErrorNotice.jsx';
import FormField from '../../components/FormField.jsx';
import { useRef, useState } from 'react';
export default function ServiceForm({ service, mutate, busy, onClose }) {
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  async function save(event) {
    event.preventDefault();
    if (submitting.current) return;
    const form = event.currentTarget;
    const fields = Object.fromEntries(new FormData(form));
    fields.intervalSeconds = Number(fields.intervalSeconds);
    fields.name = fields.name.trim();
    fields.url = fields.url.trim();
    let url;
    try {
      url = new URL(fields.url);
    } catch {
      return setError('Enter a complete HTTP or HTTPS URL.');
    }
    if (!fields.name) return setError('Enter a service name.');
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) {
      return setError('Enter an HTTP or HTTPS URL without embedded credentials.');
    }
    if (service) {
      for (const key of Object.keys(fields)) if (fields[key] === service[key]) delete fields[key];
      if (!Object.keys(fields).length) return onClose();
    }
    setError('');
    submitting.current = true;
    setSaving(true);
    const saved = await mutate(
      service ? '/services/' + service._id : '/services',
      service ? 'PATCH' : 'POST',
      fields,
      setError,
    );
    setSaving(false);
    submitting.current = false;
    if (saved) {
      if (service) onClose();
      else form.reset();
    }
  }
  return (
    <form onSubmit={save} className={service ? undefined : 'panel'}>
      {!service && <h3>Add service</h3>}
      <FormField label="Name" name="name" required maxLength="120" defaultValue={service?.name} />
      <FormField
        label="Service URL"
        name="url"
        type="url"
        maxLength="2048"
        placeholder="https://example.com/health"
        required
        defaultValue={service?.url}
      />
      <FormField
        label="Interval in seconds"
        name="intervalSeconds"
        type="number"
        min="60"
        max="86400"
        required
        defaultValue={service?.intervalSeconds || 60}
      />
      <ErrorNotice message={error} />
      <div className="actions">
        <button disabled={busy}>
          {saving ? 'Saving…' : service ? 'Save changes' : 'Save service'}
        </button>
        {service && (
          <button type="button" disabled={busy} className="secondary" onClick={onClose}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}
