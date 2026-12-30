// 칼로리·당 찾기: 찾기, 담기, 양 바꾸기, 빼기, 하루 기준, 출처, 기록하지 않기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button } = app;
  const kcal = async (locator) => Number((await locator.innerText()).replace(/\D/g, ''));
  const keys = () => page.evaluate(() => JSON.stringify(localStorage));
  // 앱을 열 때는 음식 자료를 읽지 않는다.
  const loaded = [];
  page.on('request', (request) => { if (request.url().includes('data/foods.js')) loaded.push(request.url()); });
  await page.reload();
  await page.locator('h1').waitFor();
  assert.equal(loaded.length, 0);
  const before = await keys();
  await app.menu('전체');
  await button(/^칼로리·당 찾기/).first().click();
  await page.getByText('자료: 식품의약품안전처').waitFor();
  assert.equal(loaded.length, 1);
  await app.look('1-empty');

  const input = page.getByLabel('음식 이름');
  await input.fill('없는음식');
  await app.has('찾은 음식이 없습니다');
  await input.fill('사과');
  assert.match(await page.locator('.food').first().innerText(), /^사과\s[\s\S]*과일 · 100g 기준 · 농촌진흥청\s+탄수화물 [\d.]+g · 당류 [\d.]+g/);
  await app.look('2-fruit');
  await input.fill('감자탕');
  await app.has('찾은 음식');
  await app.look('2-found');
  const first = page.locator('.food').first();
  assert.match(await first.innerText(), /^감자탕/);
  const one = await kcal(first.locator('.food-kcal'));
  await first.getByRole('button', { name: /담기$/ }).click();
  await app.has('담은 음식 1가지');
  assert.equal(await input.inputValue(), '');

  // 찾는 동안에는 담은 것의 합계만 보인다.
  await input.fill('공깃밥');
  assert.match(await first.innerText(), /^쌀밥/);
  await app.look('3-more');
  assert.equal(await page.locator('.food-picks').first().isVisible(), false);
  const rice = await kcal(first.locator('.food-kcal'));
  await first.getByRole('button', { name: /담기$/ }).click();
  const total = page.locator('.food-total .daily strong').first();
  assert.equal(await kcal(total), one + rice);
  await page.getByRole('group', { name: '쌀밥의 양' }).getByRole('button', { name: '2배' }).click();
  assert.ok(Math.abs(await kcal(total) - one - rice * 2) <= 1);
  // 합계마다 하루 기준의 몇 %인지 쓰고, 막대는 끝을 넘지 않는다.
  const percent = Math.round(await kcal(total) / 2000 * 100);
  assert.match(await page.locator('.daily').first().innerText(), new RegExp(`하루 기준의 ${percent}%`));
  assert.equal(await page.locator('.daily svg').count(), 3);
  await app.look('4-picked');
  // 당류 값이 없는 음식은 0으로 세지 않는다.
  await input.fill('무화과');
  const missing = page.locator('.food').filter({ hasText: '당류 자료 없음' }).first();
  await missing.getByRole('button', { name: /담기$/ }).click();
  await app.has('자료 없는 1가지는 뺐습니다.');
  await app.look('5-missing');
  await page.locator('.food-picks .food').last().getByRole('button', { name: /빼기$/ }).click();
  // 하루 기준의 설명은 접혀 있고, 펼치면 정보마다 출처가 있다.
  const guide = button(/^하루 기준이란/);
  assert.equal(await guide.getAttribute('aria-expanded'), 'false');
  await guide.click();
  assert.equal(await page.locator('.daily-guide').getByText(/^출처: /).count(), 3);
  assert.equal(await page.locator('.foods a, .daily-guide a').count(), 0);
  await app.look('6-guide');
  await button('감자탕 빼기').click();
  await app.has('담은 음식 1가지');

  // 저장하지 않고, 나갔다 오면 사라진다.
  assert.equal(await keys(), before);
  await button('전체 화면으로 돌아가기').click();
  await button(/^칼로리·당 찾기/).first().click();
  await page.getByText('자료: 식품의약품안전처').waitFor();
  await app.hasNot('담은 음식');
}
