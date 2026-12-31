// 말로 채우기: 혈압·혈당 적기와 방문 기록에서 말할 만한 말투의 표. 새로 알아듣게 한 말은 여기에 더한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { speechForms } from '../js/rules/speech-plan.js';
import { readForm } from '../js/voice/form.js';

const today = '2027-01-01'; // 금요일
const read = (kind, text) => readForm(text, speechForms[kind].form, today);
const bp = { high: '128', low: '82' };

const SAID = {
  pressure: [
    [speechForms.pressure.example, { ...bp, pulse: '70' }], ['128에 82', bp], ['백이십팔에 팔십이', bp], ['128/82 맥박은 70', { ...bp, pulse: '70' }],
    ['위 128 아래 82', bp], ['혈압 위 128 아래 82', bp], ['맥박 70 128에 82', { ...bp, pulse: '70' }], ['음 혈압은 128에 82이고 맥박이 72예요', { ...bp, pulse: '72' }],
    ['어제 저녁 8시에 병원에서 잰 거 130에 85 메모는 약 먹기 전', { high: '130', low: '85', place: 'clinic', date: '2026-12-31', time: '20:00', memo: '약 먹기 전' }],
    ['집에서 오전 7시 121에 79', { high: '121', low: '79', place: 'home', time: '07:00' }], ['메모는 어지러움', { memo: '어지러움' }], ['안녕', {}],
  ],
  sugar: [
    [speechForms.sugar.example, { timing: 'before', value: '110' }], ['식후 두 시간 150', { timing: 'after', value: '150' }], ['밥 먹고 2시간 뒤에 145', { timing: 'after', value: '145' }],
    ['혈당 98 공복', { timing: 'before', value: '98' }], ['당이 120', { value: '120' }],
  ],
  visit: [
    [speechForms.visit.example, { treatmentCost: '12000', medicineCost: '8000' }], ['진료비 12,000원 약국에서 8,000원', { treatmentCost: '12000', medicineCost: '8000' }],
    ['약값 팔천 진료비 만 오천', { treatmentCost: '15000', medicineCost: '8000' }], ['진료비는 15000원이고 약값은 7,400원 혈압 128에 82', { treatmentCost: '15000', medicineCost: '7400', ...bp }],
    ['진료비 오천이백 원 나왔고 들은 말 다음에 피검사 하자고 함', { treatmentCost: '5200', advice: '다음에 피검사 하자고 함' }], ['만 이천 원', {}],
  ],
};

test('평소 말투로 말해도 창의 칸에 나눠 넣는다', () => {
  for (const [kind, table] of Object.entries(SAID)) for (const [text, values] of table) assert.deepEqual([read(kind, text).values, read(kind, text).unclear], [values, []], text);
});

test('숫자를 정할 수 없으면 넣지 않고 알린다', () => {
  for (const text of ['128', '12882', '128에 82에 70', '육십이요']) assert.deepEqual([read('pressure', text).values, read('pressure', text).unclear], [{}, ['혈압']], text);
  assert.deepEqual(read('visit', '진료비').unclear, ['진료비']);
  assert.equal(read('pressure', '3시에 128에 82').timeGuessed, true);
});
