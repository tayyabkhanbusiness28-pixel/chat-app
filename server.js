import fs from 'node:fs';
import { createServer } from 'node:http';
import next from 'next';
import { initSocketServer } from './src/socket/server.js';

if (fs.existsSync('.env.local')) {
  process.loadEnvFile('.env.local');
}

const isProd = process.argv.includes('--prod') || process.env.NODE_ENV === 'production';
if (isProd) {
  process.env.NODE_ENV = 'production';
}

const port = parseInt(process.env.PORT || '3000', 10);
const hostname = process.env.HOSTNAME || 'localhost';
const app = next({ dev: !isProd, hostname, port });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    handle(req, res);
  });

  initSocketServer(httpServer);

  httpServer.listen(port, () => {
    console.log(
      `> ChatWave ready on http://${hostname}:${port} [${isProd ? 'production' : 'development'}]`
    );
  });
});
