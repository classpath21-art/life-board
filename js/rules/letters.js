// 글자체와 글자 크기. 이 기기의 보기 설정이라 일정 데이터에 넣지 않는다.

export const LETTER_FACES = ['system', 'gothic', 'round'];
export const LETTER_SIZES = ['normal', 'large', 'larger', 'largest'];
export const DEFAULT_LETTERS = { face: 'system', size: 'normal' };

/** 문제가 없으면 null, 있으면 쉬운 설명. */
export function lettersProblem(letters) {
  if (!LETTER_FACES.includes(letters?.face)) return '글자체를 다시 골라 주세요.';
  if (!LETTER_SIZES.includes(letters.size)) return '글자 크기를 다시 골라 주세요.';
  return null;
}

export const isDefaultLetters = ({ face, size }) => face === DEFAULT_LETTERS.face && size === DEFAULT_LETTERS.size;
