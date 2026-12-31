// 말로 등록: 키보드 마이크로 적은 글자, 생활 일정, 구글 음성 인식의 동의와 듣기, 누른 칸 옆의 말하기. 음성 인식은 흉내 낸 것으로 바꾼다.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

function fakeRecognition() {
  window.heard = [];
  window.SpeechRecognition = class {
    start() { window.heard.push(this); }

    stop() { this.onend(); }

    abort() { this.isAborted = true; }

    say(transcript) {
      this.onstart();
      this.onresult({ results: [[{ transcript }]] });
      this.onend();
    }
  };
  window.webkitSpeechRecognition = window.SpeechRecognition;
}

export default async function check(open) {
  const app = await open({ data: sampleData((data) => data.lifeKinds.push({ id: 'book', name: '책 반납', group: 'other', aliases: [] })), init: fakeRecognition });
  const { page, dialog, button } = app;
  const toggle = page.locator('.voice > .voice-open');
  const words = page.locator('#voice-text');
  const listens = () => page.evaluate(() => window.heard.length);

  await app.add();
  await toggle.click();
  await words.fill('다음 주 화요일 오후 2시 30분 둘째 예시 의원');
  await app.look('1-words');
  await button('칸에 넣기').click();
  assert.equal(await page.locator('#clinicId option:checked').innerText(), '둘째 예시 의원');
  assert.deepEqual([await page.locator('#dueDate').inputValue(), await page.locator('#time').inputValue()], ['2026-12-29', '14:30']);
  assert.equal(await listens(), 0);

  // 병원도 납부도 아닌 말은 생활로 넣고, 직접 만든 종류를 찾는다.
  await app.menu('현황판');
  await app.add();
  await toggle.click();
  await words.fill('책 반납 이번 주 일요일 예시도서관 메모는 가족 책');
  await app.look('1-life');
  await button('칸에 넣기').click();
  assert.deepEqual([await page.locator('#lifeKindId option:checked').innerText(), await page.locator('#title').inputValue(), await page.locator('#dueDate').inputValue(), await page.locator('#memo').inputValue()], ['책 반납', '예시도서관', '2026-12-27', '가족 책']);
  // 부르는 다른 말을 적어 두면 그 말로도 찾는다. 다른 것과 겹치면 접어 둔 칸을 펼쳐 알리고 저장하지 않는다.
  await app.openAll();
  await button(/^생활 종류 관리/).click();
  await page.locator('main .row', { hasText: '책 반납' }).click();
  await page.locator('#life-kind-aliases').fill('책 돌려주기, 도서 반납');
  await app.look('1-alias-life');
  await button('수정 저장').click();
  await app.openAll();
  await button(/^병원 관리/).first().click();
  await page.locator('main .fold-button', { hasText: '둘째 예시 의원' }).click();
  await button('둘째 예시 의원 수정').click();
  await button(/^더 적기/).click();
  await page.locator('#clinic-aliases').fill('도서 반납');
  await button(/^더 적기/).click();
  await button('수정 저장').click();
  await app.has('도서 반납은 생활 종류 책 반납에 적어 둔 말입니다');
  assert.equal(await page.locator('#clinic-aliases').isVisible(), true);
  await app.look('1-alias-clinic');
  await page.locator('#clinic-aliases').fill('동네 치과');
  await button('수정 저장').click();
  await app.has('부르는 다른 말: 동네 치과');
  for (const [text, id, name] of [['도서 반납 이번 주 일요일', '#lifeKindId', '책 반납'], ['동네 치과 내일 오전 10시', '#clinicId', '둘째 예시 의원']]) {
    await app.menu('현황판');
    await app.add();
    await toggle.click();
    await words.fill(text);
    await button('칸에 넣기').click();
    assert.equal(await page.locator(`${id} option:checked`).innerText(), name);
  }
  await page.locator('#memo').click();
  // 구글 음성 인식을 고르지 않았으면 칸 옆의 말하기가 없다.
  assert.equal(await page.locator('.field-voice').count(), 0);

  // 동의하기 전에는 듣지 않는다.
  await app.openAll();
  await button(/^말로 등록/).click();
  await button('구글 음성 인식').click();
  await app.has('구글 서버로 전송됩니다', dialog);
  await app.look('2-consent');
  await dialog.getByRole('button', { name: '취소' }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem('lifeboard:direct-voice')), null);
  await button('구글 음성 인식').click();
  await dialog.getByRole('button', { name: '동의하고 사용' }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await listens(), 0);

  // 처음에는 3초쯤 기다리고, 여기서 고르면 바로 바뀐다. 아래의 시험은 바로 끝내는 것으로 한다.
  const waits = page.getByRole('group', { name: '말이 끊긴 뒤 기다리는 시간' });
  assert.equal(await waits.locator('[aria-pressed="true"]').innerText(), '3초쯤');
  await app.look('2-wait');
  await app.menu('현황판');
  await app.add();
  await toggle.click();
  await page.evaluate(() => window.heard.at(-1).say('관리비 10만원'));
  await app.has('이어서 말하세요');
  assert.equal(await listens(), 2);
  await app.look('2-more');
  await page.evaluate(() => window.heard.at(-1).say('30일까지'));
  assert.equal(await words.inputValue(), '관리비 10만원 30일까지');
  await page.locator('.voice-direct .voice-toggle').click();
  await app.has('예시 관리비', page.locator('.voice-found'));
  await toggle.click();
  await app.openAll();
  await button(/^말로 등록/).click();
  await waits.getByRole('button', { name: '바로' }).click();
  await app.has('말이 잠깐 끊기면 바로 끝납니다');

  await page.evaluate(() => { window.heard.length = 0; });
  await app.menu('현황판');
  await app.add();
  await toggle.click();
  assert.equal(await listens(), 1);
  await page.evaluate(() => window.heard.at(-1).say('관리비 10만원 30일까지'));
  assert.equal(await words.inputValue(), '관리비 10만원 30일까지');
  await app.look('3-heard');
  // 다른 화면으로 가면 마이크를 끈다.
  await page.locator('.voice-direct .voice-toggle').click();
  await app.menu('현황판');
  assert.ok(await page.evaluate(() => window.heard.at(-1).isAborted));

  // 누른 칸 옆의 말하기: 그 칸에 맞는 값으로 넣고, 알아듣지 못하면 적어 둔 값을 남긴다.
  const speak = page.locator('.field-voice');
  const heard = page.locator('.field-voice + .field-heard');
  const say = async (text) => {
    await speak.click();
    await page.evaluate((said) => window.heard.at(-1).say(said), text);
  };
  await page.locator('main').getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  const before = await listens();
  await page.locator('#visit-treatment-cost').click();
  assert.equal(await listens(), before, '칸을 눌러도 말하기를 누르기 전에는 듣지 않는다');
  await say('만 이천 원');
  assert.equal(await page.locator('#visit-treatment-cost').inputValue(), '12,000');
  await app.look('4-field');
  await say('안녕');
  await app.has('숫자를 찾지 못했습니다', heard);
  assert.equal(await page.locator('#visit-treatment-cost').inputValue(), '12,000');
  await page.locator('#visit-medicine-cost').click();
  assert.equal(await speak.count(), 1);
  // 직접 적기 시작하면 그만 듣고, 듣던 말은 넣지 않는다.
  await speak.click();
  await page.locator('#visit-medicine-cost').pressSequentially('8000');
  assert.ok(await page.evaluate(() => window.heard.at(-1).isAborted));
  assert.equal(await page.locator('#visit-medicine-cost').inputValue(), '8,000');
  await dialog.getByRole('button', { name: '닫기' }).click();

  // 좁은 칸은 아래에 둔다. 지난 일의 날짜는 지난날로 본다.
  await app.openAll();
  await button(/^혈압·혈당·검사/).first().click();
  await button('혈압 적기').click();
  await page.locator('#measure-high').click();
  await say('백이십팔');
  assert.equal(await page.locator('#measure-high').inputValue(), '128');
  await app.look('5-narrow');
  await page.locator('#measure-date').focus();
  await say('25일');
  assert.equal(await page.locator('#measure-date').inputValue(), '2026-12-25');
  await dialog.getByRole('button', { name: '닫기' }).click();

  // 말로 채우기: 한마디로 여러 칸을 채우고 저장은 하지 않는다. 접어 둔 칸을 채웠으면 펼친다.
  const fill = page.locator('.voice-fill .voice-toggle');
  const told = page.locator('.voice-fill .field-heard');
  const fillWith = async (text) => {
    await fill.click();
    await page.evaluate((said) => window.heard.at(-1).say(said), text);
  };
  const value = (id) => page.locator(id).inputValue();
  const opened = await listens();
  await button('혈압 적기').click();
  assert.equal(await listens(), opened, '창을 열어도 듣지 않는다');
  await app.look('6-fill-ready');
  const colorOf = (locator) => locator.evaluate((element) => getComputedStyle(element).backgroundColor);
  await fill.click();
  await page.waitForTimeout(300);
  assert.notEqual(await colorOf(fill), await colorOf(dialog.locator('.primary')), '듣는 동안에도 진한 버튼은 하나다');
  await app.look('6-fill-listening');
  await page.evaluate(() => window.heard.at(-1).stop());
  await page.evaluate(() => window.heard.at(-1).stop());
  await fillWith('128에 82 맥박 70');
  assert.deepEqual([await value('#measure-high'), await value('#measure-low'), await value('#measure-pulse')], ['128', '82', '70']);
  await app.has('채운 칸: 위 혈압, 아래 혈압, 맥박', told);
  await app.look('6-fill');
  await fillWith('130');
  await app.has('혈압의 숫자를 정하지 못해', told);
  assert.equal(await value('#measure-high'), '128');
  await fill.click();
  await page.locator('#measure-high').pressSequentially('1');
  assert.ok(await page.evaluate(() => window.heard.at(-1).isAborted));
  await fill.click();
  await dialog.getByRole('button', { name: '닫기' }).click();
  await page.waitForFunction(() => window.heard.at(-1).isAborted);
  await app.menu('현황판');
  await page.locator('main').getByRole('button', { name: '예시 의원 다녀왔어요?', exact: true }).click();
  await fillWith('진료비 만 이천 원 약값 팔천 원 들은 말 물을 자주 마시기');
  assert.deepEqual([await value('#visit-treatment-cost'), await value('#visit-medicine-cost'), await value('#visit-advice')], ['12,000', '8,000', '물을 자주 마시기']);
  await app.look('7-fill-visit');
  await dialog.getByRole('button', { name: '닫기' }).click();

  // 찾기 칸에도 말로 넣는다.
  await app.menu('일정');
  if (!await page.locator('#search').isVisible()) await button('목록').click();
  await page.locator('#search').click();
  await app.look('8-search-ready');
  await say('둘째 예시 의원 찾아 줘');
  assert.equal(await value('#search'), '둘째 예시 의원');
  await app.look('8-search');
  await app.openAll();
  await page.locator('#find').click();
  await say('글씨 크기');
  assert.equal(await value('#find'), '글씨 크기');
  await app.look('8-find');

  // 현황판의 말로 찾기: 누르면 바로 듣고 결과를 보여준다. 저절로 열지 않고, 다른 화면으로 가면 그만 듣는다.
  const find = page.locator('main .speak-to-find');
  await app.menu('현황판');
  await app.look('9-board');
  // 풍선은 닫을 때까지만 보인다.
  const tip = page.locator('.mic-tip');
  await app.has('마이크를 누르고', tip);
  assert.ok((await tip.boundingBox()).width > (await page.locator('.board').boundingBox()).width - 2, '풍선이 현황판의 폭을 다 쓴다');
  await tip.getByRole('button', { name: '닫기' }).click();
  await app.menu('일정');
  await app.menu('현황판');
  assert.equal(await tip.count(), 0);
  // 마이크가 있어도 맨 위는 한 줄이고, 가장 큰 글자에서도 화면을 벗어나지 않는다.
  const head = (await page.locator('.menu-head').boundingBox()).height;
  assert.ok(head < 40, `현황판의 맨 위가 한 줄이 아니다: ${head}`);
  assert.equal(await find.getAttribute('aria-label'), '말로 찾기');
  await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
  await app.look('9-board-large');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  const count = await listens();
  await find.click();
  assert.equal(await listens(), count + 1);
  assert.equal(await app.title(), '전체');
  assert.equal(await value('#find'), '');
  assert.notEqual(await page.evaluate(() => document.activeElement.id), 'find', '자판을 열지 않는다');
  await app.look('9-listening');
  await page.evaluate(() => window.heard.at(-1).say('백업하고 싶어'));
  await app.has('백업과 복원', page.locator('.find-results'));
  assert.equal(await app.title(), '전체');
  await app.look('9-found');
  await app.menu('현황판');
  await find.click();
  await app.menu('현황판');
  assert.ok(await page.evaluate(() => window.heard.at(-1).isAborted));
  // 구글 음성 인식을 끄면 버튼이 없다.
  await app.openAll();
  await button(/^말로 등록/).click();
  await button(/^키보드/).click();
  await app.menu('현황판');
  assert.equal(await find.count(), 0);
  await app.openAll();
  await button(/^말로 등록/).click();
  await button(/^구글/).click();
  if (await dialog.count()) await dialog.locator('.primary').click();

  // 약 이름과 비밀번호처럼 잘못 들으면 안 되는 칸에는 두지 않는다.
  await app.openAll();
  await button(/^약 관리/).first().click();
  await button('새 약 추가').click();
  await page.locator('#medicine-name').click();
  assert.equal(await speak.count(), 0);
}
