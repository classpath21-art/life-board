// 현황판: 확인할 일, 방문 완료와 이어지는 물음, 실행 취소, 납부 완료, 이름 숨기기, 날이 바뀔 때, 지출과 연금의 합계.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button } = app;
  const item = async (id) => (await app.stored()).items.find((entry) => entry.id === id);
  await app.has('지남 1건');
  await app.has('오늘 1건');
  await app.look('1-board');

  // 완료 버튼에는 체크가 있고, 고르는 버튼과 바탕이 다르며, 상태 글자는 버튼처럼 보이는 테두리가 없다.
  const look = (locator) => locator.first().evaluate((element) => {
    const { backgroundColor, borderTopWidth } = getComputedStyle(element);
    return { back: backgroundColor, border: borderTopWidth, icons: element.querySelectorAll('svg').length };
  });
  const [complete, picked, tag] = [await look(page.locator('.complete')), await look(page.locator('.choices [aria-pressed="true"]')), await look(page.locator('.tag'))];
  assert.deepEqual([complete.icons, picked.icons, tag.border], [0, 0, '0px']);
  assert.notEqual(complete.back, picked.back);
  // 묻는 버튼은 종류와 관계없이 같은 색이고, 끝난 말처럼 쓰지 않는다.
  const asks = await page.locator('.complete, .complete-mark').evaluateAll((all) => all.map((ask) => [ask.textContent, getComputedStyle(ask).color, getComputedStyle(ask).backgroundColor]));
  assert.equal(new Set(asks.map(([, color, back]) => color + back)).size, 1);
  assert.ok(asks.length > 2 && asks.every(([text]) => text.endsWith('?')));
  // 오늘 방문 옆에 오늘을 되풀이하지 않는다.
  assert.equal(await page.locator('.card-meta', { hasText: '오늘 방문' }).first().innerText(), '오늘 방문');

  // 다녀왔어요?는 창을 열 뿐이고, 진한 버튼을 눌러야 병원비와 다음 방문까지 한 번에 기록한다.
  await button('둘째 예시 의원 다녀왔어요?').click();
  await app.look('2-visit');
  assert.equal(await page.locator('#next-dueDate').isVisible(), false);
  const yes = (label) => dialog.getByRole('group', { name: label }).getByRole('button', { name: '네' }).click();
  await yes('다음 방문일을 정했나요?');
  await page.locator('#visit-treatment-cost').pressSequentially('8000');
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await dialog.getByText('방문일을 골라 주세요').waitFor();
  assert.equal((await item('visit-today')).completedAt, null);
  await page.locator('#next-dueDate').fill('2027-01-27');
  // 낸 방법은 더 적기에 있다. 금액이 없는 약값의 낸 방법은 저장하지 않는다.
  await app.openMore(dialog);
  await dialog.getByRole('group', { name: '진료비를 낸 방법' }).getByRole('button', { name: '카드', exact: true }).click();
  await dialog.getByRole('group', { name: '약값을 낸 방법' }).getByRole('button', { name: '현금', exact: true }).click();
  await app.look('2-visit-next');
  await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
  await app.toasted('방문 완료로 기록했습니다. 다음 방문은 2027년 1월 27일');
  const nextVisits = async () => (await app.stored()).items.filter((entry) => entry.dueDate === '2027-01-27').length;
  assert.equal(await nextVisits(), 1);
  let done = await item('visit-today');
  assert.deepEqual([done.completedAt, done.treatmentCost, done.treatmentMethod, done.medicineMethod], ['2026-12-27', 8000, 'card', null]);
  await app.undo();
  done = await item('visit-today');
  assert.deepEqual([done.completedAt, done.treatmentCost], [null, null]);
  assert.equal(await nextVisits(), 0);

  // 매월 내는 납부를 끝내면 다음 달 납부가 생긴다.
  await app.settle();
  await button(/^납부 예정 1건/).click();
  await app.look('3-payments');
  await button('예시 관리비 납부했어요?').click();
  // 창을 열면 내용의 첫 칸을 고르고, 스크롤하지 않아도 닫기와 아래 버튼이 모두 보인다.
  assert.equal(await page.evaluate(() => document.activeElement.id), 'paid-amount');
  const frame = await dialog.boundingBox();
  for (const name of ['닫기', '납부 완료로 기록', '건너뛰기', '납부 수정']) {
    const box = await dialog.getByRole('button', { name }).boundingBox();
    assert.ok(box.y >= frame.y && box.y + box.height <= frame.y + frame.height, `${name}가 잘립니다`);
    assert.ok(box.height < 60, `${name}가 두 줄입니다`);
  }
  await app.look('3-pay-dialog');
  await dialog.getByRole('button', { name: '닫기' }).click();
  assert.equal((await item('care-12')).completedAt, null);
  await app.settle();
  await button('예시 관리비 납부했어요?').click();
  await dialog.locator('button[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  const paid = await item('care-12');
  assert.equal(paid.completedAt, '2026-12-27');
  assert.equal((await item(paid.nextId)).dueDate, '2027-01-28');

  // 이름을 숨긴 병원은 종류만 보인다.
  // 이번 달에는 다음 달 일정 대신 다음 날짜만 나온다.
  await app.has('방문 예정 이번 달 더 없음 · 다음 1월 8일');
  await button('모두').click();
  await button(/^방문 예정 1건/).click();
  await app.has('2027년 1월');
  // 펼친 내용은 바탕색이 다른 상자에 들어 있고 제목의 그림과 연도를 되풀이하지 않는다.
  const box = page.locator('#fold-visits .fold-box');
  const colorOf = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  assert.notEqual(await colorOf(box), await colorOf(page.locator('.board-next .sheet').first()));
  assert.equal(await box.locator('.card-main svg, .tag').count(), 0);
  await app.has('방문일: 1월 8일 (금)', box);
  await button(/^복용 중인 약/).click();
  assert.ok(await page.locator('#fold-medicines .fold-box svg').count() > 0);
  assert.equal((await app.main.innerText()).includes('[object'), false);
  await app.look('4-all');
  await app.has('이름 숨김');
  assert.ok(!(await app.main.innerHTML()).includes('비밀 의원'));

  await page.clock.setSystemTime(new Date('2026-12-28T00:00:30+09:00'));
  await page.clock.runFor(16000);
  await app.has('12월 28일');
  await app.has('지남 2건');

  // 지출과 연금 현황은 처음에 접혀 있고 이번 달에 끝난 것만 쓴다. 펼치면 기간마다의 상자가 나오고 지출과 연금 화면의 합계와 같다.
  const totalsApp = await open({ data: sampleData((data) => {
    const [pension] = data.pensions;
    pension.startMonth = '2026-11';
    data.deposits = ['2026-11', '2026-12'].map((month, index) => ({
      id: `deposit-${month}`, pensionId: pension.id, month, dueDate: `${month}-25`, receivedDate: `${month}-25`, amount: 111000 + index * 1000, bank: '예시은행', memo: '', skipped: false,
    }));
  }) });
  const totals = totalsApp.button(/^지출과 연금 현황/);
  assert.equal(await totals.getAttribute('aria-expanded'), 'false');
  assert.match(await totals.innerText(), /이번 달 지출 47,000원\s+이번 달 받은 연금 112,000원/);
  await totals.click();
  assert.deepEqual(await totalsApp.page.locator('.totals-title').allInnerTexts(), ['이번 달', '다음 달', '올해']);
  // 예정 금액만 이름과 같은 회색이고, 완료와 합계는 기본 글자색이다.
  const textColorOf = (locator) => locator.evaluate((element) => getComputedStyle(element).color);
  const gray = await textColorOf(totalsApp.page.locator('.totals-label').first());
  for (const [name, isGray] of [['이번 달 지출 완료', false], ['이번 달 지출 예정', true], ['이번 달 연금 예정', true], ['이번 달 지출 합계', false], ['다음 달 지출 예정', true], ['다음 달 연금 예정', true], ['올해 연금 완료', false]]) {
    assert.equal(await textColorOf(totalsApp.button(new RegExp(`^${name} `))) === gray, isGray, name);
  }
  await totalsApp.page.locator('.totals').last().scrollIntoViewIfNeeded();
  await totalsApp.look('5-totals');
  for (const [name, amount, title, mode, shown] of [
    ['이번 달 지출 완료', '47,000원', '지출', '월별', '지출 금액 47,000원'], ['이번 달 지출 예정', '264,000원', '지출', '월별', '이번 달 납부 예정 금액 264,000원'],
    ['이번 달 지출 합계', '311,000원', '지출', '월별', '합계 311,000원'], ['다음 달 지출 예정', '187,000원', '지출', '월별', '다음 달 납부 예정 금액 약 187,000원'],
    ['올해 지출 완료', '4,292,000원', '지출', '연별', '올해 지출 금액 4,292,000원'], ['이번 달 연금 완료', '112,000원', '연금', '월별', '이번 달 받은 연금 112,000원'],
    ['다음 달 연금 예정', '111,000원', '연금', '월별', '입금 예정 111,000원'], ['올해 연금 완료', '223,000원', '연금', '연별', '올해 받은 연금 223,000원'],
  ]) {
    const cell = totalsApp.button(new RegExp(`^${name} .*자세히 보기`));
    assert.equal(await cell.innerText(), amount, name);
    await cell.click();
    assert.equal(await totalsApp.title(), title);
    assert.equal(await totalsApp.button(mode).getAttribute('aria-pressed'), 'true', name);
    await totalsApp.has(shown);
    await totalsApp.page.goBack();
    assert.equal(await totals.getAttribute('aria-expanded'), 'true');
  }

  // 기한이 지난 것, 앞선 달의 것, 금액이 없는 것은 있을 때만 알린다.
  const late = await open({ data: sampleData((data) => {
    data.pensions[0].startMonth = '2026-11';
    data.pensions[0].amount = null;
    data.pensions[0].holidayRule = 'same';
    const open = { completedAt: null };
    Object.assign(data.items.find(({ id }) => id === 'mobile-12'), open);
    Object.assign(data.items.find(({ id }) => id === 'gas-11'), open);
  }) });
  await late.button(/^지출과 연금 현황/).click();
  for (const text of ['예정 가운데 1건은 납부기한이 지났습니다.', '예정 가운데 연금 1건은 입금일이', '앞선 달에 내지 않은 납부 1건(29,500원)은', '앞선 달에 확인하지 않은 연금 1건은', '금액을 적지 않은 1건은']) await late.has(text);
  await late.page.locator('.totals').first().scrollIntoViewIfNeeded();
  await late.look('5-totals-late');

  // 현황판에서 아직 내지 않은 금액은 약으로 쓰고 예상이라는 말은 쓰지 않는다.
  await late.has('약 29,500원');
  await late.hasNot('예상');

  // 연금이 없으면 지출만 보여준다.
  const alone = await open({ data: sampleData((data) => { data.pensions = []; }) });
  await alone.button(/^지출 현황/).click();
  await alone.hasNot('받은 연금');
  await alone.hasNot('안 들어온 연금');
  await alone.look('6-no-pension');

  // 이번 달이 아닌 일정에는 며칠 남았는지 앞에 달을 붙인다. 이번 달과 지난 일정에는 붙이지 않는다.
  const later = await open({
    data: sampleData((data) => {
      const visit = data.items.find(({ id }) => id === 'visit-today');
      data.items.push({ ...visit, id: 'visit-far', clinicId: 'a', dueDate: '2027-02-10' });
      data.items.find(({ id }) => id === 'visit-secret').sensitive = false;
    }),
  });
  const months = (area) => later.page.locator(`${area} .month-badge`).allInnerTexts();
  await later.button('모두').click();
  for (const name of [/^방문 예정/, /^복용 중/, /^납부 예정/, /^연금 입금/]) await later.button(name).click();
  assert.deepEqual(await months('main'), ['다음 달(1월)', '2월', '다음 달(1월)', '다음 달(1월)']);
  await later.look('7-later-month');
  await later.menu('일정');
  assert.deepEqual(await months('main'), ['다음 달(1월)', '2월', '다음 달(1월)']);
  await later.has('12일 남음');
  await later.hasNot('일 뒤');
  assert.equal(await later.page.locator('.card-meta:has(.month-badge)').first().evaluate((line) => line.textContent), '다음 달(1월)·12일 남음방문 예정민감');
  await later.look('8-later-list');
  // 약의 달, 남은 날, 상태는 버튼에 밀리지 않고 한 줄이며, 버튼은 첫 줄보다 아래에 있다. 버튼 옆의 빈 곳을 눌러도 수정이 열리지 않는다.
  const card = later.page.locator('.card.kind-medicine');
  await card.scrollIntoViewIfNeeded();
  await later.look('8-later-medicine');
  const [meta, ask, whole] = await Promise.all(['.card-meta', '.complete', '.card-main'].map((part) => card.locator(part).boundingBox()));
  const tops = await card.locator('.card-meta > *').evaluateAll((all) => all.map((part) => { const { top, bottom } = part.getBoundingClientRect(); return (top + bottom) / 2; }));
  assert.ok(Math.max(...tops) - Math.min(...tops) < 6, '약의 첫 줄이 나뉩니다');
  assert.ok(ask.y >= meta.y + meta.height, '버튼이 첫 줄과 겹칩니다');
  await later.page.mouse.click(ask.x + ask.width / 2, ask.y - 6);
  assert.equal(await later.title(), '일정');
  assert.ok(whole.y + whole.height >= ask.y + ask.height);

  // 아직 시작하지 않은 약은 흐름에서 며칠 뒤 시작인지, 다른 일정은 며칠 남았는지 알린다.
  const flow = await open({
    data: sampleData((data) => {
      Object.assign(data.items.find(({ id }) => id === 'medicine-now'), { startDate: '2026-12-30', days: 20 });
    }),
  });
  await flow.menu('일정');
  await flow.button('흐름').click();
  await flow.has('20일분 · 시작까지 3일 남음');
  await flow.has('1월 8일 (금) · 12일 남음');
  await flow.look('9-flow');
}
