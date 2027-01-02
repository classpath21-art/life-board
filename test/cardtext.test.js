// 지난 방문 넣기가 읽는 글의 모양. 카드 문자, 카드 앱, 은행, 표, 영수증을 지어낸 것으로 두루 쓴다.
// 못 읽으면 비우거나 묻고, 틀린 금액은 내지 않아야 한다. 새로 못 읽는 모양을 만나면 TEXTS에 지어낸 글로 더한다.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readCardText } from '../js/rules/pastvisits.js';

const TODAY = '2027-01-02';
const TRUTH = [['2026-12-03', 12300], ['2026-10-15', 8900], ['2026-08-20', 105000], ['2026-06-11', 7000]];
const c = (amount) => amount.toLocaleString('en-US');
const P = TRUTH.map(([date, a], index) => {
  const [y, m, day] = date.split('-');
  return { y, m, day, M: Number(m), D: Number(day), a, t: ['10:25', '09:07', '14:31', '16:02'][index], s: ['11', '22', '33', '44'][index], w: '목', yy: y.slice(2) };
});
const j = (line, gap = '\n') => P.map(line).join(gap);

const TEXTS = {
  '문자: 승인(금액→시각)':j(p=>`[Web발신]\n예시카드(1234)승인\n홍*동\n${c(p.a)}원 일시불\n${p.m}/${p.day} ${p.t}\n예시약국\n누적1,234,567원`),
  '문자: 한 줄':j(p=>`[예시카드] ${p.m}/${p.day} ${p.t} 승인 ${c(p.a)}원 예시약국 잔여한도 2,000,000원`),
  '문자: 체크, 잔액':j(p=>`예시체크 승인 홍*동님 ${p.m}/${p.day} ${p.t} ${c(p.a)}원 예시의원 잔액 531,200원`),
  '문자: 날짜만':j(p=>`예시카드 ${p.m}/${p.day} ${c(p.a)}원 예시약국 사용`),
  '문자: 한글 날짜':j(p=>`예시카드 홍길동님 ${p.M}월${p.D}일 ${p.t} 예시약국 ${c(p.a)}원 일시불 승인`),
  '문자: 이름표':j(p=>`금액 ${c(p.a)}원 카드 예시12* 손님명 홍*동 거래종류 체크 사용처 예시약국 거래시간 ${p.m}/${p.day} ${p.t}`),
  '문자: 이름표, 날짜 먼저':j(p=>`승인일시: ${p.y}-${p.m}-${p.day} ${p.t}:${p.s}\n승인금액: ${c(p.a)}원\n가맹점: 예시의원\n승인번호: 30512345`),
  '문자: 연월일시분 붙음':j(p=>`거래일시 ${p.y}${p.m}${p.day} ${p.t} 이용금액 ${c(p.a)}원 이용처 예시약국`),
  '문자: 대화방 구분선':j(p=>`${p.y}년 ${p.M}월 ${p.D}일 ${p.w}요일\n[Web발신]\n예시카드 승인 ${c(p.a)}원 일시불 ${p.m}/${p.day} ${p.t} 예시약국\n오전 ${p.t}`),
  '앱: 날짜 제목 아래':`총 4건\n2026.01.01~2026.12.31\n`+j(p=>`${p.y}.${p.m}.${p.day}\n예시의원 ${c(p.a)}원\n예시카드 | ${p.t}:${p.s} | 일시불`),
  '앱: 월.일(요일)':j(p=>`${p.m}.${p.day} (${p.w})\n예시의원\n${c(p.a)}원\n${p.t} | 본인`),
  '앱: 월.일 요일, 빼기':j(p=>`${p.M}월 ${p.D}일 ${p.w}요일\n예시약국\n-${c(p.a)}원\n${p.t}`),
  '앱: 달 제목과 일':'2026년 12월\n3일 목요일\n예시의원\n12,300원\n2026년 10월\n15일 목요일\n예시의원\n8,900원\n2026년 8월\n20일 목요일\n예시의원\n105,000원\n2026년 6월\n11일 목요일\n예시의원\n7,000원',
  '앱: 표(왼쪽 먼저)':j(p=>`${p.yy}.${p.m}.${p.day}\n예시약국`)+'\n'+j(p=>`${c(p.a)}원`),
  '앱: 표(금액 먼저)':j(p=>`${c(p.a)}원`)+'\n'+j(p=>`${p.y}.${p.m}.${p.day} ${p.t}`),
  '앱: 이름, 금액, 날짜':j(p=>`예시의원\n${c(p.a)}원\n${p.y}.${p.m}.${p.day} ${p.t}`),
  '앱: 포인트와 할인':j(p=>`${p.y}.${p.m}.${p.day}\n예시의원 ${c(p.a)}원\n적립 예정 ${Math.round(p.a/100)}원\n일시불`),
  '은행: 출금과 잔액':j(p=>`${p.y}.${p.m}.${p.day} ${p.t}:${p.s}\n예시의원\n출금 ${c(p.a)}원\n잔액 ${c(3000000-p.a)}원`),
  '은행: 이름 없는 잔액':j(p=>`${p.y}-${p.m}-${p.day} ${p.t}:${p.s} 체크카드 예시의원 ${c(p.a)} 0 ${c(3000000-p.a)}`),
  '은행 문자: 출금':j(p=>`[예시은행]\n${p.m}/${p.day} ${p.t}\n123-****-4567\n출금 ${c(p.a)}원\n예시약국\n잔액 1,222,000원`),
  '표: 탭':'이용일자\t가맹점\t금액\t할부\t승인번호\n'+j(p=>`${p.y}-${p.m}-${p.day}\t예시의원\t${c(p.a)}\t일시불\t30512345`),
  '표: 원 없는 숫자':'거래일,가맹점,이용금액\n'+j(p=>`${p.y}/${p.m}/${p.day},예시의원,${p.a}`),
  '표: 두 자리 해와 원표':j(p=>`${p.yy}/${p.m}/${p.day} 예시의원 ₩${c(p.a)}`),
  '영수증':j(p=>`예시의원 영수증\n사업자번호 123-45-67890\n진료일 ${p.y}-${p.m}-${p.day}\n진료비총액 ${c(p.a*3)}원\n공단부담금 ${c(p.a*2)}원\n본인부담금 ${c(p.a)}원\n납부한 금액 ${c(p.a)}원`),
  '영수증: 카드 전표':j(p=>`신용승인\n가맹점명 예시약국\n거래일시 ${p.y}/${p.m}/${p.day} ${p.t}:${p.s}\n공급가액 ${c(Math.round(p.a/1.1))}\n부가세 ${c(p.a-Math.round(p.a/1.1))}\n합계 ${c(p.a)}원`),
  '섞임: 목록과 문자':`2026.12.03\n예시의원 12,300원\n예시카드 | 10:25:11\n2026.10.15\n예시의원 8,900원\n예시카드 | 09:07:22\n[Web발신] 예시카드 승인 105,000원 08/20 14:31 예시의원\n[Web발신] 예시카드 승인 7,000원 06/11 16:02 예시의원`,
  
  '더: 간편결제':j(p=>`예시의원\n결제완료\n${p.y}. ${p.M}. ${p.D}. ${p.t}\n${c(p.a)}원`),
  '더: 문자 괄호':j(p=>`예시카드(5678) 홍*동님 ${c(p.a)}원 일시불 승인 ${p.m}/${p.day} ${p.t} (주)예시약국 누적 ${c(1000000+p.a)}원`),
  '더: 앱 승인내역':j(p=>`예시약국\n${p.m}.${p.day} ${p.t} 신용 1234\n${c(p.a)}원`),
  '더: 은행 내역 부호':j(p=>`${p.m}.${p.day}\n예시의원\n${p.t}\n-${c(p.a)}원\n${c(5000000-p.a)}원`),
  '더: 금액 크게 먼저':j(p=>`${c(p.a)}원\n예시의원\n${p.y}년 ${p.M}월 ${p.D}일 ${p.t} 승인`),
  '더: 표 공백':'승인일 가맹점 승인금액 상태\n'+j(p=>`${p.y}.${p.m}.${p.day} 예시의원 ${c(p.a)} 정상`),
  '더: 머리에 이번 달 합':`이번 달 이용금액 133,200원\n`+j(p=>`${p.M}월 ${p.D}일\n예시의원 ${c(p.a)}원`),
  '더: 밑에 합계':j(p=>`${p.y}-${p.m}-${p.day} 예시의원 ${c(p.a)}원`)+'\n합계 133,200원',
  '더: 메모':j(p=>`${p.M}/${p.D} 병원 ${c(p.a)}`),
  '더: 메모 붙여':j(p=>`${p.M}월${p.D}일 ${p.a}원`),
  '더: 할부 개월':j(p=>`${p.y}.${p.m}.${p.day} ${p.t}\n예시의원\n${c(p.a)}원 3개월\n이용혜택 할인 500원`),
  '더: 영문':j(p=>`${p.y}-${p.m}-${p.day} YESI CLINIC KRW ${c(p.a)}`),
  '더: 해외식 날짜순 반대':P.toReversed().map(p=>`${p.y}.${p.m}.${p.day}\n예시의원 ${c(p.a)}원`).join('\n'),
};
// 은행 내역은 낸 돈과 잔액이 이름 없이 나란해, 앱이 정하지 않고 묻는다.
const ASKED = ['은행: 이름 없는 잔액', '더: 은행 내역 부호'];
// 사진의 글자를 읽으며 생기는 것들.
const NOISE = {
  그대로:t=>t,
  '줄바꿈 없음':t=>t.replace(/\n/g,' '),
  '쉼표 뒤 빈칸':t=>t.replace(/(\d),(\d{3})/g,'$1, $2'),
  '원을 잃음':t=>t.replace(/(,\d{3})원/g,'$1'),
  '점 뒤 빈칸':t=>t.replace(/(\d{2,4})\.(\d\d)\.(\d\d)/g,'$1. $2. $3')
};

const pairs = (text) => readCardText(text, TODAY).rows.map((row) => [row.suggested ?? row.date, row.amount]);
const isTrue = ([date, amount]) => amount === null || TRUTH.some(([day, paid]) => day === date && paid === amount);

test('카드 문자, 카드 앱, 은행, 표, 영수증의 여러 모양을 읽는다', () => {
  for (const [name, text] of Object.entries(TEXTS)) {
    for (const [noise, spoil] of Object.entries(NOISE)) {
      const found = pairs(spoil(text));
      if (ASKED.includes(name)) assert.ok(found.every(isTrue), `${name} (${noise})`);
      else assert.deepEqual(found, TRUTH, `${name} (${noise})`);
    }
  }
  for (const name of ASKED) assert.ok(readCardText(TEXTS[name], TODAY).rows.every(({ choices, isRow }, index) => isRow && choices[0] === TRUTH[index][1]), name);
});

test('금액이나 날짜 하나가 빠져도 다른 날의 금액을 가져오지 않는다', () => {
  for (const [name, text] of Object.entries(TEXTS)) {
    TRUTH.forEach(([date, amount], index) => {
      const [year, month, day] = date.split('-');
      const noAmount = text.replace(new RegExp(`[-₩]?(?<![\\d,])(?:${c(amount)}|${amount})원?(?!\\d)`, 'g'), '');
      const noDate = text.replace(new RegExp(`(?:${year}|${year.slice(2)})?[년.\\-/]?\\s?0?${Number(month)}\\s?[월.\\-/]\\s?0?${Number(day)}(?!\\d)일?|${year}${month}${day}`, 'g'), '');
      assert.ok(pairs(noAmount).every(isTrue), `${name}: ${index + 1}번째 금액이 빠짐`);
      assert.ok(pairs(noDate).every(isTrue), `${name}: ${index + 1}번째 날짜가 빠짐`);
    });
  }
});

test('잔액과 적립처럼 이름이 있는 다른 금액은 낸 돈으로 보지 않는다', () => {
  for (const other of ['누적 ', '잔액', '잔여한도 ', '적립 예정 ', '할인 ', '포인트 ', '공급가액 ', '부가세 ', '공단부담금 ']) {
    assert.deepEqual(pairs(`예시카드 승인 12,300원 12/03 10:25 예시약국 ${other}45,600원`), [['2026-12-03', 12300]], other);
  }
});
