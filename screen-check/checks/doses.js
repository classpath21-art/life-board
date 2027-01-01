// 오늘 복용: 먹었어요, 건너뛰기, 기록 취소, 복용 기록 화면.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const top = button(/오늘 먹을 약|오늘 약을/);
  const isOpen = async () => (await top.getAttribute('aria-expanded')) === 'true' && await button(/^복용 기록 보기/).isVisible();
  const doses = async () => (await app.stored()).doses.map(({ slot, status, time }) => [slot, status, time]);
  await app.has('오늘 먹을 약 2개 남았어요');
  // 약 하나에 햇살 하나이고, 기록한 약의 것만 켠다.
  const sun = async () => [await page.locator('.sun-ray:not(.sun-off)').count(), await page.locator('.sun-off').count(), await page.locator('.sun').getAttribute('aria-label')];
  assert.deepEqual(await sun(), [0, 2, '2개 중 0개 기록함']);
  const icon = readFileSync(new URL('../../icons/icon.svg', import.meta.url), 'utf8');
  const hills = await page.locator('.sun-hills path').evaluateAll((all) => all.map((path) => path.getAttribute('d')));
  assert.deepEqual(hills, [...icon.matchAll(/<path d="([^"]+)" fill/g)].map((found) => found[1]), '해 그림의 언덕은 앱 아이콘과 같다');
  // 기록할 시간이면 펼쳐져 있고, 직접 접었다 펼 수 있다.
  assert.ok(await isOpen());
  await top.click();
  assert.ok(!(await isOpen()));
  await top.click();
  await button('예시약 가 먹었어요?').first().click();
  assert.deepEqual(await doses(), [['morning', 'taken', '11:30']]);
  await app.has('오늘 먹을 약 1개 남았어요');
  assert.deepEqual(await sun(), [1, 1, '2개 중 1개 기록함']);
  assert.ok(!(await isOpen()), '기록을 마치면 접힌다');
  await app.look('1-taken');
  await app.undo();
  assert.deepEqual(await doses(), []);
  await app.settle();
  await button('예시약 가 건너뛰기').first().click();
  assert.deepEqual((await doses())[0].slice(0, 2), ['morning', 'skipped']);
  // 아침에 접어 두어도 자기 전 시간이 되면 다시 펼쳐진다.
  await top.click();
  await top.click();
  assert.ok(!(await isOpen()));
  await page.clock.setSystemTime(new Date('2026-12-27T22:00:30+09:00'));
  await page.clock.runFor(16000);
  await app.has('지금 기록할 시간: 자기 전 오후 10:00');
  assert.ok(await isOpen());
  await button('예시약 가 먹었어요?').click();
  await app.has('오늘 약을 모두 기록했어요');
  assert.ok(!(await isOpen()));
  assert.deepEqual(await sun(), [2, 0, '2개 중 2개 기록함']);
  assert.equal(await page.locator('.sun-ray.sun-blue').count(), 2, '약 색을 고르지 않아도 색을 추천한다');
  await app.look('1-all-done');
  // 연 곳으로 돌아간다.
  await top.click();
  await button(/^복용 기록 보기/).click();
  await page.locator('.back-to').filter({ hasText: '현황판' }).click();
  assert.equal(await app.title(), '현황판');
  await app.openAll();
  await button(/^복용 기록/).first().click();
  await app.look('2-history');
  // 때의 이름표는 칸과 높이가 같고, 글자가 있는 칸과 빈칸이 나란하다. 요일의 색과 오늘의 바탕은 따로 알린다.
  const rows = await page.locator('.dose-table tbody tr').evaluateAll((all) => all.map((row) => [...row.querySelectorAll('.slot-tag, .dose-cell')].map((item) => Math.round(item.getBoundingClientRect().top))));
  for (const tops of rows) assert.ok(Math.max(...tops) - Math.min(...tops) <= 1, `줄이 어긋남 ${tops}`);
  assert.equal(await page.locator('.dose-table thead .is-saturday').count(), 1);
  assert.equal(await page.locator('.dose-table thead .dose-today').getAttribute('aria-label'), '12월 27일 (일) 오늘');

  // 약마다 고른 색으로 켜고, 이름을 숨긴 약의 색은 보여주지 않는다. 나중 약을 먼저 기록하면 그 약의 햇살만 켠다.
  const colors = ['white', 'yellow', 'orange', 'red', 'pink', 'green', 'blue', 'brown'];
  const many = async (count, { recorded = count, hidden = null } = {}) => {
    const data = sampleData();
    const [entry] = data.medicines;
    const item = data.items.find(({ type }) => type === 'medicine');
    const ids = Array.from({ length: count }, (_, index) => `m${index}`);
    data.items = data.items.filter(({ type }) => type !== 'medicine').concat(ids.map((id, index) => ({ ...item, id: `item-${id}`, medicineId: id, sensitive: index === hidden })));
    data.medicines = ids.map((id, index) => ({ ...entry, id, name: `예시약 ${index + 1}`, slots: ['morning'], look: { shape: 'tablet', color: colors[index % 8] } }));
    data.doses = ids.slice(count - recorded).map((medicineId) => ({ medicineId, date: '2026-12-27', slot: 'morning', status: 'taken', time: '08:00' }));
    const shown = await open({ data });
    await shown.page.locator('.sun').scrollIntoViewIfNeeded();
    await shown.look(`3-sun-${count}-${recorded}`);
    // 글자를 크게 해도 숫자가 해의 원을 넘지 않는다.
    const isInside = () => shown.page.evaluate(() => document.querySelector('.sun text').getBoundingClientRect().width < document.querySelector('.sun-disc').getBoundingClientRect().width);
    assert.ok(await isInside());
    await shown.page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
    assert.ok(await isInside(), '글자를 키우면 숫자가 원을 넘습니다');
    const rays = await shown.page.locator('.sun-ray').evaluateAll((all) => all.map((ray) => ray.getAttribute('class').replace('sun-ray sun-', '')));
    await shown.close?.();
    return rays;
  };
  assert.deepEqual(await many(8), colors);
  assert.deepEqual(await many(3, { recorded: 1 }), ['off', 'off', 'orange']);
  assert.deepEqual(await many(4, { hidden: 3 }), ['white', 'yellow', 'orange', 'yellow']);
  assert.deepEqual(await many(12, { recorded: 10 }), ['off', 'off', ...Array(10).fill('yellow')]);

  // 전체에서 햇살을 가득 그리게 바꾸면 현황판에 바로 나오고, 새로 열어도 그대로다.
  const styled = await open({ data: sampleData() });
  const rays = () => styled.page.locator('main .sun-ray').count();
  await styled.openAll();
  await styled.has('약 하나에 햇살 하나', styled.button(/^오늘 복용의 해 그림/));
  await styled.button(/^오늘 복용의 해 그림/).click();
  const picked = async () => [await styled.button(/^약 하나에 햇살 하나/).getAttribute('aria-pressed'), await styled.button(/^햇살을 가득/).getAttribute('aria-pressed')];
  assert.deepEqual(await picked(), ['true', 'false']);
  assert.equal(await rays(), 2 + 8, '두 모양을 견주어 보여준다');
  await styled.button(/^햇살을 가득/).click();
  assert.deepEqual(await picked(), ['false', 'true']);
  await styled.look('4-style');
  await styled.menu('현황판');
  assert.equal(await rays(), 8);
  await styled.page.reload();
  assert.equal(await rays(), 8);
  await styled.openAll();
  await styled.has('햇살을 가득', styled.button(/^오늘 복용의 해 그림/));
  // 저장하지 못하면 까닭을 알리고 고른 것은 그대로다.
  await styled.button(/^오늘 복용의 해 그림/).click();
  await styled.page.evaluate(() => { Storage.prototype.setItem = () => { throw new Error('가득 참'); }; });
  await styled.button(/^약 하나에 햇살 하나/).click();
  await styled.has('확인: 해 그림의 모양을 저장하지 못했습니다.');
  assert.deepEqual(await picked(), ['false', 'true']);
}
