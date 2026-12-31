// 말로 등록할 때의 칸 목록. 하루챙김에만 있는 말은 여기에 적고, 어느 앱에서나 쓰는 말은 js/voice/words.js에 적는다.
// 목록의 모양은 js/voice/sentence.js의 맨 위에 있다.

import { SAME_KINDS, TELLING_WORDS } from './life.js';
import { payKindOf } from './payees.js';

const VISIT_WORDS = /병원|의원|예약|진료|검진|내원|방문|치과|안과|내과|외과/;
const PAYMENT_WORDS = /납부|고지서|공과금|요금|세금|이체|[가-힣](?:세|비|료)(?=[\s,.은는]|$)/;
/** 병원에 낸 돈. 납부로 보지 않는다. */
const VISIT_COST = /(?:진료|병원|치료)비/g;
/** 약은 이름을 잘못 알아들으면 위험하므로 말로 등록하지 않는다. */
const MEDICINE_WORDS = /약국|처방|복용|(?<![가-힣])약(?=[\s을은이]|$)/;
/** 납부 대상을 부르는 다른 말. [말하는 말, 등록해 둔 말] */
const PAYEE_WORDS = [[/핸드폰|휴대\s*전화/g, '휴대폰']];
/** "보험료"와 "전기세"로 말해도 "보험"과 "전기"로 등록한 것을 찾는다. */
const FEE = /(?:요금|세|비|료)$/;

const memo = { name: 'memo', type: 'memo', label: '메모' };
const time = { name: 'time', type: 'time', label: '시간' };

/** label은 찾은 것을 보여줄 이름, source는 고르는 칸에서 찾지 못했을 때 알릴 곳이다. */
export const speechPlan = (data) => ({
  refuse: MEDICINE_WORDS,
  common: ['의원', '병원', '예약', '방문', '납부', '진료', '요금'],
  kinds: [
    { key: 'visit', hints: VISIT_WORDS, ignore: VISIT_COST, fields: [
      { name: 'clinicId', type: 'choice', isRequired: true, label: '병원', source: '병원', options: data.clinics },
      { name: 'dueDate', type: 'date', isRequired: true, label: '방문일' }, time,
      { name: 'repeat', type: 'repeat', label: '반복' }, memo,
    ] },
    { key: 'payment', hints: PAYMENT_WORDS, ignore: VISIT_COST, fields: [
      { name: 'payeeId', type: 'choice', isRequired: true, label: '납부 대상', source: '납부 대상', alike: PAYEE_WORDS, suffix: FEE,
        options: data.payees.map((payee) => ({ id: payee.id, name: payee.name, aliases: payee.aliases, also: payKindOf(data, payee)?.name })) },
      { name: 'dueDate', type: 'date', isRequired: true, label: '납부기한' },
      { name: 'amount', type: 'money', label: '금액' },
      { name: 'repeat', type: 'repeat', label: '내는 주기' }, memo,
    ] },
    { key: 'life', isRest: true, drop: ['생활'], fields: [
      { name: 'lifeKindId', type: 'choice', isRequired: true, label: '무슨 일', source: '생활 종류', match: 'words', similar: SAME_KINDS, keep: TELLING_WORDS, options: data.lifeKinds },
      { name: 'title', type: 'rest', label: '누구·무엇' },
      { name: 'dueDate', type: 'date', isRequired: true, label: '날짜' }, time,
      { name: 'repeat', type: 'repeat', label: '반복' }, memo,
    ] },
  ],
});
