// 백업 파일 잠그기와 열기. 비밀번호로 만든 열쇠로 내용을 암호화한다(PBKDF2, AES-GCM). 비밀번호는 어디에도 저장하지 않는다.
// 다음 백업부터 묻지 않도록 열쇠만 이 기기에 둔다. 열쇠에서 비밀번호를 꺼낼 수 없고, 열쇠 자체도 밖으로 내보낼 수 없다.

import { LOCKED_FORMAT, cleanPassword } from '../rules/backup.js';
import { ROUNDS, toBytes, toText } from './secret.js';

const CHECK_TEXT = 'life-board';
const cipher = (iv) => ({ name: 'AES-GCM', iv });

async function deriveKey(password, salt, rounds) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(cleanPassword(password)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: rounds }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function encrypt(key, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12)); // 같은 열쇠로 잠가도 파일마다 다르게 한다.
  return { iv: toText(iv), data: toText(await crypto.subtle.encrypt(cipher(iv), key, new TextEncoder().encode(text))) };
}

/** 열쇠가 다르거나 내용이 바뀌었으면 null. */
async function decrypt(key, { iv, data }) {
  try {
    return new TextDecoder().decode(await crypto.subtle.decrypt(cipher(toBytes(iv)), key, toBytes(data)));
  } catch {
    return null;
  }
}

/** 이 기기에 둘 열쇠. check는 비밀번호가 맞는지 견줄 때 쓴다. */
export async function makeBackupKey(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(password, salt, ROUNDS);
  return { key, salt: toText(salt), rounds: ROUNDS, check: await encrypt(key, CHECK_TEXT) };
}

export async function isBackupPassword(password, { salt, rounds, check }) {
  return await decrypt(await deriveKey(password, toBytes(salt), rounds), check) === CHECK_TEXT;
}

/** 잠근 파일의 내용. 다시 열어 같은지 확인하고, 다르면 null이다. */
export async function lockText(text, { key, salt, rounds }) {
  const locked = await encrypt(key, text);
  if (await decrypt(key, locked) !== text) return null;
  return JSON.stringify({ format: LOCKED_FORMAT, version: 1, salt, rounds, ...locked });
}

/** file은 readLocked가 읽은 것이다. 비밀번호가 틀리거나 파일이 손상되었으면 null. */
export async function unlockText(file, password) {
  return decrypt(await deriveKey(password, toBytes(file.salt), file.rounds), file);
}

/** 같은 열쇠로 잠근 파일 여럿을 비밀번호 한 번으로 연다. 맞으면 파일을 여는 함수를, 틀리면 null을 돌려준다. */
export async function openLocked(file, password) {
  const key = await deriveKey(password, toBytes(file.salt), file.rounds);
  return await decrypt(key, file) === null ? null : (other) => decrypt(key, other);
}
