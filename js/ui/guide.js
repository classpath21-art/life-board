// 버튼 모양의 뜻 화면. 보기는 앱의 버튼을 만드는 함수로 그려 모양이 바뀌면 함께 바뀐다. 규칙은 docs/DESIGN.md에 있다.

import { button, h } from './dom.js';
import { createFoldState, foldLine, foldText, foldToggle } from './fold.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { ASK_LABEL, completeButton, kindBadge, kindIcon, statusText } from './kind.js';
import { mustBadge } from './must.js';
import { rayDot } from './ray.js';
import { goTo, rowAction } from './row.js';

const nothing = () => {};

const toggle = (label, isOpen) => {
  const element = foldToggle(label, h('div', { id: 'guide-area', hidden: true }), nothing);
  element.setAttribute('aria-expanded', String(isOpen));
  return element;
};

// 묶음의 제목, 짧은 설명, 줄. 한 줄은 보기, 보기의 이름, 제목, 설명이다.
const groups = () => [
  ['누르는 버튼', '저장, 기록, 수정, 삭제', [
    [button('저장', nothing, { class: 'primary' }), '진한 저장 버튼', '가장 중요한 일', '화면에서 하나만 진합니다.'],
    [completeButton(ASK_LABEL.payment, nothing), '옅은 초록 바탕의 납부했어요? 버튼', '했는지 묻는 것', '물음표가 있으면 아직입니다. 했으면 누르세요.'],
    [button('수정', nothing), '테두리만 있는 수정 버튼', '나머지 일', '수정, 전화, 건너뛰기입니다.'],
    [button('삭제', nothing, { class: 'danger' }), '빨간 삭제 버튼', '지우는 일', '누르면 한 번 더 묻습니다.'],
    [h('div', { class: 'dialog-head' }, button('닫기', nothing)), '창 오른쪽 위의 닫기 버튼', '창에서 나가기', '기록하지 않고 닫습니다. 휴대폰의 뒤로 가기도 같습니다.'],
    [button([icon('plus'), '새로 추가'], nothing, { class: 'with-icon' }), '더하기가 있는 새로 추가 버튼', '목록에 없을 때', '그 자리에서 새로 넣습니다.'],
  ]],
  ['펼치기와 화면 이동', '꺾쇠의 방향이 뜻하는 것', [
    [toggle('펼치기', false), '아래쪽 꺾쇠가 있는 버튼', '접혀 있음', '누르면 아래로 펼쳐집니다.'],
    [toggle('접기', true), '위쪽 꺾쇠가 있는 버튼', '펼쳐져 있음', '누르면 다시 접힙니다.'],
    [foldText('납부 예정', null, '3건'), '제목 옆에 3건이라고 적힌 묶음', '안에 든 개수', '펼치지 않아도 몇 개가 있는지 알려 줍니다.'],
    [goTo('지출 보기', nothing), '오른쪽 꺾쇠가 있는 버튼', '다른 화면으로', '적힌 화면이 열립니다.'],
    [backTo('전체', nothing), '왼쪽 꺾쇠가 있는 버튼', '돌아가기', '적힌 화면으로 돌아갑니다.'],
    [rowAction('수정'), '줄 끝의 수정 글자', '줄 전체 누르기', '그 줄의 아무 데나 누르면 고치는 화면이 열립니다.'],
  ]],
  ['고르는 칸', '지금 고른 것을 알아보는 법', [
    [h('div', { class: 'choices' }, button('월별', nothing, { 'aria-pressed': 'true' }), button('연별', nothing, { 'aria-pressed': 'false' })),
      '월별과 연별 가운데 월별을 고른 칸', '둘 가운데 하나', '떠 있는 초록 글자가 지금 고른 것입니다.'],
    [h('div', { class: 'types' }, h('label', { class: 'type-choice' }, h('input', { type: 'radio', checked: true }), kindIcon('payment'), h('span', {}, '납부'), icon('check', 'choice-mark'))),
      '납부를 고른 네모', '여럿 가운데 하나', '초록 테두리가 고른 것입니다. 그림이 있으면 체크도 붙습니다.'],
  ]],
  ['색과 글자', '누르는 것이 아니라 알려 주는 표시', [
    [kindBadge('visit'), '파란 병원 그림', '파랑은 병원', '병원 방문과 병원비'],
    [kindBadge('medicine'), '초록 알약 그림', '초록은 약', '먹는 약과 복용 기록'],
    [kindBadge('payment'), '보라 카드 그림', '보라는 납부', '내야 할 돈과 지출'],
    [kindBadge('life'), '분홍 달력 그림', '분홍은 생활', '생일, 자동차 검사 같은 일'],
    [kindBadge('pension'), '노란 은행 그림', '노랑은 연금', '받는 돈'],
    [mustBadge(), '이름 옆의 꼭 표시', '꼭 챙길 약', '약 관리에서 직접 켠 약입니다.'],
    [rayDot('blue'), '이름 옆의 파란 점', '햇살 색', '현황판의 해 그림에서 그 약의 햇살 색입니다.'],
    [statusText('done', 'payment', '납부 완료'), '체크가 있는 초록 글자 납부 완료', '끝난 일', '체크는 끝났다는 뜻입니다. 종류와 관계없이 같은 색입니다.'],
    [statusText('planned', 'payment', '납부 예정'), '보라 글자 납부 예정', '아직 남은 일', '종류의 색으로 씁니다.'],
    [statusText('today', 'payment', '오늘 납부'), '주황 글자 오늘 납부', '오늘 할 일', '주황 글자입니다.'],
    [statusText('check', 'payment', '납부 확인 필요'), '빨간 글자 납부 확인 필요', '날짜가 지난 일', '빨간 글자입니다. 했는지 확인해 주세요.'],
  ]],
];

// 보기는 누르거나 고를 수 없게 하고, 화면 읽기에는 그림으로 알린다.
const line = ([sample, name, title, note]) => h('div', { class: 'guide-line' },
  h('div', { role: 'img', 'aria-label': `보기: ${name}` }, h('div', { class: 'guide-sample', inert: true }, sample)),
  h('div', {}, h('strong', {}, title), h('span', {}, note)));

export function createGuide({ actions }) {
  return {
    element: h('div', { class: 'narrow' },
      backTo('사용 방법', actions.help),
      pageHead(['touch', 'visit'], '버튼 모양의 뜻'),
      h('p', { class: 'guide-note' }, '아래 버튼은 보기 그림이라 눌러도 바뀌는 것이 없습니다.'),
      h('div', { class: 'sheet' }, groups().map(([title, note, lines], index) => createFoldState(index === 0)
        .fold(`guide-${index}`, foldText(title, foldLine(note), `${lines.length}개`), lines.map(line), { level: 'h2' })))),
  };
}
