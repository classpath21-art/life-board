// 글을 소리로 읽기. 음성 기능(speechSynthesis)에 글을 넘기는 유일한 파일이다. 읽어 주기에 동의했을 때만 부른다.
// 음성은 휴대폰에 설정된 음성 앱이 만든다. 그 앱이 글을 서버로 보내는지는 여기에서 알 수 없다.

const START_LIMIT_MS = 8000;
const NO_KOREAN = '한국어 음성이 없습니다. 휴대폰 설정에서 글자를 음성으로 바꾸는 기능(TTS)의 한국어를 내려받아 주세요.';
const FAILED = '읽지 못했습니다. 잠시 뒤 다시 눌러 주세요.';

const synth = globalThis.speechSynthesis;
let session = null; // 읽는 중이면 { stop }. 한 번에 하나만 읽는다.
synth?.getVoices(); // 처음에는 비어 있을 수 있어 미리 불러 둔다.

/** 이 브라우저가 글을 읽을 수 있는지. */
export const canSpeak = () => Boolean(synth && globalThis.SpeechSynthesisUtterance);

/** 읽고 있으면 바로 멈춘다. 화면을 옮기거나 앱을 가릴 때 부른다. */
export function stopSpeaking() {
  session?.stop();
}

/**
 * texts를 차례로 읽는다. onText(차례)는 하나를 읽기 시작할 때마다, onEnd(problem)는 끝나면 한 번 부른다.
 * 다 읽었거나 그만두었으면 problem이 null이다. 그만두는 함수를 돌려주고, 시작하지 못했으면 null이다.
 */
export function speak(texts, { onText, onEnd }) {
  stopSpeaking();
  let isDone = false;
  let timer;
  let screen = null;
  const current = { stop: () => finish(null) };

  function finish(problem) {
    if (isDone) return;
    isDone = true;
    clearTimeout(timer);
    if (session === current) session = null;
    synth.cancel();
    screen?.release().catch(() => {});
    onEnd(problem);
  }

  function next(index) {
    if (isDone) return;
    if (index === texts.length) {
      finish(null);
      return;
    }
    const korean = synth.getVoices().filter(({ lang }) => /^ko\b|^ko_/i.test(lang));
    if (korean.length === 0 && synth.getVoices().length > 0) {
      finish(NO_KOREAN);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(texts[index]);
    utterance.lang = 'ko-KR';
    // 서버를 쓴다고 알려 주는 음성이 섞여 있으면 기기 안의 음성을 고른다. 아니면 휴대폰에서 고른 음성을 그대로 쓴다.
    if (korean.some(({ localService }) => !localService)) utterance.voice = korean.find(({ localService }) => localService) ?? null;
    utterance.onstart = () => {
      clearTimeout(timer);
      if (!isDone) onText(index);
    };
    utterance.onend = () => {
      clearTimeout(timer);
      next(index + 1);
    };
    utterance.onerror = () => finish(FAILED);
    current.utterance = utterance; // 읽는 도중에 지워지면 끝난 것을 알 수 없어 붙들어 둔다.
    timer = setTimeout(() => finish(FAILED), START_LIMIT_MS);
    synth.speak(utterance);
  }

  session = current;
  // 화면이 저절로 꺼지면 읽기도 멈추므로 읽는 동안만 켜 둔다. 못 해도 읽기는 한다.
  globalThis.navigator?.wakeLock?.request('screen').then((lock) => {
    if (isDone) lock.release().catch(() => {});
    else screen = lock;
  }).catch(() => {});
  next(0);
  return isDone ? null : current.stop;
}
