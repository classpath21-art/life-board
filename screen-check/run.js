// 화면 시험을 돌린다. 사용법: node screen-check/run.js [이름 일부] [--shots 폴더]
// 크로미움을 다루는 playwright가 있어야 한다. 앱에는 필요 없으므로 저장소에 넣지 않는다.

import { mkdirSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { openApp } from './app.js';

const SCREENS = [
  { width: 360, height: 740, scheme: 'light' },
  { width: 412, height: 915, scheme: 'dark' },
  { width: 1024, height: 768, scheme: 'light' },
];
const LIMIT_MS = 50000;

const { values: { shots }, positionals: [only = ''] } = parseArgs({ allowPositionals: true, options: { shots: { type: 'string' } } });
if (shots) mkdirSync(shots, { recursive: true });

let chromium;
try {
  ({ chromium } = createRequire(import.meta.url)('playwright'));
} catch {
  console.error('playwright가 없어 화면 시험을 돌리지 못했습니다. 방법은 screen-check/README.md에 있습니다.');
  process.exit(2);
}

const names = readdirSync(new URL('checks/', import.meta.url)).map((file) => file.replace('.js', '')).filter((name) => name.includes(only));
if (names.length === 0) {
  console.error(`"${only}"에 맞는 시험이 없습니다.`);
  process.exit(2);
}
const jobs = [];
for (const name of names) {
  const { default: check } = await import(`./checks/${name}.js`);
  for (const screen of SCREENS) jobs.push({ name, check, screen });
}

const browser = await chromium.launch({ env: { ...process.env, LANGUAGE: 'ko', LC_ALL: 'C.UTF-8' } }); // 날짜 칸이 2026. 12. 27.처럼 나오고, 내려받는 파일의 한글 이름이 깨지지 않게 한다.
let failed = 0;

async function run({ name, check, screen }) {
  const opened = [];
  let timer;
  const open = async (options) => {
    const app = await openApp(browser, { ...screen, name, shots }, options);
    opened.push(app);
    return app;
  };
  const label = `${name} ${screen.width} ${screen.scheme}`;
  try {
    await Promise.race([
      check(open, screen),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('시간이 너무 오래 걸립니다.')), LIMIT_MS); }),
    ]);
    for (const app of opened) app.finish();
    console.log(`통과 ${label}`);
  } catch (error) {
    failed += 1;
    console.error(`실패 ${label}\n${error.stack}\n`);
  } finally {
    clearTimeout(timer);
    await Promise.all(opened.map((app) => app.close().catch(() => {})));
  }
}

const total = jobs.length;
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
  while (jobs.length > 0) await run(jobs.shift());
}));
await browser.close();
console.log(`화면 시험 ${total}개 가운데 ${total - failed}개 통과, ${failed}개 실패`);
process.exitCode = failed > 0 ? 1 : 0;
