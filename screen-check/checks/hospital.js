// 병원에서 보여 주기, 약 구분, 알레르기·부작용.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const data = sampleData((draft) => {
    const [entry] = draft.medicines;
    const item = draft.items.find(({ type }) => type === 'medicine');
    const add = (id, name, extra = {}, period = {}) => {
      draft.medicines.push({ ...entry, id, name, directions: '한 번에 1알, 식후 30분', ...extra });
      draft.items.push({ ...item, id: `item-${id}`, medicineId: id, ...period });
    };
    draft.measures = [[27, '07:40', 128, 82], [26, '07:35', 129, 83], [26, '21:10', 133, 86], [12, '10:00', 160, 99, 'clinic'], [1, '07:40', 138, 89]].map(([day, time, high, low, place = 'home']) => ({
      id: `m-${day}-${time}`, kind: 'pressure', date: `2026-12-${String(day).padStart(2, '0')}`, time, place, high, low, pulse: 70, memo: '예시 혈압 메모',
    }));
    draft.measures.push({ id: 's', kind: 'sugar', date: '2026-12-26', time: '07:30', place: 'home', value: 108, timing: 'before', memo: '' });
    add('m1', '예시약 나', {}, { clinicId: 'hidden' });
    add('m2', '예시약 다', {}, { startDate: '2026-12-01', days: 10, dueDate: '2026-12-10' });
    add('m3', '예시 영양제', { slots: ['morning'] }, { clinicId: null });
  });
  const app = await open({ data });
  const { page, button, dialog } = app;

  // 영양제를 그 밖의 약으로 바꾼다. 예전 약은 처방약으로 나온다.
  await app.openAll();
  await button(/^약 관리/).click();
  await button(/^예시 영양제/).click();
  await app.has('약 구분: 처방약');
  await button('예시 영양제 수정').click();
  await button('영양제·그 밖의 약').click();
  await button('영양제·그 밖의 약').scrollIntoViewIfNeeded();
  await app.look('1-kind');
  await app.submit();
  await app.toasted('약 정보를 수정했습니다');
  assert.equal((await app.stored()).medicines.find(({ id }) => id === 'm3').prescribed, false);

  // 알레르기·부작용을 넣고, 고치고, 지웠다가 되돌린다.
  await button(/^알레르기·부작용/).click();
  await button('알레르기·부작용 추가').click();
  assert.equal(await app.title(), '새 알레르기·부작용 추가');
  await app.submit();
  await app.has('확인: 무엇에 알레르기나 부작용이 있었는지 입력해 주세요.');
  await page.locator('#allergy-name').fill('예시 조영제');
  await page.locator('#allergy-symptom').fill('두드러기');
  await app.look('2-allergy');
  await app.submit();
  await app.toasted('알레르기·부작용을 추가했습니다');
  assert.equal(await app.title(), '약 관리');
  await app.has('알레르기·부작용 1개');
  await app.look('3-manage');
  await button(/^예시 조영제/).click();
  assert.equal(await page.locator('#allergy-symptom').inputValue(), '두드러기');
  await button('삭제').click();
  await dialog.getByRole('button', { name: '삭제', exact: true }).click();
  await app.toasted('삭제했습니다');
  assert.deepEqual((await app.stored()).allergies, []);
  await app.undo();
  assert.equal((await app.stored()).allergies.length, 1);

  // 현황판의 복용 중인 약에서 연다. 병명, 메모, 병원은 나오지 않는다.
  await app.menu('현황판');
  await button(/^복용 중인 약/).click();
  await button(/^병원에서 보여 주기/).scrollIntoViewIfNeeded();
  await app.look('4-board');
  await button(/^병원에서 보여 주기/).click();
  assert.equal(await app.title(), '병원에서 보여 주기');
  await app.has('2026년 12월 27일 (일) 기준');
  assert.deepEqual(await page.locator('.show-name').allTextContents(), ['예시 조영제', '예시약 가', '이름 숨긴 약', '예시약 다', '예시 영양제', '132 / 85', '108 mg/dL']);
  await app.has('지금 먹는 처방약 3개');
  // 집에서 잰 평균만 숫자로 나온다. 날짜별 표는 누르면 펼쳐진다.
  await app.has('집에서 잰 혈압·혈당 · 최근 30일 평균 혈압 132 / 85 최저~최고: 128~138 / 82~89 4번 잼 · 마지막 12월 27일 혈당, 먹기 전 108 mg/dL');
  await app.hasNot('예시 혈압 메모');
  await app.hasNot('12월 26일 129');
  await page.getByText('날짜별로 보기').scrollIntoViewIfNeeded();
  await app.look('4-measures');
  await page.getByText('날짜별로 보기').click();
  await app.has('혈압 아침 저녁 12월 27일 128 / 82 – 12월 26일 129 / 83 133 / 86');
  await page.locator('.show-table').last().scrollIntoViewIfNeeded();
  await app.look('4-days');
  await page.getByText('날짜별로 보기').click();
  await app.has('적어 둔 기간이 2026년 12월 10일 (목)에 끝났습니다.');
  await app.hasNot('예시약 나');
  await app.hasNot('예시 병명');
  await app.hasNot('예시 의원');
  assert.equal(await page.getByText('예시 영양제').isVisible(), false);
  await app.look('5-show');
  await button(/^영양제·그 밖의 약/).click();
  await page.getByText('예시 영양제').waitFor();
  await button('이름 보기').click();
  await app.has('예시약 나');
  await app.look('6-open');

  // 나갔다 오면 이름을 다시 숨긴다.
  await button('현황판 화면으로 돌아가기').click();
  assert.equal(await app.title(), '현황판');
  await button(/^병원에서 보여 주기/).click();
  await app.hasNot('예시약 나');
  app.finish();
  await app.close();

  // 적은 것이 없으면 없다고 단정하지 않는다.
  const empty = await open();
  await empty.openAll();
  await empty.button(/^약 관리/).click();
  await empty.button(/^병원에서 보여 주기/).click();
  assert.equal(await empty.page.getByText('적어 둔 것이 없습니다.').count(), 2);
  await empty.look('7-empty');
  await empty.button('약 관리 화면으로 돌아가기').click();
  assert.equal(await empty.title(), '약 관리');
  empty.finish();
  await empty.close();
}
