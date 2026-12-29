// 백업 파일 잠금 화면과 비밀번호를 적는 창: 정하기, 맞는지 보기, 잠긴 파일 열기.

import { MIN_PASSWORD, cleanPassword, passwordProblem } from '../rules/backup.js';
import { open } from './dialogs.js';
import { button, h, labeled } from './dom.js';
import { createField, textInput } from './field.js';
import { formatFullDate } from './format.js';
import { backTo, pageHead } from './heading.js';
import { row } from './row.js';
import { canHash } from './secret.js';

const TRIES_BEFORE_DAMAGED = 3;

export const backupLockLabel = ({ isOn, key }) => (!isOn ? '꺼짐 · 누구나 열 수 있습니다' : key ? '켜짐 · 비밀번호로 잠급니다' : '확인 필요 · 비밀번호를 다시 정해 주세요');

// 비밀번호 칸으로 두면 브라우저가 계정에 저장하자고 묻고 한글을 치기 어렵다. 글자 칸을 쓰고 가릴 때는 모양만 가린다.
const passwordInput = () => textInput({ class: 'password', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false' });

function revealButton(...inputs) {
  let isHidden = false;
  const element = button('비밀번호 가리기', () => {
    isHidden = !isHidden;
    for (const input of inputs) input.classList.toggle('concealed', isHidden);
    element.textContent = isHidden ? '비밀번호 보기' : '비밀번호 가리기';
  });
  return element;
}

/** onSubmit()이 끝날 때까지 버튼을 다시 누를 수 없다. */
function passwordForm(submit, onSubmit, ...children) {
  let isWorking = false;
  return h('form', { novalidate: true, async onsubmit(event) {
    event.preventDefault();
    if (isWorking) return;
    isWorking = true;
    const label = submit.textContent;
    submit.textContent = '확인하는 중…';
    try {
      await onSubmit();
    } finally {
      submit.textContent = label;
      isWorking = false;
    }
  } }, children);
}

/** 새 비밀번호를 두 번 적게 한다. onPassword(비밀번호)가 저장하고 결과를 돌려준다. 저장했으면 true. */
export function askNewPassword(isChange, onPassword) {
  return open(isChange ? '비밀번호 바꾸기' : '백업 파일 잠그기', (close) => {
    const first = createField('backup-password', `비밀번호 (${MIN_PASSWORD}자 이상)`, passwordInput());
    const again = createField('backup-password-again', '한 번 더', passwordInput());
    const written = h('input', { type: 'checkbox', id: 'backup-password-written' });
    const error = h('p', { class: 'field-error', role: 'alert', hidden: true });
    const tell = (message) => { error.textContent = message ? `확인: ${message}` : ''; error.hidden = !message; };
    const submit = h('button', { type: 'submit', class: 'primary wide' }, isChange ? '비밀번호 바꾸기' : '잠금 켜기');
    written.addEventListener('change', () => tell(null));
    return passwordForm(submit, async () => {
      const problem = passwordProblem(first.control.value);
      const isSame = cleanPassword(first.control.value) === cleanPassword(again.control.value);
      first.setError(problem);
      again.setError(!problem && !isSame ? '위에 적은 비밀번호와 다릅니다.' : null);
      tell(!problem && isSame && !written.checked ? '종이에 적은 뒤 표시해 주세요.' : null);
      if (problem || !isSame) (problem ? first : again).control.focus();
      if (problem || !isSame || !written.checked) return;
      const saved = await onPassword(first.control.value);
      if (saved.ok) close(true);
      else tell(saved.error.message);
    },
    h('p', {}, '이제부터 저장하는 백업 파일은 이 비밀번호가 있어야 열립니다.'),
    h('p', {}, h('strong', {}, '비밀번호를 잊으면 그 파일은 아무도 열 수 없습니다.'), ' 앱을 만든 사람도 찾아 드릴 수 없습니다.'),
    first.element, again.element, revealButton(first.control, again.control),
    h('label', { class: 'check' }, written, h('span', {}, '종이에 적어 두었어요')),
    error, h('div', { class: 'form-actions' }, submit));
  }, { hasClose: true });
}

/** 비밀번호 하나를 적는 창. onPassword(비밀번호)가 null이면 틀린 것이고, 아니면 그 값이 답이다. */
function askPassword(title, { label, action, notes, wrong }, onPassword) {
  return open(title, (close) => {
    const field = createField('backup-password', label, passwordInput());
    const submit = h('button', { type: 'submit', class: 'primary' }, action);
    let tries = 0;
    return passwordForm(submit, async () => {
      if (!cleanPassword(field.control.value)) {
        field.setError('비밀번호를 적어 주세요.');
        return;
      }
      const answer = await onPassword(field.control.value);
      if (answer !== null) {
        close(answer);
        return;
      }
      tries += 1;
      field.setError(wrong(tries));
      field.control.focus();
    }, notes, field.element, revealButton(field.control),
    h('div', { class: 'form-actions' }, button('취소', () => close(null)), submit));
  });
}

/** 잠긴 파일의 비밀번호를 묻는다. 파일을 저장한 휴대폰에서도 묻는다. onPassword는 연 내용이나 null을 돌려준다. */
export function askFilePassword(fileDate, onPassword) {
  return askPassword('잠긴 백업 파일입니다', {
    label: '이 파일의 비밀번호',
    action: '파일 열기',
    notes: [
      h('p', {}, labeled('파일을 저장한 날', fileDate ? formatFullDate(fileDate) : '알 수 없음')),
      h('p', {}, '파일을 저장할 때 쓰던 비밀번호를 적으세요. 지금 기록은 아직 그대로입니다.'),
    ],
    wrong: (tries) => `비밀번호가 맞지 않습니다. 다시 적어 주세요.${tries >= TRIES_BEFORE_DAMAGED ? ' 맞게 적었는데도 열리지 않으면 파일이 손상되었을 수 있습니다.' : ''}`,
  }, onPassword);
}

const askCheck = (onPassword) => askPassword('비밀번호 맞는지 보기', {
  label: '기억하는 비밀번호', action: '확인하기',
  notes: h('p', {}, '맞는지만 확인합니다. 바뀌는 것은 없습니다.'),
  wrong: () => '지금 쓰는 비밀번호와 다릅니다.',
}, onPassword);

export function createBackupLockPage({ getBackupLock, actions }) {
  const state = h('p');
  const turnOn = button('비밀번호 정하기', actions.setBackupPassword, { class: 'primary' });
  const off = h('div', { class: 'lock-off' }, state, turnOn);
  const checkRow = row('check', 'medicine', '비밀번호 맞는지 보기', '기억하는 비밀번호를 적어 확인합니다', async () => {
    if (await askCheck(async (password) => (await actions.checkBackupPassword(password) ? true : null))) actions.notify('비밀번호가 맞습니다.');
  });
  const changeRow = row('note', 'morning', '비밀번호 바꾸기', '다음에 저장하는 파일부터 바뀝니다', actions.setBackupPassword);
  const offRow = row('trash', 'danger', '잠금 끄기', '다음에 저장하는 파일부터 잠그지 않습니다', actions.turnOffBackupLock);
  const on = h('div', { class: 'sheet' });
  return {
    element: h('div', { class: 'narrow' },
      backTo('백업과 복원', actions.backup),
      pageHead(['lock', 'bedtime'], '백업 파일 잠금'),
      h('div', { class: 'settings' }, off, on,
        h('div', { class: 'backup-tips' },
          h('p', {}, '전에 저장한 파일은 바뀌지 않습니다. 잠근 파일은 저장할 때 쓰던 비밀번호로 열립니다. 이름에 잠금 표시가 없는 예전 파일은 휴대폰의 파일 앱에서 지우세요.'),
          h('p', {}, '비밀번호를 잊었어도 이 휴대폰에 기록이 있으면 괜찮습니다. 비밀번호를 바꾸고 새로 저장하세요.'),
          h('p', {}, '잠기는 것은 백업 파일뿐입니다. 휴대폰 안의 기록은 그대로입니다.')))),
    refresh() {
      const { isOn, key } = getBackupLock();
      off.hidden = Boolean(isOn && key);
      on.hidden = !isOn;
      on.replaceChildren(...(key ? [checkRow, changeRow, offRow] : [offRow]));
      state.textContent = isOn ? '잠그는 열쇠를 찾지 못해 백업 파일을 저장할 수 없습니다. 비밀번호를 다시 정해 주세요.' : canHash() ? '백업 파일을 비밀번호로 잠급니다. 지금은 꺼져 있습니다.' : '이 브라우저에서는 백업 파일을 잠글 수 없습니다.';
      turnOn.disabled = !canHash();
    },
  };
}
