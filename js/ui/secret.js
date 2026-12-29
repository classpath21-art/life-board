// 잠금 숫자와 복구 번호를 되돌릴 수 없는 값으로 바꾸고 견준다. 숫자 자체는 어디에도 저장하지 않는다.

export const ROUNDS = 600000;

/** 큰 내용도 다룰 수 있게 나누어 바꾼다. */
export function toText(bytes) {
  const all = new Uint8Array(bytes);
  let letters = '';
  for (let start = 0; start < all.length; start += 8192) letters += String.fromCharCode(...all.subarray(start, start + 8192));
  return btoa(letters);
}
export const toBytes = (text) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

/** 안전한 주소(https)가 아니면 쓸 수 없다. */
export const canHash = () => Boolean(globalThis.crypto?.subtle);

async function derive(text, salt, rounds) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(text), 'PBKDF2', false, ['deriveBits']);
  return toText(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, key, 256));
}

export async function makeSecret(text) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: toText(salt), hash: await derive(text, salt, ROUNDS), rounds: ROUNDS };
}

export async function matchesSecret(text, { salt, hash, rounds }) {
  return await derive(text, toBytes(salt), rounds) === hash;
}

/** 0부터 limit 앞까지의 무작위 수. 어느 수도 더 자주 나오지 않게 한다. limit은 256까지이다. */
function randomBelow(limit) {
  for (;;) {
    const [value] = crypto.getRandomValues(new Uint8Array(1));
    if (value < 256 - (256 % limit)) return value % limit;
  }
}

export const randomDigits = (length) => Array.from({ length }, () => randomBelow(10)).join('');

/** 차례를 무작위로 섞은 새 목록. */
export function shuffled(list) {
  const result = [...list];
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = randomBelow(last + 1);
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}
