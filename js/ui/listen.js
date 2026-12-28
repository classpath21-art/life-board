// 한 번 눌러 말하기. 마이크를 쓰고 목소리를 밖으로 보내는 유일한 파일이다.
// 브라우저의 음성 인식을 쓰므로 목소리는 브라우저 회사의 서버(크롬은 구글)로 간다. 설정에서 동의하고 켰을 때만 부른다.

const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;

const PROBLEMS = {
  'not-allowed': '마이크 사용이 허락되지 않았습니다. 크롬의 사이트 설정에서 마이크를 허용해 주세요.',
  'service-not-allowed': '이 휴대폰에서는 음성 인식을 쓸 수 없습니다.',
  'audio-capture': '마이크를 쓸 수 없습니다. 다른 앱이 쓰고 있는지 확인해 주세요.',
  network: '음성 인식 서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.',
  'no-speech': '들린 말이 없습니다. 다시 말해 주세요.',
};
const UNKNOWN_PROBLEM = '음성 인식이 멈췄습니다. 다시 말해 주세요.';

let session = null; // 듣는 중이면 { cancel }. 한 번에 하나만 듣는다.

/** 이 브라우저가 음성 인식을 할 수 있는지. */
export const canListen = () => Boolean(Recognition);

/** 듣고 있으면 바로 멈추고 마이크를 끈다. 화면을 옮기거나 앱을 가릴 때 부른다. */
export function cancelListening() {
  session?.cancel();
}

/**
 * 한 문장을 듣는다. 말이 끝나면 저절로 멈춘다. onText(글자)는 듣는 동안 여러 번 부른다.
 * onEnd(problem)는 끝나면 한 번 부른다. 잘 끝났거나 그만두었으면 problem이 null이다.
 * 돌려주는 함수를 부르면 그때까지 들은 말로 마친다.
 */
export function listen({ onText, onEnd }) {
  cancelListening();
  const recognition = new Recognition();
  Object.assign(recognition, { lang: 'ko-KR', continuous: false, interimResults: true, maxAlternatives: 1 });
  let heard = '';
  let problem = null;
  let isDone = false;
  const current = {
    cancel() {
      finish();
      recognition.abort();
    },
  };

  function finish() {
    if (isDone) return;
    isDone = true;
    if (session === current) session = null;
    onEnd(problem);
  }

  recognition.onresult = (event) => {
    if (isDone) return;
    heard = [...event.results].map((result) => result[0].transcript.trim()).filter(Boolean).join(' ');
    onText(heard);
  };
  recognition.onerror = (event) => { if (event.error !== 'aborted') problem = PROBLEMS[event.error] ?? UNKNOWN_PROBLEM; };
  recognition.onend = () => {
    if (heard === '') problem ??= PROBLEMS['no-speech'];
    finish();
  };
  session = current;
  try {
    recognition.start();
  } catch {
    problem = UNKNOWN_PROBLEM;
    finish();
  }
  return () => recognition.stop();
}
