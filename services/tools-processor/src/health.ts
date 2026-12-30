import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { Logger } from './logger.js';

export interface HealthServer {
  port: number;
  url: string;
  close(): Promise<void>;
}

export async function startHealthServer(options: {
  host: string;
  port: number;
  getStatus: () => object;
  logger: Logger;
}): Promise<HealthServer> {
  let startedAtSec = Math.floor(Date.now() / 1000);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (req.method === 'GET' && (url.pathname === '/healthz' || url.pathname === '/readyz')) {
      startedAtSec = startedAtSec || Math.floor(Date.now() / 1000);
      const body = JSON.stringify({
        ok: true,
        service: 'nyrven-tools-processor',
        uptimeSec: Math.max(0, Math.floor(Date.now() / 1000) - startedAtSec),
        ...options.getStatus(),
      });
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(body);
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: 'Not found' }));
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => reject(error);
    server.once('error', onError);
    server.listen(options.port, options.host, () => {
      server.off('error', onError);
      resolve();
    });
  });

  const address = server.address() as AddressInfo | null;
  const port = typeof address === 'object' && address ? address.port : options.port;
  options.logger.info('health_server_started', { host: options.host, port });

  return {
    port,
    url: `http://${options.host}:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections?.();
      }),
  };
}
