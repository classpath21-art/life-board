// 오늘 복용: 먹었어요, 건너뛰기, 기록 취소, 복용 기록 화면.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { button } = app;
  const doses = async () => (await app.stored()).doses.map(({ slot, status, time }) => [slot, status, time]);
  await app.has('오늘 먹을 약 2개 남았어요');
  await button('예시약 가 먹었어요').first().click();
  assert.deepEqual(await doses(), [['morning', 'taken', '11:30']]);
  await app.has('오늘 먹을 약 1개 남았어요');
  await app.look('1-taken');
  await app.undo();
  assert.deepEqual(await doses(), []);
  await app.settle();
  await button('예시약 가 건너뛰기').first().click();
  assert.deepEqual((await doses())[0].slice(0, 2), ['morning', 'skipped']);
  await app.menu('전체');
  await button(/^복용 기록/).click();
  await app.look('2-history');
}
