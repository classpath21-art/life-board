// 버전 기록: 번호와 날짜의 순서, 개수.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CURRENT, VERSIONS } from '../js/data/versions.js';
import { isValidDate } from '../js/rules/dates.js';

test('버전은 새것부터 번호가 줄고 날짜가 거꾸로 가지 않는다', () => {
  assert.equal(CURRENT, VERSIONS[0]);
  assert.ok(VERSIONS.length <= 10);
  VERSIONS.forEach(({ number, date, title, text }, index) => {
    assert.ok(Number.isInteger(number) && isValidDate(date) && text.trim() !== '', String(number));
    // 접혀 있을 때 한 줄로 보이는 요약.
    assert.ok(title?.trim() && title.length <= 20, `${number}의 요약은 20자까지입니다`);
    const older = VERSIONS[index + 1];
    if (older) assert.ok(number > older.number && date >= older.date, String(number));
  });
});
