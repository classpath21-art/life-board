// 말로 등록: 키보드 마이크로 적은 글자, 구글 음성 인식의 동의와 듣기. 음성 인식은 흉내 낸 것으로 바꾼다.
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
  const app = await open({ data: sampleData(), init: fakeRecognition });
  const { page, dialog, button } = app;
  const toggle = page.locator('.voice > .voice-toggle');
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

  // 동의하기 전에는 듣지 않는다.
  await app.menu('전체');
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
}
