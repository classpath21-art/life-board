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
  // 처음에는 네 묶음이 접혀 있어 도구와 함께 한 화면에 들어온다.
  await app.menu('전체');
  const groups = page.locator('.settings .fold-button');
  assert.deepEqual(await page.locator('.settings .fold-title').allInnerTexts(), ['적고 보는 것 7개', '하루챙김 관리 7개', '환경 설정 8개', '앱 정보 5개']);
  assert.deepEqual(await groups.evaluateAll((all) => all.map((group) => group.getAttribute('aria-expanded'))), ['false', 'false', 'false', 'false']);
  const [last, nav] = [await groups.last().boundingBox(), await page.locator('.nav').boundingBox()];
  if (page.viewportSize().width < 600) assert.ok(last.y + last.height <= nav.y, '한 화면에 들어오지 않습니다');
  await app.look('1-folded');
  await app.openAll();
  await app.look('1-settings');
  const pages = [
    ['병원 관리'], ['약 관리'], ['혈압·혈당·검사'], ['납부 대상 관리'], ['연금 관리'], ['복용 시간 정하기', '복용 시간'], ['복용 기록'], ['칼로리·당 찾기'],
    ['생활 종류 관리'], ['일기·아이디어·나들이'], ['실손보험 청구'], ['한 해 의료비 정리'], ['가스비와 지침'], ['화면 밝기'], ['글자체와 크기'], ['오늘 복용의 해 그림'], ['자주 쓰는 것'], ['접기와 펼치기'], ['말로 등록'], ['읽어 주기'], ['앱 잠금'], ['백업과 복원'], ['사용 방법'], ['알아 두세요'], ['버전'],
  ];
  assert.equal(await page.locator('.settings .row').count(), pages.length + 2); // 이야기와 설치는 따로 본다.
  assert.deepEqual(await page.locator('.tool strong').allInnerTexts(), ['복용 기록', '칼로리·당 찾기', '백업과 복원', '사용 방법']);
  const drawing = (locator) => locator.locator('path').first().getAttribute('d');
  const titleIcon = page.locator('h1 .icon');
  for (const [label, title = label] of pages) {
    const opener = page.locator('.settings .row').filter({ has: page.locator(`strong:text-is("${label}")`) });
    const picture = await drawing(opener);
    const color = await opener.locator('.icon-badge').getAttribute('class');
    await opener.click();
    assert.equal(await app.title(), title);
    // 제목 앞의 그림은 누른 줄의 그림과 같다.
    assert.equal(await drawing(titleIcon), picture, title);
    assert.equal(await page.locator('h1 .icon-badge').getAttribute('class'), color, title);
    // 나가는 버튼은 제목 바로 위에 하나만 있고, 돌아갈 곳의 이름이 적혀 있다.
    const back = page.locator('.back-to');
    assert.equal(await back.innerText(), '전체', title);
    assert.ok((await back.boundingBox()).y < (await page.locator('h1').boundingBox()).y, title);
    assert.equal(await page.locator('main').getByText(/^(전체로|돌아가기|뒤로)$/).count(), 0, title);
    assert.equal(await page.locator('.nav [aria-current]').innerText(), '전체', title);
    // 안쪽 화면의 맨 위에는 그 화면의 색과 낮은 언덕만 있고 해는 없다.
    assert.deepEqual([await page.locator('.scene').count(), await page.locator('.sun-rise').count()], [1, 0], title);
    assert.ok(color.includes((await page.locator('.scene').getAttribute('class')).match(/tone-\w+/)[0]), title);
    await app.look(`2-${label.replaceAll(' ', '')}`);
    await back.click();
    assert.equal(await app.title(), '전체');
  }

  // 안쪽 화면을 밀면 나가는 버튼과 이름이 따라오고, 올라가면 사라진다. 메뉴의 화면에는 없다.
  const bar = page.locator('.top-bar');
  await app.openAll();
  await page.evaluate(() => scrollTo(0, 600));
  await page.waitForTimeout(100);
  assert.equal(await bar.isVisible(), false);
  await button(/^생활 종류 관리/).click();
  assert.equal(await bar.isVisible(), false);
  const headColor = await page.locator('.scene').evaluate((top) => getComputedStyle(top).backgroundColor);
  await page.evaluate(() => scrollTo(0, 600));
  await bar.waitFor();
  assert.equal(await app.text(bar), '전체 생활 종류 관리');
  assert.equal(await bar.evaluate((top) => getComputedStyle(top).backgroundColor), headColor);
  assert.ok((await bar.boundingBox()).height <= 57);
  assert.equal(await bar.locator('.top-picture path').first().getAttribute('d'), await page.locator('h1 .icon path').first().getAttribute('d'));
  await app.look('2-top-bar');
  await page.evaluate(() => scrollTo(0, 0));
  await bar.waitFor({ state: 'hidden' });
  await page.evaluate(() => scrollTo(0, 600));
  await bar.getByRole('button', { name: '전체 화면으로 돌아가기' }).click();
  assert.equal(await app.title(), '전체');
  assert.equal(await bar.isVisible(), false);

  // 하루챙김 이야기는 줄과 제목 앞에 앱 아이콘을 쓴다.
  const story = button(/^하루챙김 이야기/);
  assert.match(await story.locator('img').getAttribute('src'), /icon\.svg$/);
  await story.scrollIntoViewIfNeeded();
  await app.look('2-story-row');
  await story.click();
  assert.equal(await app.title(), '하루챙김 이야기');
  await app.has('오늘 하나를 챙기면, 그것이 하루의 빛이 됩니다.');
  await app.has('하루챙김 Life Board 오늘 하나를');
  assert.deepEqual(await page.locator('main dt:visible').allInnerTexts(), ['해', '체크', '살구색 한 줄기', '초록 언덕', '재촉하지 않습니다', '평가하지 않습니다', '쉽게 씁니다']);
  assert.ok(await page.locator('.story img').evaluate((image) => image.complete && image.naturalWidth > 0));
  assert.equal(await page.locator('.story p').last().evaluate((text) => getComputedStyle(text).borderTopWidth), '0px');
  await app.look('2-story');
  await page.goBack();

  // 메뉴의 화면은 아래 메뉴와 같은 그림이고, 앱 이름을 되풀이하지 않는다. 제목과 같은 줄의 오른쪽 같은 높이에 오늘 날짜가 있다.
  const places = [];
  for (const label of ['일정', '지출', '연금', '현황판', '전체']) {
    const tab = page.locator('.nav').getByRole('button', { name: label });
    await tab.click();
    assert.equal(await drawing(titleIcon), await drawing(tab), label);
    assert.equal(await page.locator('.page-head:visible').innerText().then((text) => /하루챙김|Life Board/.test(text)), false, label);
    assert.equal(await page.locator('.today-date').innerText(), '2026년 12월 27일 (일)', label);
    const [title, date] = [await page.locator('h1').boundingBox(), await page.locator('.today-date').boundingBox()];
    assert.ok(date.x >= title.x + title.width && date.y < title.y + title.height, label);
    places.push(Math.round(date.y));
    assert.equal(await page.locator('.sun-rise').count(), 1, label);
    assert.equal(await page.locator('.scene').evaluate((top) => getComputedStyle(top).backgroundColor), await page.locator('meta[name="theme-color"]').first().getAttribute('content'), label);
    assert.equal(await page.locator('.today-date').evaluate((text) => getComputedStyle(text).fontSize), '16px');
    await app.look(`2-menu-${label}`);
  }
  assert.equal(new Set(places).size, 1);
  // 글자를 두 배로 키워도 겹치거나 넘치지 않는다.
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  const [bigTitle, bigDate] = [await page.locator('h1').boundingBox(), await page.locator('.today-date').boundingBox()];
  assert.ok(bigDate.y >= bigTitle.y + bigTitle.height || bigDate.x >= bigTitle.x + bigTitle.width);
  assert.ok(bigDate.x >= 0 && bigDate.x + bigDate.width <= page.viewportSize().width);
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });

  await button(/^화면 밝기/).click();
  await button('어둡게').click();
  await app.look('3-dark');
  await button('밝게').click();
  await app.look('4-light');
  await button('전체 화면으로 돌아가기').click();

  // 질문마다 답이 펼쳐지고 바로 가기가 다른 화면을 연다.
  await button(/^사용 방법/).first().click();
  await button(/^버튼 모양의 뜻/).click();
  assert.equal(await app.title(), '버튼 모양의 뜻');
  const folds = page.locator('main .fold-button');
  assert.deepEqual(await folds.evaluateAll((all) => all.map((fold) => fold.getAttribute('aria-expanded'))), ['true', 'false', 'false', 'false']);
  await app.look('4-guide');
  for (const index of [1, 2, 3]) await folds.nth(index).click();
  // 보기는 누를 수 없다.
  assert.equal(await page.getByRole('img', { name: /^보기: / }).count(), 25);
  assert.deepEqual(await page.locator('.guide-sample :is(button, input)').evaluateAll((all) => all.filter((sample) => {
    sample.focus();
    const { left, top, width, height } = sample.getBoundingClientRect();
    return document.activeElement === sample || document.elementFromPoint(left + width / 2, top + height / 2) === sample;
  }).length), 0);
  await folds.nth(1).evaluate((fold) => fold.scrollIntoView());
  await app.look('4-guide-move');
  await folds.nth(3).evaluate((fold) => fold.scrollIntoView());
  await app.look('4-guide-colors');
  await button('사용 방법 화면으로 돌아가기').click();
  await app.look('4-help');
  assert.deepEqual(await page.locator('main .fold-title').allInnerTexts(), ['일정과 약 28개', '지출과 연금 17개', '화면과 설정 8개', '백업과 보안 10개']);
  for (const group of await page.locator('main .fold-button').all()) await group.click();
  const questions = page.locator('.help details');
  for (let index = 0; index < await questions.count(); index += 1) {
    await questions.nth(index).locator('summary').click();
    if (index === 0) await app.look('4-help-open');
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
  await button('전체 화면으로 돌아가기').click();
  await button(/^알아 두세요/).click();
  await page.getByText('저장 보호: 켜짐').waitFor();
  await app.has('하루챙김 (Life Board)', page.locator('.app-name'));
  assert.ok(await page.locator('.app-name img').evaluate((image) => image.complete && image.naturalWidth > 0));
  await app.look('5-about');

  // 지킬 것이 없으면 요청하지 않고, 일정이 생기면 요청한다. 거절되면 꺼짐이라고 쓴다.
  const empty = await open({ init: () => {
    window.keepAsked = 0;
    Object.defineProperty(navigator, 'storage', { value: { persisted: async () => false, persist: async () => { window.keepAsked += 1; return false; } } });
  } });
  await empty.openAll();
  assert.equal(await empty.page.evaluate(() => window.keepAsked), 0);
  await empty.page.evaluate((text) => localStorage.setItem('lifeboard:data', text), JSON.stringify(sampleData()));
  await empty.menu('현황판');
  assert.equal(await empty.page.evaluate(() => window.keepAsked), 1);
  await empty.openAll();
  await empty.button(/^알아 두세요/).click();
  await empty.page.getByText('저장 보호: 아직 꺼짐').waitFor();
  await empty.look('5-not-kept');

  // 자정이 지나면 열어 둔 메뉴 화면의 오늘 날짜도 바뀐다.
  let day = 28;
  for (const label of ['일정', '전체']) {
    await empty.menu(label);
    await empty.page.clock.setSystemTime(new Date(`2026-12-${day}T00:00:30+09:00`));
    await empty.page.clock.runFor(16000);
    assert.ok((await empty.page.locator('.today-date').innerText()).startsWith(`2026년 12월 ${day}일`), label);
    day += 1;
  }
}
