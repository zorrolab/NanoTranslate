const post = (path, data, timeout = 9000) =>
  fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(timeout),
  });

// A restart invalidates the worker URL. Retrying that session cannot reconnect it.
class SessionExpired extends Error {}

function checkResponse(response) {
  if ([403, 404].includes(response.status)) throw new SessionExpired();
  if (!response.ok) throw Error();
}

export { post, checkResponse, SessionExpired };
