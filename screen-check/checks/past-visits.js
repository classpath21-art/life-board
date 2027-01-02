// 지난 방문 넣기: 카드 내역을 붙여넣어 나누기, 이미 넣은 날 빼기, 약값 붙이기, 직접 적기, 잘못 적은 칸, 한꺼번에 넣고 되돌리기, 가장 큰 글자.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

const CARD = '가맹점 검색결과\n총 4건\n2026.01.01~2026.12.31\n2026.12.17\n예시의원 10,000원\n예시카드 | 10:20:30 | 일시불\n2026.11.05\n예시의원 10,500원\n예시카드 | 10:30:40 | 일시불\n2026.10.08\n예시의원 9,000원\n예시카드 | 10:40:50 | 일시불';
const PHARMACY = '2026.12.17\n예시약국 5,200원\n2026.10.08\n예시약국 4,800원\n2026.09.01\n예시약국 3,000원';

export default async function check(open) {
  const clipboard = () => { window.copied = ''; Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => { if (window.copied === null) throw new DOMException('no', 'NotAllowedError'); return window.copied; } } }); };
  const app = await open({ init: clipboard, data: sampleData((data) => {
    const visit = data.items.find(({ type }) => type === 'visit');
    data.items.push({ ...visit, id: 'past', clinicId: 'a', title: '', dueDate: '2026-11-05', time: null, repeat: null, completedAt: '2026-11-05', treatmentCost: 10500, medicineCost: null, nextId: null });
  }) });
  const { page, button, main } = app;
  const copy = (text) => page.evaluate((value) => { window.copied = value; }, text);
  const visits = async () => (await app.stored()).items.filter(({ type }) => type === 'visit');
  const before = await visits();
  const name = (await app.stored()).clinics.find(({ id }) => id === 'a').name;
  const start = async () => {
    await app.openAll();
    await button(/^병원 관리/).click();
    const card = button(new RegExp(`^${name}`)).first();
    if (await card.getAttribute('aria-expanded') !== 'true') await card.click();
    await button(`${name} 지난 방문 넣기`).click();
  };
  await start();
  await app.look('1-empty');

  // 복사한 글을 읽지 못하면 칸에 직접 붙여넣는다.
  await copy(null);
  await button('복사한 글자 붙여넣기').click();
  await app.has('복사한 글자를 읽지 못했습니다');
  await main.getByLabel('복사한 글자').fill('날짜가 없는 글');
  await button('글자에서 찾기').click();
  await app.has('날짜를 찾지 못했습니다');
  await app.look('2-typing');

  await copy(CARD);
  await button('복사한 글자 붙여넣기').click();
  await app.has('3일을 찾았습니다. 카드 내역은 4건인데 3건을 찾았습니다');
  // 낸 방법은 한 번만 고른다. 같은 금액을 넣어 둔 날에는 낸 방법만 더한다.
  await app.has('낸 방법만 더함');
  await app.has('3건 넣기 · 19,000원');
  await button('안 적음').click();
  await app.has('이미 넣음');
  await app.has('2건 넣기 · 19,000원');
  await button('카드').click();
  await button('복사한 글자 붙여넣기').click();
  await app.has('새로 찾은 날이 없습니다');
  await app.look('3-found');

  // 사진의 글자를 잘못 읽은 연도는 추천만 하고, 추천할 수 없는 날짜는 그 자리에서 고치게 한다.
  await copy('2026.06.18\n예시의원 7,000원\n2020.05.14\n예시의원 7,000원\n2026.11.11\n예시의원 7,000원\n2026.03.05\n예시의원 7,000원\n2026.02.05\n예시의원 7,000원\n2026.01.06\n예시의원 7,000원\n2025.12.16\n예시의원 7,000원\n2025.11.13\n예시의원 7,000원');
  await button('복사한 글자 붙여넣기').click();
  await app.has('잘못 읽은 것 같은 날짜가 2일 있습니다');
  await app.has('2020년 5월 14일 (목)로 읽혔습니다. 다른 날짜를 보면 2026년 5월 14일 (목) 같습니다');
  await app.has('9건 넣기 · 61,000원');
  await app.look('3-mended');
  // 정하지 않으면 넣지 않는다. 고르면 그때 고친다.
  await app.submit();
  await app.has('테두리가 있는 줄을 먼저 정해 주세요');
  assert.deepEqual(await visits(), before);
  await button('2026년으로 고치기').click();
  await app.has('2020년으로 읽힌 것을 고쳤습니다');
  await app.has('10건 넣기 · 68,000원');
  await main.getByLabel('다녀온 날').fill('2026-04-09');
  await app.has('11건 넣기 · 75,000원');
  await app.menu('현황판');
  await page.reload();
  await start();
  await copy(CARD);
  await button('복사한 글자 붙여넣기').click();

  // 약국에서 낸 돈은 넣어 둔 방문과 지금 함께 넣을 방문에 약값으로 붙는다.
  await button('약국에 낸 돈').click();
  await copy(PHARMACY);
  await button('복사한 글자 붙여넣기').click();
  await app.has('1일은 예시 의원에 다녀온 기록이 없습니다');
  await app.has('3건 넣기 · 29,000원');
  await button('현금').click();
  await app.look('4-pharmacy');

  // 빈 금액은 그 칸에 알리고 아무것도 넣지 않는다. 다른 화면을 보고 와도 남는다.
  await button(/^병원에 낸 돈/).click();
  await button('직접 한 줄 적기').click();
  await main.getByLabel('다녀온 날').fill('2026-08-27');
  await app.submit();
  await app.has('금액을 적거나 체크를 빼 주세요');
  assert.deepEqual(await visits(), before);
  await app.look('5-wrong');
  await app.menu('일정');
  await start();
  await main.getByLabel('8월 27일 (목) 진료비').fill('12000');
  await app.submit();
  await app.toasted('지난 방문 4건을 넣었습니다');
  const added = (await visits()).filter(({ id }) => !before.some((visit) => visit.id === id));
  assert.deepEqual(added.map((visit) => [visit.dueDate, visit.completedAt, visit.treatmentCost, visit.treatmentMethod, visit.medicineCost, visit.medicineMethod]).sort(), [
    ['2026-08-27', '2026-08-27', 12000, 'card', null, null], ['2026-10-08', '2026-10-08', 9000, 'card', 4800, 'cash'], ['2026-12-17', '2026-12-17', 10000, 'card', 5200, 'cash']]);
  assert.equal((await visits()).find(({ id }) => id === 'past').treatmentMethod, 'card');
  await app.undo();
  assert.deepEqual(await visits(), before);

  // 카드 문자에는 연도가 없다. 놓인 차례로 추천하고 사용자가 정한다. 그날 방문이 없으면 체크한 것만 새로 만든다.
  await start();
  await button('약국에 낸 돈').click();
  await copy([['31,000', '11/14 10:25'], ['41,000', '09/03 10:35'], ['32,000', '07/02 10..'], ['52,000', '04/23 0..'], ['37,000', '01/29 0..\n2026년 1칠 29일'], ['33,000', '11/20 11. 2025년 1월 5일']]
    .map(([amount, date]) => `예시카드 [Web발신] 금액 ${amount}원 카드 예시12* 손님명 홍*동 거래종류 신용 사용처 예시약국 거래시간 ${date}`).join('\n'));
  await button('복사한 글자 붙여넣기').click();
  await app.has('6일을 찾았습니다. 연도를 확인할 날짜가 1일 있습니다');
  await app.has('11월 20일은 몇 년인가요?');
  await app.look('7-message');
  await button('2025년이에요').click();
  await app.look('8-year');
  // 11월 14일은 다녀온 방문이 있어 약값만 채운다. 나머지는 눌러야 만든다.
  await app.has('1건 넣기 · 31,000원');
  await button('5일은 방문을 새로 만들기').click();
  await app.has('6건 넣기 · 226,000원');
  await app.has('5일은 다녀온 방문을 새로 만들고 약값을 적습니다');
  await app.look('9-made');
  await app.submit();
  await app.toasted('지난 방문 6건을 넣었습니다');
  assert.equal((await visits()).length, before.length + 5);
  await app.undo();
  assert.deepEqual(await visits(), before);

  // 은행 내역처럼 금액이 나란하면 고르게 하고, 한 번 고르면 같은 자리를 다른 날에도 쓴다. 같은 날 두 건은 더할지 묻는다.
  await start();
  await copy('2026-09-16 10:25:11 체크카드 예시의원 7,000 0 2,993,000\n2026-07-15 09:07:22 체크카드 예시의원 8,000 0 2,985,000\n2026-05-21 14:31:33 체크카드 예시의원 9,000 0 2,976,000');
  await button('복사한 글자 붙여넣기').click();
  await app.has('금액이 여럿이라 골라야 할 날이 3일 있습니다');
  await app.look('10-amount');
  await button('7,000원').click();
  await app.has('3건 넣기 · 24,000원');
  await copy('2026.04.15\n예시의원 5,000원\n예시카드 10:25\n예시의원 1,500원\n예시카드 10:31');
  await button('복사한 글자 붙여넣기').click();
  await app.submit();
  await app.has('테두리가 있는 줄을 먼저 정해 주세요');
  // 묻는 줄은 답하지 않고 뺄 수 있고, 다시 체크하면 다시 묻는다.
  await button('이날은 빼기').click();
  await app.has('3건 넣기 · 24,000원');
  await app.has('4월 15일 뺐음');
  await page.locator('.visit-line').filter({ hasText: '뺐음' }).getByRole('checkbox').click();
  await button('모두 더해 6,500원').click();
  await app.has('4건 넣기 · 30,500원');
  await app.submit();
  await app.toasted('지난 방문 4건을 넣었습니다');
  await app.undo();
  assert.deepEqual(await visits(), before);

  await app.openAll();
  await button(/^글자체와 크기/).click();
  await button('아주 크게').click();
  await start();
  await copy(CARD);
  await button('복사한 글자 붙여넣기').click();
  await button('직접 한 줄 적기').click();
  await app.look('6-largest');
}
