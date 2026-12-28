// 잠금 숫자와 복구 번호를 되돌릴 수 없는 값으로 바꾸고 견준다. 숫자 자체는 어디에도 저장하지 않는다.

const ROUNDS = 600000;

export const toText = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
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

/** 치우치지 않은 무작위 숫자. */
export function randomDigits(length) {
  let digits = '';
  while (digits.length < length) {
    const [value] = crypto.getRandomValues(new Uint8Array(1));
    if (value < 250) digits += value % 10;
  }
  return digits;
}
