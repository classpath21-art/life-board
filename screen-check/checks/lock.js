// 앱 잠금: 켜기, 새로 열 때와 돌아올 때 잠그기, 틀렸을 때, 복구 번호, 초기화, 지문.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const PIN = '135790';
const NEXT = '246802';

// 앱을 벗어났다가 돌아온 것처럼 한다.
const setHidden = (page, hidden) => page.evaluate((value) => {
  Object.defineProperty(document, 'hidden', { value, configurable: true });
  document.dispatchEvent(new Event('visibilitychange'));
}, hidden);
async function goAway(page, ms) {
  await setHidden(page, true);
  await page.clock.fastForward(ms);
  await setHidden(page, false);
}

// 앱 아이콘은 제목 위의 가운데에 크게 있고, 마지막 버튼까지 한 화면에 들어간다.
async function iconAbove(page) {
  const box = (selector) => page.locator(`dialog.lock ${selector}`).boundingBox();
  const [image, title, last] = [await box('h1 .app-icon'), await box('h1 span'), await box('.lock-body > button:last-child')];
  assert.equal(Math.round(image.width), 72);
  assert.ok(title.y - image.y - image.height >= 16);
  assert.ok(Math.abs(image.x + image.width / 2 - page.viewportSize().width / 2) <= 1);
  assert.ok(last.y + last.height <= page.viewportSize().height);
  // 글자를 가장 크게 해도 마지막 버튼까지 보인다. 넓지만 낮은 화면에서는 밀어서 본다.
  if (page.viewportSize().width > 480) return;
  const size = (value) => page.evaluate((name) => { document.documentElement.dataset.size = name; }, value);
  await size('largest');
  const big = await box('.lock-body > button:last-child');
  await size('normal');
  assert.ok(big.y + big.height <= page.viewportSize().height, `큰 글자에서 잘립니다: ${big.y + big.height}`);
}

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const lock = page.locator('dialog.lock');
  const top = page.locator('dialog').last();
  const press = async (pin, area = top) => { for (const digit of pin) await area.getByRole('button', { name: digit, exact: true }).click(); };
  const opened = () => lock.waitFor({ state: 'detached' });
  const lockKey = () => page.evaluate(() => localStorage.getItem('lifeboard:lock'));

  // 켜기. 쉬운 숫자와 서로 다른 숫자는 다시 묻는다.
  await app.menu('전체');
  await button(/^앱 잠금/).click();
  await app.look('1-off');
  await button('앱 잠금 켜기').click();
  await app.look('1-confirm');
  await top.getByRole('button', { name: '숫자 정하기' }).click();
  await press('123456');
  await top.getByText('맞히기 쉽습니다').waitFor();
  await press(PIN);
  await top.getByText('한 번 더').waitFor();
  await press(NEXT);
  await top.getByText('두 숫자가 다릅니다').waitFor();
  assert.equal(await lockKey(), null);
  await press(PIN);
  await top.getByText('한 번 더').waitFor();
  await app.look('1-again');
  await press(PIN);
  const codeText = top.locator('.recovery-code');
  await codeText.waitFor();
  assert.match(await codeText.innerText(), /^\d{4} \d{4}$/);
  await app.look('1-code');
  // 번호를 적었다고 누르기 전에 닫으면 켜지지 않는다.
  assert.equal(await lockKey(), null);
  await top.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await lockKey(), null);
  await button('앱 잠금 켜기').click();
  await top.getByRole('button', { name: '숫자 정하기' }).click();
  await press(PIN);
  await top.getByText('한 번 더').waitFor();
  await press(PIN);
  await codeText.waitFor();
  const code = await codeText.innerText();
  await top.getByRole('button', { name: '종이에 적었습니다' }).click();
  await app.toasted('앱 잠금을 켰습니다');
  await app.look('1-on');
  // 새 복구 번호를 보다가 닫으면 예전 번호가 그대로이다.
  const beforeCode = await lockKey();
  await button(/^복구 번호/).click();
  await press(PIN);
  await codeText.waitFor();
  await top.getByRole('button', { name: '닫기' }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });
  assert.equal(await lockKey(), beforeCode);

  // 1분 안에 돌아오면 그대로이고, 지나면 잠긴다. 벗어나는 순간 내용을 가린다.
  await goAway(page, 30000);
  assert.equal(await lock.count(), 0);
  await setHidden(page, true);
  assert.equal(await page.locator('main').isVisible(), false);
  await setHidden(page, false);
  assert.equal(await page.locator('main').isVisible(), true);

  // 쓰던 창은 가려졌다가 그대로 남는다. 뒤로 가기로는 닫히지 않는다.
  await button(/^숫자 바꾸기/).click();
  await page.getByText('먼저 확인할게요').waitFor();
  await goAway(page, 61000);
  await lock.waitFor();
  assert.equal(await page.locator('main').isVisible(), false);
  assert.equal(await page.getByText('먼저 확인할게요').isVisible(), false);
  for (let count = 0; count < 3; count += 1) await page.keyboard.press('Escape');
  await lock.waitFor(); // 브라우저가 닫아도 바로 다시 열린다.
  assert.equal(await page.locator('main').isVisible(), false);
  assert.ok(await app.page.locator('dialog.lock h1 .app-icon').evaluate((image) => image.decode().then(() => image.naturalWidth > 0)));
  await iconAbove(app.page);
  await app.look('2-locked');
  await page.keyboard.type(PIN);
  await opened();
  assert.equal(await page.getByText('먼저 확인할게요').isVisible(), true);
  await press(PIN);
  await top.getByText('새로 쓸 숫자').waitFor();
  await top.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });

  // 새로 열면 늘 잠겨 있다. 다섯 번 틀리면 기다리고, 새로 열어도 이어진다.
  await page.reload();
  await lock.waitFor();
  for (let count = 0; count < 5; count += 1) {
    await press(NEXT);
    await lock.getByText(count < 4 ? `${4 - count}번 더 틀리면` : '뒤에 다시 할 수 있습니다').waitFor();
  }
  await app.look('3-wait');
  await page.reload();
  await lock.getByText('뒤에 다시 할 수 있습니다').waitFor();
  assert.equal(await lock.getByRole('button', { name: '1', exact: true }).isDisabled(), true);
  await page.clock.runFor(31000);
  assert.equal(await lock.getByRole('button', { name: '1', exact: true }).isDisabled(), false);

  // 복구 번호로 열면 숫자와 번호를 새로 정한다.
  await lock.getByRole('button', { name: '숫자를 잊었어요' }).click();
  await app.look('4-forgot');
  await lock.getByRole('button', { name: '복구 번호로 열기' }).click();
  await lock.getByLabel('복구 번호 8자리').fill('00000000');
  await lock.getByRole('button', { name: '확인' }).click();
  await lock.getByText('복구 번호가 맞지 않습니다').waitFor();
  await app.look('4-code');
  await lock.getByLabel('복구 번호 8자리').fill(code);
  await lock.getByRole('button', { name: '확인' }).click();
  await lock.getByText('숫자를 새로 정해 주세요').waitFor();
  await press(NEXT);
  await lock.getByText('한 번 더').waitFor();
  await press(NEXT);
  await codeText.waitFor();
  assert.notEqual(await codeText.innerText(), code);
  await lock.getByRole('button', { name: '종이에 적었습니다' }).click();
  await opened();
  assert.equal((await app.stored()).items.length, sampleData().items.length);

  // 바로 잠그게 하면 파일을 고르고 와도 잠기고, 확인 창은 열린 뒤에 뜬다.
  await app.menu('전체');
  await button(/^앱 잠금/).click();
  await button('바로').click();
  await button('백업과 복원').click();
  await goAway(page, 10);
  await lock.waitFor();
  const file = await app.stored();
  await page.locator('input[type=file]').setInputFiles({ name: 'life-board-backup-2026-12-26.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(file)) });
  await page.waitForTimeout(300);
  assert.equal(await page.locator('dialog').count(), 1);
  await press(NEXT, lock);
  await opened();
  await page.locator('dialog').getByRole('button', { name: '취소' }).click();
  await page.locator('dialog').waitFor({ state: 'detached' });

  // 숫자 위치를 섞으면 자판을 열 때마다 달라지고, 틀렸을 때와 새 숫자를 정할 때는 섞지 않는다.
  const order = (area) => area.locator('.pin-keys button').filter({ hasText: /^\d$/ }).allInnerTexts().then((texts) => texts.join(''));
  await app.menu('전체');
  await button(/^앱 잠금/).click();
  await button('섞기').click();
  assert.equal(await button('섞기').getAttribute('aria-pressed'), 'true');
  const orders = new Set();
  for (let count = 0; count < 3; count += 1) {
    await page.reload();
    await lock.waitFor();
    orders.add(await order(lock));
  }
  assert.ok(orders.size > 1, '숫자 위치가 바뀌지 않습니다');
  assert.equal([...await order(lock)].sort().join(''), '0123456789');
  await app.look('5-shuffled');
  const before = await order(lock);
  await press(PIN, lock);
  await lock.getByText('숫자가 맞지 않습니다').waitFor();
  assert.equal(await order(lock), before);
  await press(NEXT, lock);
  await opened();
  await app.menu('전체');
  await button(/^앱 잠금/).click();
  await app.look('5-setting');
  await button(/^숫자 바꾸기/).click();
  await press(NEXT);
  await top.getByText('새로 쓸 숫자').waitFor();
  assert.equal(await order(top), '1234567890');
  await top.press('Escape');
  await page.locator('dialog').waitFor({ state: 'detached' });

  // 초기화는 낱말을 적어야 하고, 모두 지운 뒤 백업 화면을 연다.
  await page.reload();
  await lock.getByRole('button', { name: '숫자를 잊었어요' }).click();
  await lock.getByRole('button', { name: '모두 지우고 초기화' }).click();
  await app.has('마지막 백업: 2026년 12월 26일', lock);
  const reset = lock.getByRole('button', { name: '모두 지우고 초기화' });
  assert.equal(await reset.isDisabled(), true);
  await app.look('5-reset');
  await lock.getByLabel(/초기화/).fill('초기화');
  await reset.click();
  await opened();
  assert.equal(await app.title(), '백업과 복원');
  await app.toasted('초기화했습니다');
  assert.equal(await lockKey(), null);
  assert.equal(await app.stored(), null);
  await page.reload();
  assert.equal(await lock.count(), 0);

  // 지문. 가짜 지문 장치를 붙인다.
  const finger = await open({ data: sampleData() });
  const device = await finger.context.newCDPSession(finger.page);
  await device.send('WebAuthn.enable');
  const { authenticatorId } = await device.send('WebAuthn.addVirtualAuthenticator', { options: {
    protocol: 'ctap2', transport: 'internal', hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true,
  } });
  const fingerLock = finger.page.locator('dialog.lock');
  const window = finger.page.locator('dialog').last();
  await finger.page.reload();
  await finger.menu('전체');
  await finger.button(/^앱 잠금/).click();
  await finger.button('앱 잠금 켜기').click();
  await window.getByRole('button', { name: '숫자 정하기' }).click();
  await press(PIN, window);
  await window.getByText('한 번 더').waitFor();
  await press(PIN, window);
  await window.getByRole('button', { name: '종이에 적었습니다' }).click();
  await finger.button(/^지문으로 열기 꺼짐/).click();
  await press(PIN, window);
  await window.getByText('지문으로 열기를 켤까요?').waitFor();
  await finger.look('6-agree');
  await window.getByRole('button', { name: '동의하고 켜기' }).click();
  await finger.toasted('지문으로 열기를 켰습니다');
  await finger.look('6-on');
  // 열면 바로 지문을 묻고, 맞으면 열린다.
  await goAway(finger.page, 61000);
  await fingerLock.waitFor({ state: 'detached' });
  assert.equal(await finger.page.locator('main').isVisible(), true);
  // 지문이 맞지 않으면 잠긴 채로 있고 숫자로 연다.
  await device.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: false });
  await goAway(finger.page, 61000);
  await fingerLock.waitFor();
  await iconAbove(finger.page);
  await finger.look('7-finger');
  await fingerLock.getByRole('button', { name: '숫자로 열기' }).click();
  await iconAbove(finger.page);
  await finger.look('7-pad');
  await press(PIN, fingerLock);
  await fingerLock.waitFor({ state: 'detached' });
  // 숫자를 몰라도 지문으로 확인하고 숫자를 바꿀 수 있다. 끄면 새로 열어도 묻지 않는다.
  await device.send('WebAuthn.setUserVerified', { authenticatorId, isUserVerified: true });
  await finger.button(/^숫자 바꾸기/).click();
  await window.getByRole('button', { name: '지문' }).click();
  await window.getByText('새로 쓸 숫자').waitFor();
  await press(NEXT, window);
  await window.getByText('한 번 더').waitFor();
  await press(NEXT, window);
  await finger.toasted('숫자를 바꿨습니다');
  await finger.button(/^앱 잠금 끄기/).click();
  await press(NEXT, window);
  await window.getByRole('button', { name: '끄기' }).click();
  await finger.toasted('앱 잠금을 껐습니다');
  await finger.page.reload();
  assert.equal(await fingerLock.count(), 0);
}
