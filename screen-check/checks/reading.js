// 약 설명 읽어 주기: 동의, 읽는 문장 표시, 멈추는 때, 설정에서 끄기. 음성은 흉내 낸 것으로 바꾼다.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

function fakeSpeech() {
  window.said = [];
  window.cancels = 0;
  window.voices = [{ lang: 'ko-KR', name: '가짜', localService: true }];
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  Object.defineProperty(window, 'speechSynthesis', { value: {
    getVoices: () => window.voices,
    speak(utterance) { window.said.push(utterance); utterance.onstart(); },
    cancel() { window.cancels += 1; window.said.at(-1)?.onerror?.({ error: 'interrupted' }); },
  } });
}

export default async function check(open) {
  const data = sampleData((all) => {
    Object.assign(all.medicines[0], { effects: '예시 효능 첫 문장입니다. 예시 효능 둘째 문장입니다.', dosage: '예시 용법으로 1~2정입니다.\n• 예시 80mg입니다.', memo: '예시 메모' });
  });
  const app = await open({ data, init: fakeSpeech });
  const { page, dialog, button } = app;
  const said = () => page.evaluate(() => window.said.map(({ text }) => text));
  const finishOne = () => page.evaluate(() => window.said.at(-1).onend());
  const marked = () => page.locator('.card-memo .is-reading').allInnerTexts();
  const name = '예시약 가';
  const openMedicine = async () => {
    await app.openAll();
    await button(/^약 관리/).click();
    if (!await page.locator('details').isVisible()) await page.locator('[aria-controls="fold-x"]').click();
    await page.locator('details summary').click();
  };
  const effects = button(new RegExp(`${name} 효능·효과 `));

  // 동의하기 전에는 읽지 않고, 그만두면 다시 묻는다.
  await openMedicine();
  await effects.click();
  await app.has('서버로 갈 수 있습니다', dialog);
  await app.look('1-consent');
  await dialog.getByRole('button', { name: '취소' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.deepEqual(await said(), []);
  await effects.click();
  await dialog.getByRole('button', { name: '동의하고 사용' }).click();
  await dialog.waitFor({ state: 'detached' });

  // 한 문장씩 읽고 표시한다. 다 읽으면 처음으로 돌아간다.
  assert.deepEqual(await said(), ['예시 효능 첫 문장입니다.']);
  assert.deepEqual((await marked()).map((text) => text.trim()), ['예시 효능 첫 문장입니다.']);
  await button(`${name} 효능·효과 그만 듣기`).waitFor();
  await app.look('2-reading');
  await finishOne();
  assert.equal((await said()).at(-1), '예시 효능 둘째 문장입니다.');
  await finishOne();
  await button(`${name} 효능·효과 읽어 주기`).waitFor();
  assert.deepEqual(await marked(), []);

  // 용법·용량은 안내를 먼저 읽는다. 다른 칸을 누르면 앞의 것을 멈춘다. 누를 때마다 다시 묻지 않는다.
  await effects.click();
  await button(`${name} 용법·용량 읽어 주기`).click();
  await button(`${name} 효능·효과 읽어 주기`).waitFor();
  assert.match((await said()).at(-1), /^안내문의 일반적인 설명입니다/);
  assert.deepEqual(await marked(), []);
  await finishOne();
  assert.equal((await said()).at(-1), '예시 용법으로 1에서 2정입니다.');
  await finishOne();
  assert.equal((await said()).at(-1), '예시 80밀리그램입니다.');
  await button(`${name} 용법·용량 그만 듣기`).click();
  assert.deepEqual(await marked(), []);

  // 접거나 다른 화면으로 가면 멈춘다.
  const stopsAfter = async (leave) => {
    const before = await page.evaluate(() => window.cancels);
    await leave();
    await page.waitForFunction((count) => window.cancels > count, before);
    const count = (await said()).length;
    await finishOne();
    assert.equal((await said()).length, count, '멈춘 뒤에 이어서 읽습니다');
  };
  await effects.click();
  await stopsAfter(() => page.locator('details summary').click());
  await page.locator('details summary').click();
  await effects.click();
  // 약 전체를 접어도 멈춘다.
  await stopsAfter(() => page.locator('[aria-controls="fold-x"]').click());
  await page.locator('[aria-controls="fold-x"]').click();
  await effects.click();
  await stopsAfter(() => app.menu('현황판'));

  // 수정 화면에서도 지금 칸에 있는 글을 읽는다. 빈 칸에는 버튼이 없고, 고치면 멈춘다.
  await openMedicine();
  await button(/수정/).first().click();
  await app.openMore();
  await button('효능·효과 읽어 주기').click();
  assert.equal((await said()).at(-1), '예시 효능 첫 문장입니다.');
  await page.locator('#medicine-effects').scrollIntoViewIfNeeded();
  await app.look('5-edit');
  await stopsAfter(() => page.locator('#medicine-effects').fill('고친 글 5/10mg~5/20mg입니다.'));
  await button('효능·효과 읽어 주기').click();
  assert.equal((await said()).at(-1), '고친 글 5, 10밀리그램에서 5, 20밀리그램입니다.');
  await button('용법·용량 읽어 주기').click();
  assert.match((await said()).at(-1), /^안내문의 일반적인 설명입니다/);
  await page.locator('#medicine-memo').fill('');
  assert.equal(await button('메모 읽어 주기').count(), 0);
  await page.locator('#medicine-memo').fill('예시');
  await button('메모 읽어 주기').waitFor();
  // 더 적기를 접어도 멈춘다. 접어도 적은 것은 남는다.
  await button('메모 읽어 주기').click();
  await stopsAfter(() => app.openMore());
  assert.equal(await page.locator('#medicine-memo').inputValue(), '예시');
  await app.menu('현황판');
  await dialog.getByRole('button', { name: '나가기' }).click();
  await dialog.waitFor({ state: 'detached' });

  // 한국어 음성이 없으면 이유를 알린다.
  await openMedicine();
  await page.evaluate(() => { window.voices = [{ lang: 'en-US', name: 'x', localService: true }]; });
  await effects.click();
  await app.has('한국어 음성이 없습니다');
  await button(`${name} 효능·효과 읽어 주기`).waitFor();
  await app.look('3-no-voice');

  // 설정에서 끄면 다시 묻는다.
  await app.openAll();
  await button(/^읽어 주기/).click();
  await app.look('4-setting');
  await button('쓰지 않음').click();
  assert.equal(await page.evaluate(() => localStorage.getItem('lifeboard:read-aloud')), null);
  await openMedicine();
  const count = (await said()).length;
  await effects.click();
  await dialog.waitFor();
  assert.equal((await said()).length, count);
}
