// 글자 크기와 모서리는 정한 것만 쓴다(docs/DESIGN.md의 8절).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const css = readFileSync(new URL('../css/style.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const design = readFileSync(new URL('../docs/DESIGN.md', import.meta.url), 'utf8');
const tokens = Object.fromEntries([...css.matchAll(/(--(?:size|round)[a-z-]*): ([\d.]+)rem;/g)].map(([, name, value]) => [name, Number(value) * 16]));
/** 규칙마다 { 선택자, 값 }. */
const uses = (property) => [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) =>
  [...body.matchAll(new RegExp(`(?:^|[;\\s])${property}:\\s*([^;]+)`, 'g'))].map(([, value]) => ({ selector: selector.trim(), value: value.trim() })));

test('정한 크기는 디자인 문서의 표와 같다', () => {
  assert.deepEqual(tokens, {
    '--size-small': 14, '--size-note': 16, '--size-body': 17, '--size-title': 18, '--size-large': 20, '--size-heading': 24, '--size-number': 28,
    '--round-mark': 4, '--round-small': 8, '--round-button': 14, '--round': 18,
  });
  for (const [name, size] of Object.entries(tokens)) assert.ok(design.includes(`\`${name}\` | ${size}px |`), name);
});

test('글자 크기는 정한 것만 쓴다', () => {
  // 글자를 키우는 설정, 커지지 않는 그림 안의 글자는 따로 정한다.
  const others = ['[data-size="large"] 110%', '[data-size="larger"] 120%', '[data-size="largest"] 130%', '.measure-chart text min(var(--size-note), 18px)', '.compare-chart text min(var(--size-note), 18px)', '.sun text 16px', '.pay-chart text min(var(--size-note), 18px)'];
  const found = uses('font-size');
  assert.ok(found.length > 30);
  const named = (value) => /^var\(--size-[a-z]+\)$/.test(value) && value.slice(4, -1) in tokens;
  assert.deepEqual(found.filter(({ value }) => !named(value)).map(({ selector, value }) => `${selector} ${value}`), others);
  assert.deepEqual(uses('font').map(({ value }) => value).filter((value) => value !== 'inherit' && !value.startsWith('var(--size-body)/')), []);
});

test('14px는 저작권 표시에만 쓴다', () => {
  assert.deepEqual(uses('font-size').filter(({ value }) => value === 'var(--size-small)').map(({ selector }) => selector), ['.copyright']);
});

test('색은 이름으로만 쓴다', () => {
  // 이름을 정하는 곳(--이름), 종류의 그림 네모, 약과 해의 그림, 그림자와 창 뒤의 어두운 막은 뺀다.
  const pictures = /^\.(?:sun|look)\b/;
  const found = [...css.matchAll(/([^{};]+)\{([^{}]*)\}/g)].flatMap(([, selector, body]) => body.split(';')
    .filter((line) => /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl)a?\(/i.test(line) && !/^\s*(?:--|box-shadow:)/.test(line))
    .map((line) => `${selector.trim()} ${line.trim()}`));
  assert.deepEqual(found.filter((line) => !pictures.test(line)), ['dialog::backdrop background: rgb(0 0 0 / 0.5)']);
});

test('모서리는 정한 것만 쓴다', () => {
  // 앱 아이콘과 해 그림은 그림의 크기에 맞춘다.
  const pictures = ['.app-icon 0.375rem', '.sun 1.375rem', '.lock-body h1 .app-icon 1.0625rem', '.story img 1.375rem'];
  const found = uses('border-radius');
  assert.ok(found.length > 30);
  const named = (value) => value === '0' || value === '50%' || (/^var\(--round[a-z-]*\)$/.test(value) && value.slice(4, -1) in tokens);
  assert.deepEqual(found.filter(({ value }) => !named(value)).map(({ selector, value }) => `${selector} ${value}`), pictures);
});

test('오늘 복용의 해는 앱 아이콘과 하늘, 언덕, 해가 같다', () => {
  const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
  const icon = read('../icons/icon.svg');
  const colors = [...icon.matchAll(/fill="(#[0-9a-f]{6})"/g)].map((match) => match[1]);
  const sun = [css.match(/--sun-sky: (#[0-9a-f]{6})/)[1], ...[1, 2, 3].map((nth) => css.match(new RegExp(`\\.sun-hills path:nth-child\\(${nth}\\) \\{ fill: (#[0-9a-f]{6})`))[1]), css.match(/\.sun-disc \{ fill: (#[0-9a-f]{6})/)[1]];
  assert.deepEqual(sun, colors);
  for (const [, hill] of icon.matchAll(/<path d="(M0 [^"]+)" fill/g)) assert.ok(read('../js/ui/sun.js').includes(hill), hill);
});

test('아래 메뉴는 카드와 다른 색이고 디자인 문서의 표와 같다', () => {
  const pair = (name) => css.match(new RegExp(`${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\)`)).slice(1);
  const [nav, card] = [pair('--nav'), pair('--surface')];
  assert.notDeepEqual(nav, card);
  assert.ok(nav.every((color, index) => color !== card[index]));
  assert.ok(design.includes(`\`--nav\` | \`${nav[0]}\` | \`${nav[1]}\` |`));
});
