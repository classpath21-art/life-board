// 소리 내어 읽을 글을 문장으로 나누고, 음성이 잘못 읽기 쉬운 표시를 말로 바꾼다. 내용은 줄이거나 고치지 않는다.

// "10/20mg"처럼 두 성분의 양을 빗금으로 나눈 것. "20분의 10"으로 들리지 않게 끊는다. "1/2정"과 "1/2mg" 같은 분수, "mg/mL" 같은 농도는 두고, 뒤의 단위가 무게일 때만 바꾼다.
const MASS = String.raw`\s*(?:mcg|[µμ]g|㎍|mg|㎎)(?![a-z])`;
const NUMBER = String.raw`\d+(?:\.\d+)?`;
const DOSE_SLASH = new RegExp(String.raw`(?<![\d./])(?!1\/[2-4](?![\d./]))${NUMBER}(?:${MASS})?(?:\/${NUMBER}(?:${MASS})?)*\/${NUMBER}${MASS}(?!\/)`, 'gi');

const UNITS = [[/(\d)\s*(?:mcg|[µμ]g|㎍)(?![a-z])/gi, '$1마이크로그램'], [/(\d)\s*(?:mg|㎎)(?![a-z])/gi, '$1밀리그램'], [/(\d)\s*(?:ml|㎖)(?![a-z])/gi, '$1밀리리터']];

// 괄호 안의 말은 빼지 않고 앞뒤에서 쉬어 읽는다. 괄호 뒤에 조사가 붙어 있으면 이어 읽는다. "을(를)"처럼 한 글자인 것은 둔다.
const BRACKETS = /(?<!\p{Script=Hangul}(?=\(\p{Script=Hangul}\)))[([]([^()[\]]*)[)\]](?=(\p{L})?)/gu;

/** 쉬는 곳을 쉼표로 바꾼다. 시간(8:30), 비율(1:1), 숫자 사이의 가운뎃점과 줄표, 빼기는 뜻이 달라질 수 있어 둔다. */
function addPauses(text) {
  let said = text;
  // 괄호 안에 괄호가 있으면 안쪽부터 푼다.
  for (let before = null; before !== said;) {
    before = said;
    said = said.replace(BRACKETS, (whole, inner, attached) => `, ${inner.trim()}${attached ? '' : ', '}`);
  }
  return said
    .replace(/(?<!\d)\s*[:：]\s*|[:：]\s+|(?<=\d)[:：](?!\d)/g, ', ')
    .replace(/(?<!\d)\s*[·ㆍ・]\s*|\s*[·ㆍ・]\s*(?!\s|\d)/g, ', ')
    .replace(/(?<=\p{L})-(?=\p{L})/gu, ' ')
    .replace(/\s*,(?:\s*,)+/g, ',').replace(/\s+,/g, ',')
    .replace(/,\s*(?=[.!?]|$)/g, '').replace(/^[\s,]+/, '').replace(/ {2,}/g, ' ').trim();
}

/** 음성에 넘길 말. 읽을 것이 없으면 빈 글자이다. "1~2정"은 "12정"으로 들리지 않게 "1에서 2정"으로 바꾼다. */
export function spokenText(text) {
  const plain = text.replace(/^(?:[\s•·▪■□●○◦※*]|-(?!\d))+/, '').replace(DOSE_SLASH, (dose) => dose.replaceAll('/', ', '));
  const spoken = UNITS.reduce((said, [unit, word]) => said.replace(unit, word), plain)
    .replace(/(?<=[\p{L}\p{N}%)])\s*[~～∼]\s*(?=\d)/gu, '에서 ').trim();
  return /[\p{L}\p{N}]/u.test(spoken) ? addPauses(spoken) : '';
}

/** 줄바꿈과 문장 끝에서 나눈다. 모두 이으면 원래 글과 같다. "1. "처럼 번호 뒤의 점에서는 나누지 않는다. */
export function splitSentences(text) {
  return text.split(/(?<=\n)|(?<=[^\d\s][.!?][)"'\]]?[ \t]+)(?=\S)/).filter((part) => part !== '');
}
