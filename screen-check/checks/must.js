// 햇살 색 추천, 꼭 챙길 약 표시, 오늘 복용에 나오지 않을 때의 안내.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const TODAY = '2026-12-27';

function make(change) {
  const data = sampleData();
  const [entry] = data.medicines;
  const item = data.items.find(({ type }) => type === 'medicine');
  data.items = data.items.filter(({ type }) => type !== 'medicine');
  const add = (id, name, extra = {}, period = {}) => {
    data.medicines.push({ ...entry, id, name, slots: ['morning'], ...extra });
    if (period) data.items.push({ ...item, id: `item-${id}`, medicineId: id, ...period });
  };
  data.medicines = [];
  change({ data, add });
  return data;
}

export default async function check(open) {
  // 오늘 복용: 꼭 챙길 약이 먼저 나오고, 남은 수를 알리고, 건너뛸 때 한 번 더 묻는다.
  const look = { shape: 'tablet', color: 'white' };
  const app = await open({ data: make(({ data, add }) => {
    add('m1', '예시약 하나', { look });
    add('m2', '예시약 둘', { look, must: true });
    data.doses = [{ medicineId: 'm1', date: '2026-12-25', slot: 'morning', status: 'taken', time: null }, { medicineId: 'm2', date: '2026-12-25', slot: 'morning', status: 'taken', time: null }];
  }) });
  const { page, button } = app;
  await app.has('꼭 챙길 약 1개 남음');
  await app.has('어제 기록 없음 2건 · 꼭 챙길 약 1건');
  assert.deepEqual(await page.locator('.dose-name').allTextContents(), ['예시약 둘  꼭 챙길 약', '예시약 하나 ']);
  assert.deepEqual(await page.locator('.dose-name .ray-dot').evaluateAll((dots) => dots.map((dot) => dot.className)), ['ray-dot sun-blue', 'ray-dot sun-white']);
  await page.locator('.dose-rows').scrollIntoViewIfNeeded();
  await app.look('1-today');
  await button('예시약 둘 건너뛰기').click();
  await app.dialog.filter({ hasText: '꼭 챙길 약입니다. 건너뛴 것으로 기록할까요?' }).waitFor();
  await app.look('2-skip');
  await app.dialog.getByRole('button', { name: '취소', exact: true }).click();
  const doses = async () => (await app.stored()).doses.filter(({ date }) => date === TODAY).map(({ medicineId, status }) => [medicineId, status]);
  assert.deepEqual(await doses(), []);
  await app.settle();
  await button('예시약 둘 건너뛰기').click();
  await app.dialog.getByRole('button', { name: '건너뛴 것으로 기록' }).click();
  await app.toasted('건너뛴 것으로 기록했습니다');
  assert.deepEqual(await doses(), [['m2', 'skipped']]);
  await app.settle();
  await button('예시약 하나 건너뛰기').click();
  assert.deepEqual(await doses(), [['m2', 'skipped'], ['m1', 'skipped']], '표시하지 않은 약은 묻지 않는다');
  assert.equal(await page.getByText('꼭 챙길 약 1개 남음').count(), 0);

  // 햇살 색: 약 색을 바꾸면 추천이 바뀌고, 직접 고르면 겹쳐도 저장한다.
  await app.toast.getByRole('button', { name: '닫기' }).click();
  await app.openAll();
  await button(/^약 관리/).click();
  await button(/^예시약 둘/).click();
  await button('예시약 둘 수정').click();
  await app.has('더 적기 적은 것 2개');
  await app.openMore();
  const status = () => page.locator('.ray-status').innerText();
  assert.equal(await status(), '추천: 파랑 · 하양은 다른 약이 쓰고 있어요.');
  await page.locator('.look-colors input[value=red]').check();
  assert.equal(await status(), '추천: 빨강 · 약 색과 같아요.');
  await button('직접 고르기').click();
  await page.locator('#ray-colors input[value=white]').check();
  assert.equal(await status(), '고른 색: 하양 · 다른 약도 이 색을 쓰고 있어요. 그대로 써도 됩니다.');
  assert.ok(await page.getByLabel('꼭 챙길 약').isChecked());
  await page.locator('.ray-field').scrollIntoViewIfNeeded();
  await app.look('3-ray');
  await page.getByLabel('꼭 챙길 약').scrollIntoViewIfNeeded();
  await app.look('4-must');
  await button('수정 저장').click();
  const saved = (await app.stored()).medicines.find(({ id }) => id === 'm2');
  assert.deepEqual([saved.ray, saved.must, saved.look.color], ['white', true, 'red']);

  // 꼭 챙길 약으로 새로 등록하면 복용 일정도 이어서 등록한다.
  await app.settle();
  await button('새 약 추가').click();
  assert.match(await status(), /^추천: /);
  await page.getByLabel('약 이름').fill('예시약 셋');
  await page.getByLabel('꼭 챙길 약').check();
  await button('약 추가').click();
  await app.dialog.filter({ hasText: '복용 일정도 등록할까요?' }).waitFor();
  await app.look('5-ask-plan');
  await app.dialog.getByRole('button', { name: '복용 일정 등록' }).click();
  await page.locator('h1').filter({ hasText: /^등록$/ }).waitFor();
  assert.equal(await page.locator('#medicineId option:checked').innerText(), '예시약 셋');

  // 오늘 복용에 나오지 않는 꼭 챙길 약을 알린다.
  const late = await open({ data: make(({ add }) => {
    add('m1', '예시약 하나', { must: true }, null);
    add('m2', '예시약 둘', { must: true }, { startDate: '2026-11-01', days: 30, dueDate: '2026-11-30', completedAt: '2026-11-30', sensitive: true });
    add('m3', '예시약 셋', { must: true, slots: [] });
    add('m4', '예시약 넷', { must: true }, { startDate: '2027-01-05', days: 10, dueDate: '2027-01-14' });
    add('m5', '예시약 다섯', { must: true }, { startDate: '2026-12-01', days: 20, dueDate: '2026-12-20' });
    add('m6', '예시약 여섯', {}, null);
  }) });
  await late.has('꼭 챙길 약 4개가 오늘 복용에 나오지 않아요');
  const notice = late.page.locator('.must-notice');
  await notice.scrollIntoViewIfNeeded();
  await late.look('6-notice');
  const lines = (await notice.locator('li > p').allInnerTexts()).map((line) => line.replace(/\s+/g, ' '));
  assert.deepEqual(lines, ['예시약 하나 복용 기간이 없습니다.', '약 (이름 숨김) 11월 30일에 끝났습니다.', '예시약 셋 먹는 때가 없습니다.', '예시약 다섯 12월 20일에 끝났습니다.']);

  // 표시를 끄고 되돌린다.
  await late.button('예시약 하나 이제 안 먹어요').click();
  await late.has('꼭 챙길 약 3개가 오늘 복용에 나오지 않아요');
  await late.undo();
  await late.has('꼭 챙길 약 4개가 오늘 복용에 나오지 않아요');
  await late.settle();
  // 복용 완료하지 않은 약은 완료 창에서 새 처방을 함께 받는다.
  await late.button('예시약 다섯 새 처방 등록').click();
  await late.dialog.filter({ hasText: '새로 받은 약이 있나요?' }).waitFor();
  await late.dialog.getByRole('button', { name: '닫기' }).click();
  await late.settle();
  await late.button('예시약 셋 먹는 때 고르기').click();
  assert.equal(await late.title(), '약 수정');
  await late.menu('현황판');
  await late.settle();
  // 끝난 약은 앞의 처방 기간과 이름 숨기기를 이어받아 등록한다.
  await late.button('약 (이름 숨김) 새 처방 등록').click();
  await late.page.locator('h1').filter({ hasText: /^등록$/ }).waitFor();
  assert.equal(await late.page.getByLabel('시작일').inputValue(), TODAY);
  assert.equal(await late.page.getByLabel('처방 일수').inputValue(), '30');
  assert.ok(await late.page.getByLabel('현황판에서 이름 숨기기').isChecked());
  await late.submit();
  await late.toasted('등록했습니다');
  await late.has('꼭 챙길 약 3개가 오늘 복용에 나오지 않아요');
  assert.equal((await late.stored()).items.filter(({ medicineId }) => medicineId === 'm2').length, 2);

  // 약만 등록하고 일정이 하나도 없어도 알린다.
  const only = make(({ add }) => add('m1', '예시약 하나', { must: true }, null));
  const first = await open({ data: { ...only, items: [], pensions: [], deposits: [] } });
  await first.has('꼭 챙길 약 1개가 오늘 복용에 나오지 않아요');
  await first.look('7-only');
}
