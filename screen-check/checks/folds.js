// 접고 펼친 모습의 기억: 새로 열어도 남기, 기억하지 않는 묶음, 찾은 결과, 되돌리기, 끄기, 저장하지 못할 때.
import assert from 'node:assert/strict';
import { pension, sampleData } from '../data.js';

// 이번 달의 입금을 확인하지 않은 연금 하나를 넣는다.
const withPension = () => sampleData((data) => { data.pensions = [pension('pn-1', '예시 연금', { startMonth: '2026-11' })]; });

export default async function check(open) {
  const app = await open({ data: withPension() });
  const { page, button } = app;
  const isOpen = async (name) => await button(name).getAttribute('aria-expanded') === 'true';
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('lifeboard:folds')));
  const years = async (menu) => {
    await app.menu(menu);
    await button('연별').click();
    return isOpen(/^해마다/);
  };

  // 화면마다 따로 기억하고, 앱을 새로 열어도 그대로다.
  await button(/^방문 예정/).click();
  assert.equal(await years('지출'), false);
  await button(/^해마다/).click();
  await app.menu('일정');
  await button(/^납부 \d+건/).click();
  await app.menu('전체');
  await button(/^하루챙김 관리/).click();
  await page.reload();
  assert.deepEqual([await isOpen(/^방문 예정/), await isOpen(/^납부 예정/)], [true, false]);
  assert.deepEqual([await years('지출'), await years('연금')], [true, false]);
  await app.menu('전체');
  assert.deepEqual([await isOpen(/^하루챙김 관리/), await isOpen(/^환경 설정/)], [true, false]);
  await app.look('1-remembered');

  // 목록에서 접은 것은 처음 보는 목록에만 남고, 찾은 결과는 숨지 않는다.
  await app.menu('일정');
  assert.deepEqual([await isOpen(/^납부 \d+건/), await isOpen(/^병원 방문/)], [false, true]);
  await page.locator('#search').fill('예시');
  assert.equal(await isOpen(/^납부 \d+건/), true);
  await button(/^납부 \d+건/).click();
  await page.locator('#search').fill('');
  assert.equal(await isOpen(/^납부 \d+건/), false);
  await button(/^납부 \d+건/).click();
  assert.equal((await saved()).open['list-payment'], true);

  // 접은 것도 기억한다. 적는 것은 묶음의 이름뿐이다.
  await app.menu('현황판');
  await button(/^방문 예정/).click();
  await page.reload();
  assert.equal(await isOpen(/^방문 예정/), false);
  assert.deepEqual(await saved(), { remember: true, open: { 'board-visits': false, 'payments-years': true, 'list-payment': true, 'settings-manage': true } });

  // 병원 하나하나는 기억하지 않는다.
  await app.openAll();
  await button(/^병원 관리/).click();
  await page.locator('main .fold-button').first().click();
  await page.reload();
  await app.openAll();
  await button(/^병원 관리/).click();
  assert.equal(await page.locator('main .fold-button').first().getAttribute('aria-expanded'), 'false');

  // 되돌리면 이미 그려 둔 화면까지 모두 처음 모습이다.
  await app.openAll();
  await app.has('마지막 모습 기억', button(/^접기와 펼치기/));
  await button(/^접기와 펼치기/).click();
  await app.look('2-setting');
  await button('처음 모습으로 되돌리기').click();
  await app.has('모든 묶음을 처음 모습으로 되돌렸습니다.');
  await app.look('3-reset');
  assert.deepEqual(await saved(), { remember: true, open: {} });
  await button('전체 화면으로 돌아가기').click();
  assert.deepEqual([await isOpen(/^하루챙김 관리/), await isOpen(/^환경 설정/)], [false, false]);
  assert.equal(await years('지출'), false);

  // 끄면 다른 메뉴에 다녀올 때까지만 남는다.
  await app.openAll();
  await button(/^접기와 펼치기/).click();
  await button(/^열 때마다 처음 모습으로/).click();
  assert.equal(await button(/^열 때마다 처음 모습으로/).getAttribute('aria-pressed'), 'true');
  await app.menu('현황판');
  await button(/^방문 예정/).click();
  await app.menu('전체');
  await app.menu('현황판');
  assert.equal(await isOpen(/^방문 예정/), true);
  await page.reload();
  assert.equal(await isOpen(/^방문 예정/), false);
  assert.deepEqual(await saved(), { remember: false, open: {} });

  // 저장하지 못해도 접고 펼치기는 되고, 설정에서는 까닭을 알린다.
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('가득 참'); }; });
  await button(/^방문 예정/).click();
  assert.equal(await isOpen(/^방문 예정/), true);
  await app.openAll();
  await button(/^접기와 펼치기/).click();
  await button(/^마지막 모습 기억하기/).click();
  await app.has('확인: 접기와 펼치기를 저장하지 못했습니다.');
  assert.equal(await button(/^열 때마다 처음 모습으로/).getAttribute('aria-pressed'), 'true');

  // 확인할 입금은 접어도 새로 열면 다시 펼쳐진다.
  const late = await open({ data: withPension() });
  await late.menu('연금');
  const deposits = late.button(/^입금 \d+건/);
  assert.equal(await deposits.getAttribute('aria-expanded'), 'true');
  await deposits.click();
  assert.equal(await deposits.getAttribute('aria-expanded'), 'false');
  await late.page.reload();
  await late.menu('연금');
  assert.equal(await deposits.getAttribute('aria-expanded'), 'true');

  // 모두 접기: 하나라도 펼쳐져 있으면 모두 접고, 다 접혀 있으면 모두 펼친다. 하나씩 눌러도 글자가 따라 바뀐다.
  const all = page.locator('main .fold-all:visible');
  const opened = () => page.locator('main .fold-button[aria-expanded="true"]').count();
  await app.menu('일정');
  assert.equal(await all.innerText(), '모두 접기');
  await app.look('5-list');
  await all.click();
  assert.deepEqual([await opened(), await all.innerText()], [0, '모두 펼치기']);
  await app.look('5-list-shut');
  await page.locator('main .fold-button').first().click();
  assert.equal(await all.innerText(), '모두 접기');
  await all.click();
  await all.click();
  assert.equal(await opened(), await page.locator('main .fold-button').count());
  await app.menu('현황판');
  assert.equal(await all.count(), 0);
  // 묶음이 셋보다 적으면 없다.
  await app.openAll();
  await button(/^연금 관리/).click();
  assert.equal(await all.count(), 0);
  for (const name of ['병원 관리', '납부 대상 관리']) {
    await app.openAll();
    assert.equal(await all.innerText(), '모두 접기');
    await button(new RegExp(`^${name}`)).click();
    assert.equal(await all.innerText(), '모두 펼치기', name);
    await all.click();
    assert.ok(await opened() >= 3, name);
    await app.look(`5-${name.slice(0, 2)}`);
  }
}
