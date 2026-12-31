// 기능 찾기: 평소 쓰는 말로 찾기, 모든 기능 열기, 사용 방법의 답, 일정에서 찾기, 돌아왔을 때와 비우기, 가장 큰 글자.
import assert from 'node:assert/strict';
import { FEATURES } from '../../js/rules/find.js';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, button, main, dialog } = app;
  const input = page.locator('#find');
  const result = (name) => page.locator('.find-results .row').filter({ has: page.locator('strong').getByText(name, { exact: true }) });

  await app.menu('전체');
  await app.look('1-start');
  await input.fill('글씨');
  await app.has('기능 1개 글자체와 크기 전체 → 환경 설정');
  assert.equal(await main.locator('.settings').isVisible(), false);
  await input.fill('실비');
  await app.look('2-found');
  await result('실손보험 청구').click();
  assert.equal(await app.title(), '실손보험 청구');
  await button('전체 화면으로 돌아가기').click();
  // 돌아오면 찾던 것이 남고, 메뉴에서 열면 비운다.
  assert.equal(await input.inputValue(), '실비');
  await app.menu('전체');
  assert.equal(await input.inputValue(), '');
  assert.ok(await main.locator('.settings').isVisible());

  // 사용 방법의 답을 펼쳐서 연다.
  await input.fill('백업');
  await app.look('3-many');
  await page.locator('.find-results .row').filter({ hasText: '답 보기' }).first().click();
  assert.equal(await app.title(), '사용 방법');
  assert.equal(await page.locator('details[open]').count(), 1);
  assert.ok(await page.locator('details[open] summary').isVisible());

  // 병원 이름은 일정에서 찾는다. 예정에 없으면 있는 곳을 골라 보여준다.
  await app.menu('전체');
  await input.fill('우주선');
  await app.has('찾는 기능이 없습니다. 다른 말로 적어 보세요.');
  await app.look('4-none');
  await input.fill('예시 자동차세');
  await button('일정에서 "예시 자동차세" 찾기').click();
  assert.equal(await app.title(), '일정');
  await app.has('1건');
  assert.equal(await main.getByRole('button', { name: '완료 이력' }).getAttribute('aria-pressed'), 'true');

  // 모든 기능이 열린다.
  for (const { key, name } of FEATURES) {
    if (key === 'install') continue; // 설치할 수 있는 휴대폰에서만 나온다.
    await app.menu('전체');
    await input.fill(name);
    await result(name).click();
    if (key === 'backupLock') { // 잠금을 켜지 않았으면 비밀번호를 정하는 창이 열린다.
      await dialog.waitFor();
      await dialog.getByRole('button', { name: '닫기' }).click();
    } else await input.waitFor({ state: 'detached' }).catch(() => assert.fail(`${name}이 열리지 않습니다`));
  }
  await app.menu('전체');
  await input.fill('검사 수치');
  await result('병원 검사 수치').click();
  assert.equal(await button('검사 수치').getAttribute('aria-pressed'), 'true');

  // 가장 큰 글자에서도 넘치지 않는다.
  await page.evaluate(() => localStorage.setItem('lifeboard:letters', JSON.stringify({ face: 'system', size: 'largest' })));
  await page.reload();
  await app.menu('전체');
  await app.look('5-largest');
  await input.fill('병원');
  await app.look('6-largest-found');
}
