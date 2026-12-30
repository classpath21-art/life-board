// 잘못 눌렀을 때: 쓰다가 나가기, 두 번 누르기, 완료 취소와 등록 되돌리기, 저장하지 못했을 때.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const back = (page) => page.evaluate(() => history.back());

async function leaving(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const saved = () => page.evaluate(() => localStorage.getItem('lifeboard:data'));
  const before = await saved();
  const gone = () => dialog.waitFor({ state: 'detached' });
  const manage = (name) => async () => {
    await app.openAll();
    await button(new RegExp(`^${name} 관리`)).click();
    await button(`새 ${name} 추가`).click();
  };

  // 저장하지 않으면 사라지는 화면마다, 고치지 않았으면 바로 나가고 고쳤으면 묻는다.
  const screens = [
    ['일정 수정', async () => { await app.menu('일정'); for (const fold of await page.locator('main .fold-button[aria-expanded=false]').all()) await fold.click(); await page.locator('.card-main').first().click(); }, '#memo'],
    ['새 병원 추가', manage('병원'), 'main form input[type=text] >> nth=0'],
    ['새 약 추가', manage('약'), 'main form input[type=text] >> nth=0'],
    ['새 납부 대상 추가', manage('납부 대상'), '#payee-name'],
    ['새 연금 추가', manage('연금'), 'main form input[type=text] >> nth=0'],
  ];
  for (const [title, go, field] of screens) {
    await go();
    assert.equal(await app.title(), title);
    await back(page);
    await page.waitForFunction((name) => document.querySelector('h1').textContent !== name, title);
    assert.equal(await dialog.count(), 0, `${title}: 고치지 않았는데 묻습니다`);
    await go();
    await page.locator(field).fill('쓰던 내용');
    await back(page);
    await dialog.getByText('저장하지 않고 나갈까요?').waitFor();
    if (title === '일정 수정') await app.look('1-leave');
    // 물어보는 창에서 다시 뒤로 가면 창만 닫힌다.
    await back(page);
    await gone();
    assert.equal(await app.title(), title);
    await app.menu('현황판');
    await dialog.getByRole('button', { name: '계속 쓰기' }).click();
    await gone();
    assert.equal(await page.locator(field).inputValue(), '쓰던 내용');
    await back(page);
    await dialog.getByRole('button', { name: '나가기' }).click();
    await gone();
    await page.waitForFunction((name) => document.querySelector('h1').textContent !== name, title);
  }
  await app.openAll();
  await button(/^복용 시간/).click();
  await page.locator('#time-morning').fill('05:55');
  await button('전체').click();
  await dialog.getByRole('button', { name: '계속 쓰기' }).click();
  // 저장하면 묻지 않고 나간다.
  await app.submit();
  await app.toasted('복용 시간을 저장했습니다');
  assert.equal(await dialog.count(), 0);
  assert.notEqual(await saved(), before);
}

async function pressing(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const stored = () => page.evaluate(() => localStorage.getItem('lifeboard:data'));
  const before = await stored();
  const finished = async () => (await app.stored()).items.filter(({ completedAt }) => completedAt).length;

  // 창이 열린 채 화면이 뒤로 가려 하면 창만 닫힌다.
  await app.menu('지출');
  await page.locator('main .complete-mark').first().click();
  await dialog.waitFor();
  await back(page);
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await app.title(), '지출');

  // 완료 취소를 빠르게 두 번 눌러도 하나만 취소하고, 되돌릴 수 있다.
  await app.menu('일정');
  await button('완료 이력').click();
  for (const fold of await page.locator('main .fold-button[aria-expanded=false]').all()) await fold.click();
  const count = await finished();
  await app.settle();
  const cancel = page.locator('main').getByRole('button', { name: /완료 취소$/ }).nth(2);
  await cancel.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const box = await cancel.boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2);
  await app.toasted('완료를 취소했습니다.');
  assert.equal(await finished(), count - 1);
  await app.undo();
  await app.toasted('원래대로 되돌렸습니다.');
  assert.equal(await stored(), before);

  // 다녀온 방문을 등록하고 되돌리면 등록하기 전과 같다.
  await app.add();
  await page.locator('main .type-choice', { hasText: '병원' }).click();
  await page.locator('#clinicId').selectOption('b');
  await page.locator('#dueDate').fill('2026-12-20');
  await app.submit();
  await dialog.getByRole('button', { name: '다녀왔어요', exact: true }).click();
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await app.toasted('방문 완료로 기록했습니다.');
  await app.undo();
  await app.toasted('등록을 취소했습니다.');
  assert.equal(await stored(), before);

  // 등록 화면에 쓰던 내용이 있으면 약 등록으로 바꾸기 전에 묻는다.
  await app.add();
  await page.locator('main .type-choice', { hasText: '병원' }).click();
  await page.locator('#memo').fill('쓰던 내용');
  const finishVisit = async () => {
    await app.menu('현황판');
    await app.settle();
    await button('예시 의원 다녀왔어요?').first().click();
    await dialog.getByRole('group', { name: '처방받은 약을 등록할까요?' }).getByRole('button', { name: '네' }).click();
    await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
    await dialog.getByText('쓰던 내용을 지울까요?').waitFor();
  };
  await finishVisit();
  await app.look('2-draft');
  await dialog.getByRole('button', { name: '그대로 두기' }).click();
  await app.undo();
  await app.add();
  assert.equal(await page.locator('#memo').inputValue(), '쓰던 내용');
  await finishVisit();
  await dialog.getByRole('button', { name: '지우고 약 등록' }).click();
  await page.locator('#startDate').waitFor();
  assert.equal(await page.locator('#memo').inputValue(), '');
}

// 창이 열리거나 닫힌 직후 같은 자리를 다시 누르면 새로 온 버튼이 눌리지 않는다.
async function repeating(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const stored = () => page.evaluate(() => localStorage.getItem('lifeboard:data'));
  const before = await stored();
  const place = (locator) => locator.evaluate((element) => {
    const { left, top, width, height } = element.getBoundingClientRect();
    return [left + width / 2, top + height / 2];
  });
  // 창을 여는 버튼을, 열린 창의 target이 나타날 자리로 옮겨 놓고 누른다.
  async function pressTwice(opener, target, gap) {
    await page.clock.runFor(1000);
    await opener.evaluate((element) => element.click());
    const [x, y] = await place(target);
    await dialog.getByRole('button', { name: /^(닫기|취소)$/ }).click();
    await dialog.waitFor({ state: 'detached' });
    await page.clock.runFor(1000);
    await opener.evaluate((element, [left, top]) => {
      const box = element.getBoundingClientRect();
      element.style.translate = `${left - box.left - box.width / 2}px ${top - box.top - box.height / 2}px`;
      element.style.position = 'relative';
      element.style.zIndex = '9';
    }, [x, y]);
    await page.mouse.click(x, y);
    await target.waitFor();
    await page.clock.runFor(gap);
    await page.mouse.click(x, y);
  }
  const visit = button('예시 의원 다녀왔어요?').first();
  const record = dialog.getByRole('button', { name: '방문 완료로 기록' });
  await pressTwice(visit, record, 150);
  assert.equal(await dialog.count(), 1);
  assert.equal(await stored(), before);
  // 보고 나서 누른 것은 기록하고, 창이 닫힌 직후 뒤에 있는 메뉴를 누른 것은 무시한다.
  await page.clock.runFor(600);
  const nav = page.locator('.nav').getByRole('button', { name: '지출' });
  await nav.evaluate((element, [left, top]) => {
    const box = element.getBoundingClientRect();
    element.style.translate = `${left - box.left - box.width / 2}px ${top - box.top - box.height / 2}px`;
  }, await place(record));
  const [x, y] = await place(record);
  await page.mouse.click(x, y);
  await dialog.waitFor({ state: 'detached' });
  await page.mouse.click(x, y);
  await app.toasted('방문 완료로 기록했습니다');
  assert.equal(await app.title(), '현황판');
  assert.notEqual(await stored(), before);
  await page.clock.runFor(600);
  await page.mouse.click(x, y);
  assert.equal(await app.title(), '지출');
}

// 휴대폰의 공간이 모자랄 때처럼 저장하지 못하면 기록을 그대로 두고 알린다.
async function failing(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const stored = () => page.evaluate(() => localStorage.getItem('lifeboard:data'));
  const before = await stored();
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('full'); }; });
  await button('예시 의원 다녀왔어요?').first().click();
  await page.locator('#visit-treatment-cost').fill('8000');
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await dialog.getByText('저장하지 못했습니다.').waitFor();
  assert.equal(await page.locator('#visit-treatment-cost').inputValue(), '8,000');
  await app.look('3-failed');
  await dialog.getByRole('button', { name: '닫기' }).click();
  await app.settle();
  await button('예시약 가 먹었어요?').first().click();
  await app.toasted('저장하지 못했습니다.');
  assert.equal(await stored(), before);
}

export default async function check(open) {
  await Promise.all([leaving(open), pressing(open), failing(open)]);
  await repeating(open);
}
