// 브라우저에서 앱을 열고 다루는 도우미. 시험마다 새로 연다.

import assert from 'node:assert/strict';
import { join } from 'node:path';
import { NOW } from './data.js';
import { layoutProblems } from './layout.js';
import { startServer } from './server.js';

const squeeze = (text) => text.replace(/\s+/g, ' ').trim();

// 사람은 화면이 바뀐 것을 보고 누른다. 앱이 빠르게 두 번 누른 것으로 보지 않도록 누르기 전에 시계를 조금 돌린다.
// 빠르게 두 번 누르는 시험은 page.mouse나 page.touchscreen으로 직접 누른다.
function clickLikePerson(page) {
  const locator = Object.getPrototypeOf(page.locator('html'));
  if (locator.likePerson) return;
  locator.likePerson = true;
  for (const name of ['click', 'check']) {
    const original = locator[name];
    locator[name] = async function pressed(...options) {
      await this.page().clock.runFor(500);
      return original.apply(this, options);
    };
  }
}

/**
 * data는 저장해 둘 데이터(null이면 처음 연 앱), init은 앱보다 먼저 브라우저에서 돌릴 함수,
 * offline이면 서비스 워커를 켠다. shots가 있으면 그 폴더에 화면을 남긴다.
 */
export async function openApp(browser, { width, height, scheme, name, shots }, { data = null, now = NOW, offline = false, init = null } = {}) {
  const server = await startServer();
  const context = await browser.newContext({
    viewport: { width, height }, colorScheme: scheme, locale: 'ko-KR', timezoneId: 'Asia/Seoul',
    serviceWorkers: offline ? 'allow' : 'block', hasTouch: true, acceptDownloads: true, deviceScaleFactor: shots ? 2 : 1,
  });
  const errors = [];
  const outside = [];
  const watch = (page) => {
    page.setDefaultTimeout(6000);
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  };
  context.on('page', watch);
  context.on('request', (request) => {
    if (!request.url().startsWith(server.url) && !request.url().startsWith('blob:')) outside.push(request.url());
  });
  const page = await context.newPage();
  await page.clock.install({ time: new Date(now) });
  clickLikePerson(page);
  if (init) await page.addInitScript(init);
  await page.goto(server.url);
  if (data) {
    await page.evaluate((text) => {
      localStorage.setItem('lifeboard:data', text);
      localStorage.setItem('lifeboard:last-backup', '2026-12-26');
    }, JSON.stringify(data));
    await page.reload();
  }

  const app = {
    page, context, server, errors, outside,
    main: page.locator('main'),
    dialog: page.locator('dialog'),
    toast: page.locator('#toast'),
    button: (label) => page.locator('main').getByRole('button', { name: label }),
    menu: (label) => page.locator('.nav').getByRole('button', { name: label }).click(),
    /** 전체를 열고 접힌 묶음을 모두 펼친다. 안의 줄을 바로 누를 수 있다. */
    async openAll() {
      await app.menu('전체');
      const closed = page.locator('.settings .fold-button[aria-expanded="false"]');
      while (await closed.count() > 0) await closed.first().click();
    },
    /** 입력 화면이나 창의 더 적기를 펼친다. */
    openMore: (root = page.locator('main')) => root.locator('.more-toggle').click(),
    /** 오른쪽 아래에 떠 있는 등록 버튼. */
    add: () => page.locator('#add').click(),
    title: () => page.locator('h1').innerText(),
    text: async (locator = page.locator('main')) => squeeze(await locator.innerText()),
    stored: () => page.evaluate(() => JSON.parse(localStorage.getItem('lifeboard:data'))),
    /** 등록·수정 화면의 저장 버튼. */
    submit: () => page.locator('main form button[type=submit]').click(),
    async has(expected, locator) {
      const text = await app.text(locator);
      assert.ok(text.includes(expected), `"${expected}"가 없습니다: ${text.slice(0, 700)}`);
    },
    async hasNot(unexpected, locator) {
      assert.ok(!(await app.text(locator)).includes(unexpected), `"${unexpected}"가 있습니다`);
    },
    async toasted(message) {
      await app.toast.filter({ hasText: message }).waitFor();
    },
    async undo() {
      await app.toast.getByRole('button', { name: '실행 취소' }).click();
    },
    /** 앱은 빠르게 두 번 누른 것을 한 번으로 친다. 이어서 다른 완료를 누르기 전에 시계를 조금 돌린다. */
    settle: () => page.clock.runFor(1000),
    /** 지금 화면의 글자와 버튼 크기, 대비, 넘침을 본다. label은 알림과 화면 파일의 이름이다. */
    async look(label) {
      await page.evaluate(() => document.fonts.ready);
      if (shots) await page.screenshot({ path: join(shots, `${name}-${width}-${scheme}-${label}.png`) });
      assert.deepEqual(await page.evaluate(layoutProblems), [], `${label} 화면`);
    },
    async close() {
      await context.close();
      await server.close();
    },
    /** 앱이 스스로 낸 오류와 밖으로 나간 요청이 없어야 한다. */
    finish() {
      assert.deepEqual(errors, [], '브라우저 오류');
      assert.deepEqual(outside, [], '밖으로 나간 요청');
    },
  };
  return app;
}
