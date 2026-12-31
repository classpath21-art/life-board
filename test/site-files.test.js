// 배포 파일 점검: 오프라인 목록, 상대 경로, 외부 주소.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const filesIn = (directory) => readdirSync(new URL(directory, root), { recursive: true })
  .map((path) => `./${directory}${path.replaceAll('\\', '/')}`)
  .filter((path) => statSync(new URL(path, root)).isFile());

// 설명서(README.md)는 앱이 쓰지 않는다.
const appFiles = [...filesIn('js/').filter((file) => !file.endsWith('/README.md')), ...filesIn('css/'), ...filesIn('icons/'), './manifest.webmanifest'];

test('오프라인 목록에 앱 파일이 빠짐없이 있다', () => {
  const [, list] = read('sw.js').match(/const FILES = \[([^\]]*)\]/);
  const listed = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual([...listed].sort(), ['./', ...appFiles].sort());
});

test('글꼴은 고른 것만 받도록 따로 적고, 화면이 쓰는 파일과 같다', () => {
  const fonts = filesIn('fonts/').filter((file) => file.endsWith('.woff2')).sort();
  const namesIn = (text) => [...text.matchAll(/'(\.\/fonts\/[^']+)'/g)].map((match) => match[1]).sort();
  assert.deepEqual(namesIn(read('sw.js')), fonts);
  assert.deepEqual(namesIn(read('js/ui/letters.js')), fonts);
  assert.ok(fonts.reduce((sum, file) => sum + statSync(new URL(file, root)).size, 0) < 1024 * 1024, '글꼴이 모두 1MB를 넘지 않는다');
  assert.match(read('fonts/LICENSE.txt'), /SIL OPEN FONT LICENSE/);
});

test('앱 파일의 문법이 맞다', async () => {
  const broken = await Promise.all(appFiles.filter((file) => file.endsWith('.js')).map((file) => new Promise((resolve) => {
    const child = execFile(process.execPath, ['--check', '--input-type=module'], (error) => resolve(error ? file : null));
    child.stdin.end(read(file));
  })));
  assert.deepEqual(broken.filter(Boolean), []);
});

test('외부 주소를 쓰지 않는다', () => {
  const texts = ['./index.html', './sw.js', ...appFiles.filter((file) => !file.endsWith('.png'))];
  for (const file of texts) {
    // SVG 규격의 이름일 뿐 접속하는 주소가 아니다.
    const text = read(file)
      .replace('xmlns="http://www.w3.org/2000/svg"', '')
      .replace("createElementNS('http://www.w3.org/2000/svg'", '');
    assert.doesNotMatch(text, /https?:\/\/|["'(]\/\/\w|@import/, file);
  }
  const policy = read('index.html').match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(policy, /default-src 'none'/);
  assert.match(policy, /font-src 'self'/);
  assert.doesNotMatch(policy, /\*|https?:|unsafe|data:/);
});

test('manifest의 경로는 상대 경로이고 아이콘이 있다', () => {
  const manifest = JSON.parse(read('manifest.webmanifest'));
  for (const path of [manifest.start_url, manifest.scope, ...manifest.icons.map((icon) => icon.src)]) {
    assert.ok(path.startsWith('./'), path);
    assert.ok(existsSync(new URL(path, root)), path);
  }
});
