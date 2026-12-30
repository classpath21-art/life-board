// 기록한 뒤와 현황판의 지금 백업, 백업 안내 주기.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

export default async function check(open) {
  const app = await open({ data: sampleData() });
  const { page, dialog, button, toast } = app;
  const remind = toast.getByRole('button', { name: '지금 백업' });
  const backedUp = async (date) => {
    await page.evaluate((value) => localStorage.setItem('lifeboard:last-backup', value), date);
    await page.reload();
  };
  const visit = async (name) => {
    await app.settle();
    await page.locator('main').getByRole('button', { name: `${name} 다녀왔어요?`, exact: true }).click();
    await dialog.getByRole('button', { name: '방문 완료로 기록' }).click();
    await app.toasted('방문 완료로 기록했습니다');
  };
  const save = async () => {
    const [download] = await Promise.all([page.waitForEvent('download'), dialog.getByRole('button', { name: '파일 저장' }).click()]);
    assert.match(download.suggestedFilename(), /^life-board-backup-2026-12-27-\d{4}\.json$/);
    await app.toasted('백업 파일을 다운로드 폴더에');
  };

  // 어제 백업했으면 권하지 않는다.
  await visit('예시 의원');
  assert.equal(await remind.count(), 0);
  await app.undo();

  // 21일 지났으면 기록한 뒤에 하루 한 번 권한다. 실행 취소도 그대로 있다.
  await backedUp('2026-12-06');
  await app.has('백업한 지 21일 지났습니다. 마지막 백업: 2026년 12월 6일 (일)');
  await visit('예시 의원');
  await app.has('백업한 지 21일 지났습니다.', toast);
  await app.look('1-toast');
  await app.undo();
  await visit('예시 의원');
  assert.equal(await remind.count(), 0, '같은 날에는 한 번만 권한다');

  // 약을 먹은 기록에는 권하지 않는다. 다음 날에는 다시 권한다.
  await page.evaluate(() => localStorage.removeItem('lifeboard:backup-reminded'));
  await app.settle();
  await button('예시약 가 먹었어요?').first().click();
  await app.toasted('약을 먹은 것으로 기록했습니다');
  assert.equal(await remind.count(), 0);
  await visit('둘째 예시 의원');
  await app.settle();
  await remind.click();
  await dialog.getByText('백업 파일을 저장할까요?').waitFor();
  assert.equal(await app.title(), '현황판');
  await app.look('2-confirm');
  await save();
  assert.equal(await app.title(), '현황판');
  assert.equal(await page.getByText('마지막 백업:').count(), 0, '백업하면 현황판의 안내가 사라진다');

  // 현황판의 안내에서도 바로 저장한다.
  await backedUp('2026-12-06');
  await button('지금 백업').scrollIntoViewIfNeeded();
  await app.look('3-board');
  await button('지금 백업').click();
  await save();

  // 주기를 한 달로 바꾸면 21일에는 안내하지 않고, 1주로 바꾸면 안내한다.
  await backedUp('2026-12-06');
  await app.openAll();
  await button(/^백업과 복원/).first().click();
  await app.has('백업한 지 2주가 지나면 알립니다');
  await button(/^백업 안내 주기/).click();
  await button('한 달').click();
  await app.look('4-cycle');
  await button('백업과 복원 화면으로 돌아가기').click();
  await app.has('백업한 지 한 달이 지나면 알립니다');
  await app.look('5-backup');
  await app.menu('현황판');
  await app.hasNot('백업한 지');
  await page.evaluate(() => localStorage.setItem('lifeboard:backup-cycle', '7'));
  await backedUp('2026-12-19');
  await app.has('백업한 지 8일 지났습니다.');
}
