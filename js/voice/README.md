# 말로 칸 채우기

한국어로 말한 것을 화면의 칸에 채우는 모듈이다. 어느 앱의 칸인지는 모른다. 앱이 칸 목록을 넘기면 채울 값을 돌려주고, 저장은 하지 않는다. 서버와 바깥 라이브러리를 쓰지 않는다.

## 파일

| 파일 | 하는 일 | 화면이 필요한가 |
|---|---|---|
| `words.js` | 알아듣는 말의 목록. 말을 더할 때는 여기만 고친다 | 아니요 |
| `values.js` | 날짜, 시간, 금액, 숫자, 전화번호, 반복 읽기 | 아니요 |
| `sentence.js` | 한 문장을 칸 목록에 맞춰 나누기 | 아니요 |
| `form.js` | 한마디를 창 하나의 여러 숫자 칸에 나누기 | 아니요 |
| `listen.js` | 목소리를 글자로 바꾸기. **목소리가 브라우저 회사(크롬은 구글)의 서버로 간다** | 예 |
| `field.js` | 누른 칸 옆의 말하기 버튼 | 예 |
| `fill.js` | 창 맨 위의 말로 채우기 버튼 | 예 |

날짜 계산은 `../rules/dates.js`를 함께 쓴다. 다른 앱으로 옮길 때는 이 폴더와 `dates.js`를 옮기고 `values.js`의 가져오는 경로만 고친다.

## 한 문장 나누기

```js
import { fillKind, readSentence } from './voice/sentence.js';

const lend = {
  key: 'lend', hints: /빌려|대여|반납/,
  fields: [
    { name: 'book', type: 'choice', isRequired: true, options: [{ id: 'b1', name: '가짜 요리책', aliases: ['요리하는 책'] }] },
    { name: 'until', type: 'date', isRequired: true },
    { name: 'note', type: 'memo' },
  ],
};
const read = readSentence('가짜 요리책 다음 주 금요일까지 빌려 갔어 메모는 표지 찢어짐', { kinds: [lend] }, '2027-01-01');
fillKind(read, lend);
// { values: { book: 'b1', until: '2027-01-08', note: '표지 찢어짐' }, missing: {} }
```

칸 목록에 쓸 수 있는 것은 `sentence.js`의 맨 위에 있다. 하루챙김의 칸 목록은 `js/rules/speech-plan.js`, 다른 앱의 보기는 `test/voice-module.test.js`에 있다.

## 칸 하나에 말하기

`startVoiceFields`를 한 번 부르면 `class`가 `field`나 `find-box`(찾기 칸)인 묶음 바로 안의 입력칸에 모두 붙는다. 무엇을 적는 칸인지는 `type`과 `inputmode`로 안다. 모양은 `css/style.css`의 `.has-voice`, `.field-voice`, `.field-heard`이다. 쓰는 보기는 `js/ui/voice-field.js`에 있다. 돌려받은 `speakInto(칸)`은 칸을 누르지 않아도 그 칸에 바로 듣기 시작한다. 말로 하겠다고 쓴 버튼에만 쓴다.

## 한마디로 여러 숫자 칸

이름을 붙여 말한 숫자와 차례로 말한 숫자를 읽는다. 말하지 않은 칸은 `values`에 없고, 정할 수 없는 것은 `unclear`에 이름을 준다. 칸 목록의 모양은 `form.js`의 맨 위에 있다. 버튼까지 쓰려면 `fill.js`의 `createVoiceFill`에 `apply(values)`를 넘긴다.

```js
import { readForm } from './voice/form.js';

const box = { numbers: [{ labels: ['크기'], names: ['width', 'height'], isDefault: true }, { labels: ['무게'], names: ['weight'], isDecimal: true }] };
readForm('30에 20 무게는 1.5킬로', box, '2027-01-01').values; // { width: '30', height: '20', weight: '1.5' }
```

## 지킬 것

- 목소리를 보내기 전에 앱이 동의를 받는다. 동의하지 않았으면 `listen`을 부르지 않는다.
- 틀리게 채우지 않는다. 하나로 정할 수 없으면 비워 두고 알린다.
- 잘못 들으면 위험한 칸(약 이름, 비밀번호)에는 두지 않는다. 어느 칸인지는 앱이 정한다.
- 앱의 말을 이 폴더에 적지 않는다. `test/voice-module.test.js`가 확인한다.
- 고칠 때는 `test/speech.test.js`의 말투 표에 그 말을 더해, 되던 말이 안 되게 되지 않는지 본다.
