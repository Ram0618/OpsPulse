(async function journey() {
  async function wait(find, description) {
    await fetch('/stage', { method: 'POST', body: description });
    for (let i = 0; i < 100; i++) {
      const result = find();
      if (result) return result;
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    throw Error(
      'Timed out waiting for ' +
        description +
        '. Visible UI: ' +
        document.querySelector('main')?.textContent,
    );
  }
  const click = async (label) =>
    (
      await wait(
        () =>
          [...document.querySelectorAll('button')].find(
            (b) => b.textContent === label && !b.disabled,
          ),
        label,
      )
    ).click();
  const fill = (name, value) => {
    const root = document.querySelector('dialog[open]') || document;
    root.querySelector('[name="' + name + '"]').value = value;
  };
  const heading = (label) =>
    wait(() => [...document.querySelectorAll('h2,h3')].some((h) => h.textContent === label), label);
  function change(input, value) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set.call(input, value);
    input.dispatchEvent(
      new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }),
    );
  }
  async function createAndEdit(native) {
    await click('Create account');
    await click('Register');
    if (!document.querySelector('[name=email]:invalid')) throw Error('Empty registration accepted');
    fill('email', 'journey@example.test');
    fill('password', 'fixture-passphrase');
    await click('Register');
    await heading('Dashboard');
    await click('Sign out');
    await heading('Sign in');
    fill('email', 'journey@example.test');
    fill('password', 'fixture-passphrase');
    await click('Sign in');
    await heading('Dashboard');
    await click('services');
    await heading('Add service');
    fill('name', 'Catalog');
    fill('url', 'https://example.test/status');
    await click('Save service');
    await heading('Catalog');
    change(document.querySelector('input[type=search]'), 'missing-service');
    await wait(
      () => document.body.textContent.includes('No services match these filters.'),
      'service search',
    );
    change(document.querySelector('input[type=search]'), 'Catalog');
    const health = document.querySelector('.filters select');
    change(health, 'Healthy');
    await wait(() => !document.querySelector('article'), 'service health filter');
    change(health, 'Pending');
    await heading('Catalog');
    change(health, '');
    await click('Check now');
    await wait(
      () => document.querySelector('article .badge')?.textContent === 'Unknown',
      'inconclusive manual check',
    );
    change(health, 'Unknown');
    await heading('Catalog');
    change(health, '');
    await click('dashboard');
    await wait(
      () => document.querySelector('.uptime')?.textContent.includes('No conclusive checks'),
      'unknown-only uptime',
    );
    await wait(
      () => document.querySelector('.uptime')?.textContent.includes('Unknown): 1'),
      'unknown count',
    );
    await click('incidents');
    await wait(
      () => document.body.textContent.includes('No incidents match'),
      'unknown opens no incident',
    );
    await click('services');
    await click('Check now');
    await wait(
      () => document.querySelector('article')?.textContent.includes('HTTP 503'),
      'first manual failure',
    );
    await click('Check now');
    await click('Details');
    await heading('Check history');
    await wait(
      () => document.querySelectorAll('tbody tr').length === 3,
      'one unknown and two failed checks',
    );
    await wait(
      () => document.querySelector('tbody')?.textContent.includes('HTTP 503'),
      'failed check reason',
    );
    await click('incidents');
    await wait(
      () => document.querySelector('tbody')?.textContent.includes('Open'),
      'open incident',
    );
    if (document.querySelectorAll('tbody tr').length !== 1) throw Error('Duplicate incident');
    fill('search', 'Catalog');
    fill('status', 'open');
    await click('Apply filters');
    await wait(
      () => document.querySelector('tbody')?.textContent.includes('HTTP 503'),
      'filtered opening failure',
    );
    await fetch('/tick', { method: 'POST' });
    await click('dashboard');
    await wait(
      () => document.body.textContent.includes('33.3%'),
      'scheduler recovery on dashboard',
    );
    await wait(
      () => document.body.textContent.includes('1 of 3 conclusive checks succeeded'),
      'observed uptime counts',
    );
    const period = document.querySelector('.period select');
    period.value = '168';
    period.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(() => document.querySelector('.period select')?.value === '168', 'weekly overview');
    await click('Refresh');
    if (!navigator.userAgent.includes('jsdom')) {
      const point = await wait(
        () => document.querySelector('.chart .recharts-scatter-symbol'),
        'plotted successful response',
      );
      point.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
      await wait(() => document.querySelector('.chart-tip'), 'response tooltip');
    }
    await click('Dark theme');
    await wait(() => document.querySelector('.shell[data-theme="dark"]'), 'dark theme');
    await click('Catalog');
    await heading('Check history');
    await click('incidents');
    await heading('Incidents');
    fill('status', 'resolved');
    await click('Apply filters');
    await wait(
      () =>
        document.querySelector('tbody')?.textContent.includes('Catalog') &&
        !document.querySelector('tbody').textContent.includes('Open'),
      'resolved incident',
    );
    await click('services');
    await click('Edit');
    await heading('Edit service');
    const edit = document.querySelector('dialog[open]');
    if (native && (!edit.matches(':modal') || !edit.contains(document.activeElement)))
      throw Error('Edit dialog did not take focus');
    if (
      edit.querySelector('[name=name]').value !== 'Catalog' ||
      edit.querySelector('[name=url]').value !== 'https://example.test/status' ||
      edit.querySelector('[name=intervalSeconds]').value !== '60'
    )
      throw Error('Incorrect edit defaults');
    fill('name', 'Discarded name');
    await click('Cancel');
    await heading('Catalog');
    await click('Edit');
    await heading('Edit service');
    if (native) await fetch('/press-escape', { method: 'POST' });
    else document.querySelector('dialog').dispatchEvent(new Event('cancel', { cancelable: true }));
    await wait(() => !document.querySelector('dialog'), 'cancel edit');
    await click('Edit');
    await heading('Edit service');
    fill('url', 'ftp://example.test');
    await click('Save changes');
    await wait(() => document.querySelector('dialog [role=alert]'), 'invalid URL feedback');
    fill('name', 'Updated catalog');
    fill('url', 'https://example.test/replacement');
    fill('intervalSeconds', '120');
    await click('Save changes');
    await heading('Updated catalog');
    await wait(
      () => document.querySelector('article .badge')?.textContent === 'Pending',
      'new URL pending',
    );
  }

  try {
    const native = !navigator.userAgent.includes('jsdom');
    if (!sessionStorage.getItem('journey:reload')) {
      await createAndEdit(native);
      if (native) {
        sessionStorage.setItem('journey:reload', '1');
        location.reload();
        return;
      }
    }
    if (sessionStorage.getItem('journey:reload')) {
      await heading('Dashboard');
      await click('services');
    }
    await heading('Updated catalog');
    const card = document.querySelector('article');
    if (
      !card.textContent.includes('https://example.test/replacement') ||
      !card.textContent.includes('Every 120 seconds')
    )
      throw Error('Edited fields missing');
    await click('Details');
    await heading('Check history');
    await wait(
      () => document.querySelector('tbody')?.textContent.includes('https://example.test/status'),
      'original URL in history',
    );
    await click('← All services');
    await click('Delete');
    await click('Keep service');
    await heading('Updated catalog');
    await click('Delete');
    await click('Confirm deletion');
    await wait(() => document.body.textContent.includes('No services yet'), 'empty service list');
    await click('Sign out');
    await heading('Sign in');
    await report({ success: true });
  } catch (err) {
    await report({ error: err.message });
  }
  function report(body) {
    return fetch('/result', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }
})();
