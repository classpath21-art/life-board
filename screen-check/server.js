// 앱을 GitHub Pages처럼 보여주는 작은 서버. 이 컴퓨터 안에서만 열린다.

import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const ROOT = new URL('../', import.meta.url);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

/** { url, patch, close }. patch에 '경로': (글자) => 글자를 넣으면 그 파일을 새 버전처럼 바꿔 보낸다. */
export async function startServer() {
  const patch = new Map();
  const server = createServer(async (request, response) => {
    const path = new URL(request.url, 'http://localhost').pathname.replace(/^\/life-board\//, '') || 'index.html';
    try {
      if (path.includes('..')) throw new Error('앱 밖의 경로');
      let body = await readFile(new URL(path, ROOT));
      if (patch.has(path)) body = patch.get(path)(body.toString());
      response.writeHead(200, { 'Content-Type': `${TYPES[extname(path)] ?? 'text/plain'}; charset=utf-8`, 'Cache-Control': 'max-age=600' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  return {
    // 지문(WebAuthn)은 숫자 주소에서 쓸 수 없어 이름으로 연다.
    url: `http://localhost:${server.address().port}/life-board/`,
    patch,
    close: () => new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    }),
  };
}
