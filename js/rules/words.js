// 낱말 뒤에 붙는 조사.

/** 받침이 있으면 withFinal, 없으면 without을 붙인다. 한글로 끝나는 낱말만 넣는다. */
export function particle(word, withFinal, without) {
  return word + ((word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0 ? withFinal : without);
}
