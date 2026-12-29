// 연금: 처음 안내, 기본 정보와 보증 기간, 현황판의 확인할 일, 입금 확인과 되돌리기, 건너뛰기, 연별, 입금 등록, 연금 관리, 지난 입금 넣기, 떠 있는 버튼.
import assert from 'node:assert/strict';
import { pension, sampleData } from '../data.js';

const deposit = (pensionId, month, amount) => ({
  id: `${pensionId}-${month}`, pensionId, month, dueDate: `${month}-24`, receivedDate: `${month}-24`, amount, bank: '예시은행', memo: '', skipped: false,
});

export default async function check(open) {
  // 처음 연 앱에서 연금부터 등록한다.
  const empty = await open();
  await empty.button(/^받는 연금/).click();
  assert.equal(await empty.title(), '새 연금 추가');
  assert.equal(await empty.page.locator('#add').isVisible(), false);
  await empty.submit();
  await empty.has('연금 종류를 골라 주세요.');
  await empty.look('1-errors');
  await empty.page.locator('#pension-kind').selectOption('insurance');
  await empty.page.locator('#pension-name').fill('예시 연금');
  await empty.page.locator('#pension-startDate').fill('2021-03-25');
  assert.equal(await empty.page.locator('#pension-payDay').inputValue(), '25', '지급일은 개시일과 같은 날로 채운다');
  await empty.button('다음 영업일').click();
  await empty.page.locator('#pension-guaranteeYears').fill('10');
  await empty.has('보증 기간: 2031년 3월 24일까지 (4년 2개월 남음)');
  await empty.page.locator('#pension-coverage').fill('가짜 보장 내용 <b>하나</b>\n둘째 줄');
  await empty.page.locator('#pension-amount').pressSequentially('350000');
  await empty.button('정한 기간').click();
  await empty.page.locator('#pension-endMonth').fill('2027-11');
  // 12월 25일(금)은 성탄절이라 주말을 지나 28일(월)에 들어온다.
  await empty.has('다음 입금 예정일: 12월 28일 (월)');
  await empty.has('앞으로 12번 받습니다.');
  await empty.look('2-form');
  await empty.submit();
  await empty.toasted('연금을 추가했습니다');
  assert.equal(await empty.title(), '연금 관리');
  await empty.button(/^예시 연금/).click();
  await empty.has('연금개시일: 2021년 3월 25일');
  await empty.has('보증 기간: 10년 · 2031년 3월 24일까지');
  await empty.has('가짜 보장 내용 <b>하나</b>');
  await empty.look('2-saved');
  await empty.menu('연금');
  await empty.has('입금 예정 350,000원');
  await empty.hasNot('연금마다');
  await empty.menu('현황판');
  await empty.has('연금 입금 예정 1건');
  await empty.has('오늘 확인할 일이 없습니다.');

  const app = await open({ data: sampleData((data) => {
    data.pensions.push(pension('late', '늦은 연금', { startDate: '2025-11-24', guaranteeYears: 10, startMonth: '2025-11', payDay: 24, amount: 200000 }), pension('hidden', '비밀 연금', { payDay: 24, startMonth: '2026-12', sensitive: true }));
    data.deposits.push(deposit('late', '2023-11', 170000), deposit('late', '2024-11', 170000), deposit('late', '2025-11', 180000), deposit('late', '2025-12', 180000));
    for (let month = 1; month <= 11; month += 1) data.deposits.push(deposit('late', `2026-${String(month).padStart(2, '0')}`, 190000));
  }) });
  const { page, dialog, button } = app;
  const stored = async (id = 'late') => (await app.stored()).deposits.find(({ pensionId, month }) => pensionId === id && month === '2026-12');
  await app.has('지남 3건');
  await app.has('연금 (이름 숨김)');
  await app.hasNot('비밀 연금');
  await app.look('3-board');

  await button('늦은 연금 입금됐어요?').click();
  await app.has('지난번(11월분) 190,000원보다 ▲ 10,000원', dialog);
  await page.locator('#deposit-amount').fill('');
  await page.locator('#deposit-amount').pressSequentially('205000');
  await app.has('190,000원보다 ▲ 15,000원', dialog);
  // 스크롤하지 않아도 맨 아래 버튼까지 보인다.
  const [frame, last] = [await dialog.boundingBox(), await dialog.getByRole('button', { name: '연금 수정' }).boundingBox()];
  assert.ok(last.y + last.height <= frame.y + frame.height, '연금 수정이 잘립니다');
  await app.look('4-dialog');
  await page.locator('#deposit-date').fill('2026-12-28');
  await dialog.locator('button[type=submit]').click();
  await app.has('오늘이나 지난 날짜여야 합니다.', dialog);
  await page.locator('#deposit-date').fill('2026-12-24');
  await dialog.locator('button[type=submit]').click();
  await app.toasted('다음 예정일: 2027년 1월 25일 (월)');
  assert.deepEqual([(await stored()).amount, (await stored()).receivedDate], [205000, '2026-12-24']);
  assert.equal((await app.stored()).pensions.find(({ id }) => id === 'late').amount, 205000);
  // 알림은 떠 있는 버튼을 가리지 않는다.
  const [toast, add] = [await app.toast.boundingBox(), await page.locator('#add').boundingBox()];
  assert.ok(toast.y + toast.height <= add.y, '알림이 등록 버튼을 가립니다');
  await app.look('5-toast');
  await app.undo();
  assert.equal(await stored(), undefined);
  assert.equal((await app.stored()).pensions.find(({ id }) => id === 'late').amount, 200000);

  await app.menu('연금');
  await app.has('이번 달 받은 연금');
  const fold = (name) => page.locator('main .fold-group h2 button', { hasText: name });
  // 확인할 입금이 있으면 펼쳐져 있고, 연금마다는 접혀 있다.
  assert.equal(await fold(/^입금/).getAttribute('aria-expanded'), 'true');
  assert.equal(await fold('연금마다').getAttribute('aria-expanded'), 'false');
  await app.has('2개 · 입금 예정 311,000원', fold('연금마다'));
  await app.look('6-folded');
  await fold('연금마다').click();
  await app.look('6-month');
  await app.settle();
  await button(/^늦은 연금/).click();
  await dialog.getByRole('button', { name: '건너뛰기' }).click();
  await app.toasted('건너뛰었습니다');
  assert.equal((await stored()).skipped, true);
  await app.settle();
  await button(/^늦은 연금/).click();
  await dialog.getByRole('button', { name: '건너뛰기 취소' }).click();
  await app.toasted('다시 나옵니다');
  assert.equal(await stored(), undefined);

  await app.settle();
  await button(/^늦은 연금/).click();
  await dialog.locator('button[type=submit]').click();
  await app.toasted('입금 완료로 기록했습니다');
  await button('연별').click();
  await app.has('올해 받은 연금');
  await app.has('2026년 2,290,000원 2025년 360,000원', fold('해마다'));
  await app.look('7-folded');
  await fold('해마다').click();
  await fold('연금마다').click();
  await app.has('2,290,000원');
  await app.has('2025년 1~11월');
  await app.has('속이 빈 막대는 입금 예정');
  assert.match(await page.locator('.pay-chart-detail').innerText(), /^12월\s+311,000원\s+늦은 연금\s+200,000원\s+연금 \(이름 숨김\) \(입금 예정\)\s+111,000원$/);
  // 그래프와 아래 목록에서 같은 연금은 같은 색이다.
  const colorOf = (area) => page.locator(`${area} .series-name`, { hasText: '늦은 연금' }).getAttribute('class');
  assert.equal(await colorOf('.pay-chart-detail'), await colorOf('.pension-line'));
  await app.look('7-year');
  // 접는 묶음은 모두 관리 버튼 위에 있고, 처음에는 세 해만 보여준다.
  const years = page.locator('section[aria-label="해마다"]');
  assert.ok((await years.boundingBox()).y < (await button('연금 관리').boundingBox()).y);
  assert.equal(await colorOf('.pay-chart-detail'), 'series-name series-1');
  assert.equal(await years.locator('.year-shown .series-1').count(), 1);
  const [now, other] = [await years.locator('.year-shown > .pay-bar').boundingBox(), await years.locator('button .pay-bar').first().boundingBox()];
  assert.ok(Math.abs(now.width - other.width) < 1, `막대의 너비가 다릅니다: ${now.width}, ${other.width}`);
  // 달마다는 접혀 있고, 펼치면 달마다 받은 금액을 그래프와 같은 색으로 보여준다. 누르면 그 달로 간다.
  const months = button(/^달마다/);
  assert.equal(await months.getAttribute('aria-expanded'), 'false');
  await months.click();
  const december = button(/^12월 200,000원/);
  await app.has('입금 예정 111,000원', december);
  assert.equal(await december.locator('.series-1').count(), 1);
  await app.look('7-months');
  await december.click();
  await app.has('2026년 12월');
  await button('연별').click();
  await months.click();
  await page.evaluate(() => window.scrollTo(0, 0));
  assert.equal(await button(/^2023년/).count(), 0);
  await app.has('월평균 190,833원 · 받은 12개월 지금 보는 해 2025년 1~11월보다', years);
  await button('모두 보기 (4개)').click();
  await button(/^2023년/).waitFor();
  await button('3개만 보기').click();
  await button(/^2025년/).click();
  await app.has('360,000원');
  await app.has('지금 보는 해', years.locator('.year-shown', { hasText: '2025년' }));
  // 기록이 없는 해로 옮겨도 목록에 그 해가 나온다.
  for (let count = 0; count < 3; count += 1) await button('이전 해').click();
  await app.has('이 해의 입금 기록이 없습니다.');
  await app.has('2022년 기록 없음 지금 보는 해', years);
  await app.look('7-empty');
  await button('올해로').click();
  await button('다음 해').click();
  await app.has('2027년 0원 아직 받은 것이 없음 지금 보는 해', years);

  // 입금 등록에서 연금을 골라 확인한다.
  await app.settle();
  await app.add();
  await app.has('늦은 연금 2027년 1월분 입금 예정', dialog);
  await app.look('8-pick');
  await dialog.getByRole('button', { name: /이름 숨김/ }).click();
  await page.locator('#deposit-amount').waitFor();
  await app.has('12월분 · 예정일 12월 24일', dialog);
  await dialog.getByRole('button', { name: '닫기' }).click();

  // 연금 관리에서 고치고 지운다. 입금 기록이 있으면 지우지 않는다.
  await app.menu('전체');
  await button(/^연금 관리/).click();
  await app.look('8-list');
  assert.equal(await button('늦은 연금 수정').count(), 0, '처음에는 접혀 있다');
  await button(/^늦은 연금/).click();
  await app.look('8-open');
  await button('늦은 연금 수정').click();
  await app.look('9-edit');
  await button('삭제').click();
  await app.toasted('입금 기록 16건');
  await button('수정 저장').click();
  assert.equal((await app.stored()).pensions.find(({ id }) => id === 'late').startMonth, '2025-11');
  // 고치고 와도 펼친 것은 그대로다.
  assert.ok(await button('늦은 연금 수정').isVisible());
  await button(/^예시 연금보험/).click();
  await button('예시 연금보험 수정').click();
  await button('삭제').click();
  await dialog.getByRole('button', { name: '삭제' }).click();
  await app.toasted('연금을 삭제했습니다');
  await app.undo();
  assert.equal((await app.stored()).pensions.length, 3);

  // 지난 입금: 빈 달을 같은 금액으로 채우고 한 달만 고쳐 넣은 뒤 되돌린다. 이미 있는 달과 처음 받은 달보다 앞은 넣지 않는다.
  const count = async () => (await app.stored()).deposits.length;
  const before = await count();
  await button('예시 연금보험 지난 입금 넣기').click();
  await app.has('2026년');
  assert.equal(await page.locator('.past-amount input').count(), 11, '12월분은 아직 예정일 전이다');
  assert.equal(await page.locator('#past-usual').inputValue(), '111,000');
  await page.locator('.past-amount input').first().fill('100000');
  await button('빈 달 채우기').click();
  assert.equal(await page.locator('.past-amount input').first().inputValue(), '100,000');
  assert.equal(await page.locator('.past-amount input').nth(1).inputValue(), '111,000');
  await app.look('10-past');
  await button('이전 해').click();
  assert.equal(await page.locator('.past-amount input').count(), 2);
  assert.equal(await button('이전 해').isDisabled(), true);
  await app.submit();
  await app.toasted('지난 입금 11건을 넣었습니다');
  assert.equal(await count(), before + 11);
  await app.undo();
  assert.equal(await count(), before);

  // 화면마다 떠 있는 버튼의 글자가 다르고, 누르면 그 등록 화면이 열린다.
  for (const [menu, label, title] of [['현황판', '등록', '등록'], ['일정', '등록', '등록'], ['지출', '납부 등록', '등록'], ]) {
    await app.menu(menu);
    assert.equal(await page.locator('#add').innerText(), label);
    await app.add();
    assert.equal(await app.title(), title);
    assert.equal(await page.locator('#add').isVisible(), false);
  }
  await app.menu('연금');
  assert.equal(await page.locator('#add').innerText(), '입금 등록');
  await app.add();
  await dialog.getByRole('button', { name: '새 연금 추가' }).click();
  await page.locator('#pension-kind').waitFor();
  assert.equal(await app.title(), '새 연금 추가');
  await app.menu('전체');
  assert.equal(await page.locator('#add').isVisible(), false);
}
