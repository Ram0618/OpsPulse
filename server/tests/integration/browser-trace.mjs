export async function traceBrowser(endpoint, events) {
  const socket = new WebSocket(endpoint);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(Error('DevTools connection failed'));
  });
  let sequence = 0;
  const pending = new Map();
  function send(method, params = {}, sessionId) {
    const id = ++sequence;
    const reply = Promise.withResolvers();
    pending.set(id, reply);
    socket.send(JSON.stringify({ id, method, params, sessionId }));
    return reply.promise;
  }
  socket.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (pending.has(msg.id)) {
      const reply = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reply.reject(Error(msg.error.message));
      else reply.resolve(msg.result);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      events.push(
        msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text,
      );
    } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      events.push(msg.params.args.map((arg) => arg.value || arg.description).join(' '));
    } else if (msg.method === 'Network.loadingFailed' || msg.method === 'Target.targetCrashed') {
      events.push([msg.method, msg.params]);
    }
  };
  const { targetInfos } = await send('Target.getTargets');
  const target = targetInfos.find((info) => info.type === 'page');
  const { sessionId } = await send('Target.attachToTarget', {
    targetId: target.targetId,
    flatten: true,
  });
  await Promise.all(
    ['Runtime.enable', 'Network.enable', 'Page.enable'].map((method) =>
      send(method, {}, sessionId),
    ),
  );
  events.push('attached to renderer');
  return async () => {
    const escape = { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 };
    await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...escape }, sessionId);
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...escape }, sessionId);
  };
}
