// 설정: 들어가는 화면들, 화면 밝기, 사용 방법의 답과 바로 가기, 저장 보호.
import assert from 'node:assert/strict';
import { sampleData } from '../data.js';

// 저장 보호를 브라우저가 들어준 것처럼 한다.
function fakeStorage() {
  window.keepAsked = 0;
  let isKept = false;
  Object.defineProperty(navigator, 'storage', { value: {
    persisted: async () => isKept,
    persist: async () => {
      window.keepAsked += 1;
      isKept = true;
      return true;
    },
  } });
}

export default async function check(open) {
  const app = await open({ data: sampleData(), init: fakeStorage });
  const { page, button } = app;
  await app.menu('전체');
  await app.look('1-settings');
  const pages = [
    ['병원 관리'], ['약 관리'], ['납부 대상 관리'], ['연금 관리'], ['복용 시간 정하기', '복용 시간'], ['복용 기록'], ['칼로리·당 찾기'],
    ['화면 밝기'], ['말로 등록'], ['앱 잠금'], ['백업과 복원'], ['사용 방법'], ['알아 두세요'],
  ];
  assert.equal(await page.locator('.settings .row, .settings .tool').count(), pages.length);
  const drawing = (locator) => locator.locator('path').first().getAttribute('d');
  const titleIcon = page.locator('h1 .icon');
  for (const [label, title = label] of pages) {
    const opener = button(new RegExp(`^${label}`));
    const picture = await drawing(opener);
    const color = await opener.locator('.icon-badge').getAttribute('class');
    await opener.click();
    assert.equal(await app.title(), title);
    // 제목 앞의 그림은 누른 줄의 그림과 같다.
    assert.equal(await drawing(titleIcon), picture, title);
    assert.equal(await page.locator('h1 .icon-badge').getAttribute('class'), color, title);
    await app.look(`2-${label.replaceAll(' ', '')}`);
    await page.goBack();
    assert.equal(await app.title(), '전체');
  }

  // 메뉴의 화면은 아래 메뉴와 같은 그림이고, 현황판에는 앱 아이콘도 나온다.
  for (const label of ['일정', '지출', '연금', '전체', '현황판']) {
    const tab = page.locator('.nav').getByRole('button', { name: label });
    await tab.click();
    assert.equal(await drawing(titleIcon), await drawing(tab), label);
  }
  assert.ok(await page.locator('.brand img').evaluate((image) => image.decode().then(() => image.naturalWidth > 0)));
  await app.menu('전체');

  await button(/^화면 밝기/).click();
  await button('어둡게').click();
  await app.look('3-dark');
  await button('밝게').click();
  await app.look('4-light');
  await button('전체로').click();

  // 질문마다 답이 펼쳐지고 바로 가기가 다른 화면을 연다.
  await button(/^사용 방법/).click();
  const questions = page.locator('.help details');
  for (let index = 0; index < await questions.count(); index += 1) {
    await questions.nth(index).locator('summary').click();
    await questions.nth(index).getByRole('button').click();
    assert.notEqual(await app.title(), '사용 방법');
    await page.goBack();
    assert.equal(await app.title(), '사용 방법');
  }

  // 음식 자료의 원문 주소는 누를 수 없는 글자로만 있다.
  const sources = questions.filter({ hasText: '음식 값과 하루 기준은' });
  await sources.evaluate((element) => { element.open = true; element.scrollIntoView(); });
  assert.equal(await sources.locator('.address:visible').count(), 5);
  assert.equal(await page.locator('.help a').count(), 0);
  await app.look('5-sources');

  // 화면을 여러 번 옮겨도 한 번만 요청한다.
  assert.equal(await page.evaluate(() => window.keepAsked), 1);
  await page.goBack();
  await button(/^알아 두세요/).click();
  await page.getByText('저장 보호: 켜짐').waitFor();

  // 지킬 것이 없으면 요청하지 않고, 일정이 생기면 요청한다. 거절되면 꺼짐이라고 쓴다.
  const empty = await open({ init: () => {
    window.keepAsked = 0;
    Object.defineProperty(navigator, 'storage', { value: { persisted: async () => false, persist: async () => { window.keepAsked += 1; return false; } } });
  } });
  await empty.menu('전체');
  assert.equal(await empty.page.evaluate(() => window.keepAsked), 0);
  await empty.page.evaluate((text) => localStorage.setItem('lifeboard:data', text), JSON.stringify(sampleData()));
  await empty.menu('현황판');
  assert.equal(await empty.page.evaluate(() => window.keepAsked), 1);
  await empty.menu('전체');
  await empty.button(/^알아 두세요/).click();
  await empty.page.getByText('저장 보호: 아직 꺼짐').waitFor();
  await empty.look('5-not-kept');
}
