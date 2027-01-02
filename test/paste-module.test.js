// 붙여넣어 채우기 모듈(js/paste/)이 하루챙김을 모르고 혼자 움직이는지 본다.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { readRecords } from '../js/paste/records.js';

const root = new URL('../js/paste/', import.meta.url);
const files = readdirSync(root).filter((file) => file.endsWith('.js'));
const TODAY = '2027-01-02';
const income = (text) => readRecords(text, TODAY, { isIncome: true }).rows.map(({ date, amount, choices }) => [date, amount ?? choices ?? null]);

test('모듈은 하루챙김의 파일을 가져다 쓰지 않는다', () => {
  assert.deepEqual(files, ['ask.js', 'box.js', 'records.js', 'words.js']);
  for (const file of files) {
    const code = readFileSync(new URL(file, root), 'utf8');
    const imports = [...code.matchAll(/from '([^']+)'/g)].map(([, path]) => path);
    // 날짜 계산만 함께 쓴다. 다른 앱으로 옮길 때는 dates.js도 옮긴다.
    assert.deepEqual(imports.filter((path) => !/^\.\/[a-z]+\.js$/.test(path) && path !== '../rules/dates.js'), [], file);
    // 읽은 글을 저장하거나 보내지 않는다.
    assert.doesNotMatch(code, /localStorage|indexedDB|fetch\(|XMLHttpRequest|sendBeacon|innerHTML/, file);
    // 영수증에 적히는 이름(납부액 같은)은 words.js에만 있다.
    if (file !== 'words.js') assert.doesNotMatch(code.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''), /병원|약국|방문|납부|연금|생활|하루챙김|clinic|payee|medicine|pension/i, `${file}에 앱의 말이 있다`);
  }
});

test('받은 돈을 찾으면 입금을 읽고 출금, 수수료, 잔액은 빼며, 이름이 없으면 묻는다', () => {
  assert.deepEqual(income('12/24 09:00 입금 600,000원 예시공단 잔액 1,234,567원\n11/25 09:00 입금 590,000원 예시공단 잔액 634,567원'), [['2026-12-24', 600000], ['2026-11-25', 590000]]);
  assert.deepEqual(income('2026.12.24 09:00\n예시공단\n600,000원\n2026.12.20 10:00\n예시마트\n-45,000원\n2026.11.25 09:00\n예시공단\n590,000원'), [['2026-12-24', 600000], ['2026-12-20', null], ['2026-11-25', 590000]]);
  assert.deepEqual(income('거래일시 2026-12-24 09:00\n지급액 600,000원\n수수료 1,000원\n거래일시 2026-11-25 09:00\n지급액 590,000원\n수수료 1,000원'), [['2026-12-24', 600000], ['2026-11-25', 590000]]);
  assert.deepEqual(income('2026-12-24 예시공단 600,000 1,234,567\n2026-11-25 예시공단 590,000 634,567'), [['2026-12-24', [600000, 1234567]], ['2026-11-25', [590000, 634567]]]);
  // 낸 돈을 찾으면 같은 글에서 출금을 읽는다.
  assert.equal(readRecords('12/24 09:00 출금 45,000원 예시가스 잔액 1,234,567원', TODAY).rows[0].amount, 45000);
});
