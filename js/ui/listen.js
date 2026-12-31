// 말로 등록의 구글 음성 인식. 마이크를 쓰고 목소리를 밖으로 보내는 유일한 파일이다.
// 브라우저의 음성 인식을 쓰므로 목소리는 브라우저 회사의 서버(크롬은 구글)로 간다. 설정에서 동의하고 골랐을 때만 부른다.

import { MAX_LISTENING } from '../rules/spoken-values.js';

const Recognition = globalThis.SpeechRecognition ?? globalThis.webkitSpeechRecognition;

const PROBLEMS = {
  'not-allowed': '마이크 사용이 허락되지 않았습니다. 크롬의 사이트 설정에서 마이크를 허용해 주세요.',
  'service-not-allowed': '이 휴대폰에서는 음성 인식을 쓸 수 없습니다.',
  'audio-capture': '마이크를 쓸 수 없습니다. 다른 앱이 쓰고 있는지 확인해 주세요.',
  network: '음성 인식 서버에 연결하지 못했습니다. 인터넷을 확인해 주세요.',
  'no-speech': '들린 말이 없습니다. 다시 말해 주세요.',
};
const UNKNOWN_PROBLEM = '음성 인식이 멈췄습니다. 다시 말해 주세요.';

const MAX_RESTARTS = 20; // 듣자마자 끝나는 휴대폰에서 끝없이 되풀이하지 않게 한다.
let loadWait = () => 0;
let session = null; // 듣는 중이면 { cancel }. 한 번에 하나만 듣는다.

/** 이 브라우저가 음성 인식을 할 수 있는지. */
export const canListen = () => Boolean(Recognition);

/** 듣고 있으면 바로 멈추고 마이크를 끈다. 화면을 옮기거나 앱을 가릴 때 부른다. */
export function cancelListening() {
  session?.cancel();
}

/** 말이 끊긴 뒤 몇 초를 기다릴지 돌려주는 함수를 정한다. 앱을 열 때 한 번 부른다. */
export function useWait(load) {
  loadWait = load;
}

/**
 * 말을 듣는다. 브라우저는 말이 잠깐 끊기면 스스로 멈추므로, 정한 시간 안에 이어 말할 수 있게 다시 듣고 앞의 말에 붙인다.
 * 그 시간 동안 말이 없으면 끝낸다. 처음부터 말이 없으면 저절로 한 번만 더 듣는다. 모두 합해 1분을 넘기지 않는다.
 * onListening()은 마이크 허락을 받고 실제로 듣기 시작할 때, onRetry()는 한 번 더 듣기 전에, onMore(초)는 이어 말하기를 기다릴 때, onText(글자)는 듣는 동안 여러 번 부른다.
 * onEnd(problem, isCancelled)는 끝나면 한 번 부른다. 잘 끝났거나 그만두었으면 problem이 null이고, 그만두었으면 isCancelled가 true이다.
 * 돌려주는 함수를 부르면 그때까지 들은 말로 마친다.
 */
export function listen({ onListening, onRetry, onMore, onText, onEnd }) {
  cancelListening();
  const wait = loadWait();
  let recognition = null;
  let kept = ''; // 앞서 끝난 말.
  let heard = '';
  let restarts = 0;
  let quiet = null; // 이어 말하기를 기다리는 시계.
  let limit = null;
  let isListening = false;
  let isStopped = false;
  let hasRetried = false;
  let isDone = false;
  const current = {
    cancel() {
      finish(null, true);
      recognition.abort();
    },
  };

  function finish(problem, isCancelled = false) {
    if (isDone) return;
    isDone = true;
    clearTimeout(quiet);
    clearTimeout(limit);
    if (session === current) session = null;
    onEnd(problem, isCancelled);
  }

  /** 들은 말로 바로 마치고 마이크를 끈다. */
  function settle() {
    finish(null);
    recognition.abort();
  }

  function begin() {
    let error = null;
    isListening = false;
    recognition = new Recognition();
    Object.assign(recognition, { lang: 'ko-KR', continuous: false, interimResults: true, maxAlternatives: 1 });
    recognition.onstart = () => {
      if (isDone) return;
      isListening = true;
      limit ??= setTimeout(() => (heard === '' ? stop() : settle()), MAX_LISTENING * 1000);
      if (kept === '') onListening();
    };
    recognition.onresult = (event) => {
      if (isDone) return;
      const said = [...event.results].map((result) => result[0].transcript.trim()).filter(Boolean).join(' ');
      if (said === '') return;
      clearTimeout(quiet); // 다시 말하기 시작했다.
      quiet = null;
      heard = [kept, said].filter(Boolean).join(' ');
      onText(heard);
    };
    recognition.onerror = (event) => { error = event.error; };
    recognition.onend = () => {
      if (isDone) return;
      const isPlain = error === null || error === 'no-speech';
      if (heard === '') {
        if (isPlain && isListening && !isStopped && !hasRetried) {
          hasRetried = true;
          onRetry();
          begin();
        } else finish(isPlain ? PROBLEMS['no-speech'] : PROBLEMS[error] ?? UNKNOWN_PROBLEM);
        return;
      }
      if (!isPlain && heard !== kept) {
        finish(PROBLEMS[error] ?? UNKNOWN_PROBLEM);
        return;
      }
      // 이어 듣다가 생긴 문제는 앞의 말을 버릴 까닭이 아니다.
      if (isStopped || wait === 0 || !isPlain || restarts >= MAX_RESTARTS) {
        finish(null);
        return;
      }
      kept = heard;
      restarts += 1;
      if (quiet === null) {
        quiet = setTimeout(settle, wait * 1000);
        onMore(wait);
      }
      begin();
    };
    try {
      recognition.start();
    } catch {
      if (heard === '') finish(UNKNOWN_PROBLEM);
      else finish(null);
    }
  }

  function stop() {
    if (isDone) return;
    // 쉬는 사이이면 들은 말로 마치고, 아직 듣기 전이면 들은 말이 없으므로 그만둔다.
    if (heard !== '' && heard === kept) settle();
    else if (!isListening) current.cancel();
    else {
      isStopped = true;
      recognition.stop();
    }
  }

  session = current;
  begin();
  return stop;
}
