# 붙여넣어 채우기

카드 문자, 카드 앱, 은행 내역, 표, 영수증에서 복사한 글을 읽어 날짜와 금액을 찾는 모듈이다. 어느 앱의 글인지, 찾은 것을 무엇으로 쓰는지는 모른다. 저장은 하지 않는다. 서버, 인공지능, 바깥 라이브러리를 쓰지 않고 휴대폰 안에서만 읽는다.

## 파일

| 파일 | 하는 일 | 화면이 필요한가 |
|---|---|---|
| `words.js` | 알아보는 말의 목록(잔액, 누적, 승인금액 같은 이름). 말을 더할 때는 여기만 고친다 | 아니요 |
| `records.js` | 글에서 날짜와 금액을 찾아 짝짓기 | 아니요 |
| `box.js` | 붙여넣기 버튼과, 클립보드를 읽지 못할 때의 글자 칸 | 예 |
| `ask.js` | 확실하지 않은 연도와 금액을 묻는 줄 | 예 |

날짜 계산은 `../rules/dates.js`를 함께 쓴다. 다른 앱으로 옮길 때는 이 폴더와 `dates.js`를 옮기고 `records.js`의 가져오는 경로만 고친다.

## 글 읽기

```js
import { readRecords } from './paste/records.js';

readRecords('12/24 10:25 승인 12,300원 예시책방 누적 456,000원', '2027-01-02').rows;
// [{ date: '2026-12-24', amount: 12300, isCancelled: false, count: 1, noYear: true }]
readRecords('12/24 09:00 입금 600,000원 잔액 1,234,567원', '2027-01-02', { isIncome: true }).rows[0].amount; // 600000
```

| 줄에 있는 것 | 뜻 | 앱이 할 일 |
|---|---|---|
| `amount: null` | 금액을 확실히 알 수 없다 | 비워 두고 적게 한다 |
| `choices` | 금액이 여럿이다. `isRow`이면 나란히 붙어 있어(출금과 잔액) 더할 수 없다 | 고르게 한다 |
| `suggested` | 연도를 잘못 읽었거나 몰라 추천하는 날 | 추천만 하고 고르게 한다 |
| `isDoubtful` | 추천할 날은 없지만 믿기 어렵다 | 날짜를 확인받는다 |
| `isCancelled` | 취소가 섞여 있다 | 그냥 넣지 않는다 |
| `noYear` | 글에 연도가 없어 가까운 지난날로 보았다 | 알린다 |

`expected`(글에 적힌 건수)와 `found`(찾은 건수)가 다르면 빠진 것이 있을 수 있다.

## 화면

`createPasteBox({ hint, onText, parts })`의 `onText(글)`에서 `readRecords`를 부른다. 날짜를 찾지 못했으면 `false`를 돌려주어 적은 글을 남긴다. `createAsk`의 `question(줄)`은 물을 것이 있는 줄의 물음을 만든다. `parts`는 앱의 `{ h, button, icon }`이다. 모양은 `css/style.css`의 `.past-paste`, `.visit-question`, `.visit-answers`이다. 쓰는 보기는 날마다 한 줄이면 `js/ui/past-visits.js`, 달마다 한 줄이면 `js/ui/past-payments.js`에 있다.

## 지킬 것

- 틀린 금액을 내지 않는다. 정하지 못하면 비우거나 묻는다. 앱이 대신 고치거나 더하지 않는다.
- 버튼을 누를 때만 클립보드를 읽는다. 읽은 글은 저장하거나 보내지 않는다.
- 앱의 말을 이 폴더에 적지 않는다. `test/paste-module.test.js`가 확인한다.
- 못 읽는 모양을 만나면 `test/cardtext.test.js`에 **지어낸 글**로 더하고 고친다. 실제 내역을 넣지 않는다.
