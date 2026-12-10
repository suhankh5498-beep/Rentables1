import app from '../server/app.js';

export default function handler(req, res) {
  const rawUrl = req.url || '/';
  const [rawPath, query = ''] = rawUrl.split('?');
  let normalizedPath = rawPath;

  if (!normalizedPath.startsWith('/api')) {
    normalizedPath = '/api' + (normalizedPath.startsWith('/') ? normalizedPath : `/${normalizedPath}`);
  }
  normalizedPath = normalizedPath.replace(/^\/api\/api(\/|$)/, '/api$1');

  req.url = query ? `${normalizedPath}?${query}` : normalizedPath;
  return app(req, res);
}
