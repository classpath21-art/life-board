// 지문으로 열기. 휴대폰이 지문을 확인하고 이 앱은 맞는지만 전해 받는다.
// 켤 때 휴대폰의 비밀번호 관리에 이 앱의 열쇠(패스키)가 생긴다. 열쇠는 구글이나 삼성 계정에 맞춰질 수 있어 사용자가 동의하고 켠 때만 만든다.

import { toBytes, toText } from './secret.js';

const TIMEOUT_MS = 60000;
// 껐다 켜도 열쇠가 여러 개 쌓이지 않도록 늘 같은 이름을 쓴다. 사람을 알아볼 수 있는 내용은 넣지 않는다.
const OWNER = { id: new TextEncoder().encode('life-board-lock'), name: '하루챙김 잠금', displayName: '하루챙김 잠금' };
const VERIFIED = 4; // 휴대폰이 지문이나 화면 잠금을 확인했다는 표시

let asking = 0;
/** 지문 창이 떠 있는지. 휴대폰에 따라 이때 앱을 벗어난 것처럼 보인다. */
export const isAskingFinger = () => asking > 0;

/** 이 기기에서 지문이나 화면 잠금으로 확인할 수 있는지. */
export async function canUseFinger() {
  try {
    return await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

const failure = (code, message) => ({ ok: false, error: { code, message } });

async function ask(act) {
  asking += 1;
  try {
    return await act();
  } catch (error) {
    return error.name === 'NotAllowedError' || error.name === 'AbortError'
      ? failure('cancelled', '지문을 확인하지 못했습니다. 다시 하거나 숫자로 열어 주세요.')
      : failure('failed', '이 기기에서 지문을 쓰지 못했습니다. 숫자로 열어 주세요.');
  } finally {
    asking -= 1;
  }
}

/** 열쇠를 만든다. 성공하면 { ok, id }. */
export function createFinger() {
  return ask(async () => {
    const made = await navigator.credentials.create({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)), rp: { name: '하루챙김' }, user: OWNER, timeout: TIMEOUT_MS, attestation: 'none',
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      // 되도록 이 휴대폰에만 남기도록 요청한다. 들어줄지는 휴대폰이 정한다.
      authenticatorSelection: { authenticatorAttachment: 'platform', residentKey: 'discouraged', userVerification: 'required' },
    } });
    return { ok: true, id: toText(made.rawId) };
  });
}

/** 만들어 둔 열쇠로 지문을 확인한다. */
export function checkFinger(id) {
  return ask(async () => {
    const found = await navigator.credentials.get({ publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)), timeout: TIMEOUT_MS, userVerification: 'required',
      allowCredentials: [{ type: 'public-key', id: toBytes(id), transports: ['internal'] }],
    } });
    const flags = new Uint8Array(found.response.authenticatorData)[32];
    return toText(found.rawId) === id && (flags & VERIFIED) !== 0 ? { ok: true } : failure('failed', '지문이 확인되지 않았습니다. 숫자로 열어 주세요.');
  });
}
