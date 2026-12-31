/* панель на своём компьютере. Слушает только 127.0.0.1, наружу ничего не отдаёт */
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import { join, normalize, sep } from 'node:path';
import { page, state } from './report.ts';

const body = async (req: IncomingMessage) => {
  let s = '';
  for await (const c of req) if ((s += c).length > 10_000) throw new Error('слишком длинно');
  return s ? JSON.parse(s) : {};
};
export const dashboard = (
  s: Parameters<typeof state>[0],
  port: number,
  act: (what: string, q: { id: number; why: string }) => void,
) =>
  new Promise<string>((ready, fail) => {
    const measures = join(s.config.home, 'measures');
    const server = createServer(async (req, res) => {
      const json = (code: number, v: unknown) => {
        res.writeHead(code, {
          'content-type': 'application/json; charset=utf-8',
          'cache-control': 'no-store',
        });
        res.end(JSON.stringify(v));
      };
      try {
        const host = req.headers.host ?? '',
          url = new URL(req.url ?? '/', `http://${host}`);
        /* чужая страница в браузере не должна управлять конвейером */
        if (!/^(127\.0\.0\.1|localhost):\d+$/.test(host))
          return json(403, { error: 'только с этого компьютера' });
        if (req.method === 'POST') {
          const from = req.headers.origin;
          if (req.headers['x-terra'] !== '1' || (from && new URL(from).host !== host))
            return json(403, { error: 'запрос не от панели' });
          act(url.pathname.replace('/api/', ''), await body(req));
          return json(200, { ok: true });
        }
        if (url.pathname === '/') {
          res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
            'content-security-policy':
              "default-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'",
          });
          return res.end(page(null));
        }
        if (url.pathname === '/api/state') return json(200, state(s));
        if (url.pathname.startsWith('/measures/')) {
          const f = normalize(join(measures, decodeURIComponent(url.pathname.slice(10))));
          if (
            !f.startsWith(measures + sep) ||
            !/\.(jpg|png)$/.test(f) ||
            !existsSync(f) ||
            !statSync(f).isFile()
          )
            return json(404, { error: 'нет такого снимка' });
          res.writeHead(200, {
            'content-type': f.endsWith('png') ? 'image/png' : 'image/jpeg',
            'cache-control': 'max-age=60',
          });
          return createReadStream(f).pipe(res);
        }
        json(404, { error: 'нет такой страницы' });
      } catch (e: any) {
        json(400, { error: e.message });
      }
    });
    server.on('error', fail);
    server.listen(port, '127.0.0.1', () => ready(`http://127.0.0.1:${port}`));
  });
