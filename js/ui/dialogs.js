// 창의 틀과 확인 창, 납부 창. 어느 창이든 닫거나 뒤로 가면 아무것도 바뀌지 않는다.

import { daysBetween, nextDueDate, todayLocal } from '../rules/dates.js';
import { countData, countLost } from '../rules/backup.js';
import { parseForm } from '../rules/form.js';
import { particle } from '../rules/words.js';
import { FOLDER_NAME } from './backup-folder.js';
import { button, h, labeled } from './dom.js';
import { DUE_LABEL, TYPE_LABEL, formatAmount, formatDate, formatFullDate, formatMoney, formatRelative, formatRepeat, formatTime, groupDigits } from './format.js';
import { createClinicForm } from './clinic-form.js';
import { createField, dateInput, moneyInput, showErrors, textInput } from './field.js';
import { placeChanged } from './double-tap.js';
import { icon } from './icon.js';
import { untilOpen } from './lock.js';
import { createMedicineForm } from './medicine-form.js';
import { createLifeKindForm } from './life.js';
import { createPayKindForm, createPayeeForm } from './payee-form.js';
import { photoCanvas } from './photo.js';

let opened = 0; // 창 위에 창을 열 수 있어 제목의 id를 다르게 한다.

/**
 * 창을 연다. build(close)가 내용을 만들고, close(답)으로 닫는다.
 * 모든 창에는 나가는 버튼이 있다. 적거나 고르는 창은 hasClose로 제목 오른쪽에 닫기를, 취소와 하려는 일 둘뿐인 확인 창은 아래에 취소를 둔다.
 * 저장은 창에서 기록하는 버튼을 눌렀을 때만 한다. 창을 열기 전에 저장하지 않는다.
 */
export async function open(title, build, { hasClose = false } = {}) {
  await untilOpen();
  return new Promise((resolve) => {
    let answer = null;
    const close = (value) => { answer = value; dialog.close(); };
    opened += 1;
    const titleId = `dialog-title-${opened}`;
    const content = build(close);
    const dialog = h('dialog', { 'aria-labelledby': titleId },
      h('div', { class: 'dialog-head' }, h('h2', { id: titleId }, title), hasClose ? button('닫기', () => close(null)) : null), content);
    // 뒤로 가기나 Esc로 닫으면 답은 null이다.
    dialog.addEventListener('close', () => {
      // 잠긴 화면에서 누른 뒤로 가기가 아래에 있는 이 창까지 닫으면, 쓰던 내용이 남도록 열린 뒤 다시 띄운다.
      const waiting = answer === null && untilOpen();
      if (waiting) {
        waiting.then(() => dialog.showModal());
        return;
      }
      dialog.remove();
      placeChanged();
      resolve(answer);
    });
    document.body.append(dialog);
    dialog.showModal();
    placeChanged();
    // 제목 옆의 닫기보다 내용의 첫 칸을 먼저 고른다.
    if (hasClose && !content.querySelector('[autofocus]')) content.querySelector('input, select, textarea, button')?.focus();
  });
}

/**
 * 확인하면 true. messages는 글자나 요소이다.
 * stay는 그만두는 버튼의 말이다.
 * word가 있으면 그 말을 적어야 확인 버튼을 누를 수 있다. 되돌릴 수 없는 일에만 쓴다.
 */
async function confirm(title, messages, label, { danger = true, word = null, stay = '취소' } = {}) {
  return (await open(title, (close) => {
    const accept = button(label, () => close(true), { class: danger ? 'danger' : 'primary', disabled: word !== null });
    const field = word && createField('confirm-word', `계속하려면 아래 칸에 "${word}"라고 적어 주세요`, textInput());
    field?.control.addEventListener('input', () => { accept.disabled = field.control.value.trim() !== word; });
    return h('div', {},
      messages.map((message) => (typeof message === 'string' ? h('p', {}, message) : message)),
      field ? field.element : null,
      h('div', { class: 'form-actions' }, button(stay, () => close(false), { autofocus: true }), accept));
  })) === true;
}

/** 약 사진을 크게 보여준다. */
export function showPhoto(medicine) {
  return open(medicine.name, (close) => h('div', {},
    photoCanvas(medicine.photo, `${medicine.name} 사진`),
    h('p', { class: 'hint' }, '먹기 전에는 약봉투의 이름을 확인하세요.'),
    h('div', { class: 'form-actions' }, button('닫기', () => close(null), { class: 'primary', autofocus: true }))));
}

const UNDO_HINT = '삭제한 뒤 10초 안에 실행 취소를 누르면 되돌릴 수 있습니다.';

/** name은 일정에 보이는 이름이다. */
export function confirmDelete(item, name) {
  return confirm('이 일정을 삭제할까요?', [
    h('p', {}, h('strong', {}, `${TYPE_LABEL[item.type]} · ${name}`), h('br'), labeled(DUE_LABEL[item.type], formatFullDate(item.dueDate))),
    item.repeat && item.completedAt === null ? '반복 일정입니다. 삭제하면 다음 일정도 더 만들어지지 않습니다.' : null,
    UNDO_HINT,
  ].filter(Boolean), '삭제');
}

/** text는 날짜와 숫자이다. */
export const confirmDeleteNote = (text) => confirm('이 글을 삭제할까요?', [h('p', { class: 'note-text' }, text), UNDO_HINT], '삭제');
export const confirmDeleteReading = (text) => confirm('이 지침을 삭제할까요?', [h('p', {}, h('strong', {}, text)), '앞뒤의 지침으로 쓴 양을 다시 계산합니다.'], '삭제');
export const confirmDeleteLab = (text) => confirm('이 검사 결과를 삭제할까요?', [h('p', {}, h('strong', {}, text)), '이 날의 결과지에 적은 숫자를 모두 지웁니다.', UNDO_HINT], '삭제');
export const confirmDeleteMeasure = (text) => confirm('이 기록을 삭제할까요?', [h('p', {}, h('strong', {}, text)), UNDO_HINT], '삭제');

/** 고치던 화면에서 저장하지 않고 나가기 전에 묻는다. */
export function confirmLeave() {
  return confirm('저장하지 않고 나갈까요?', ['바꾼 내용이 아직 저장되지 않았습니다. 나가면 사라집니다.'], '나가기', { stay: '계속 쓰기' });
}

/** 등록 화면에 쓰던 내용이 있는데 약 등록을 새로 열 때 묻는다. */
export function confirmNewDraft() {
  return confirm('쓰던 내용을 지울까요?', ['등록 화면에 쓰던 내용이 있습니다. 처방받은 약을 지금 등록하면 그 내용은 사라집니다.'], '지우고 약 등록', { stay: '그대로 두기' });
}

/** 꼭 챙길 약을 건너뛴 것으로 기록하기 전에 묻는다. names는 화면에 보이는 이름이다. */
export function confirmSkipMust(names) {
  return confirm('꼭 챙길 약입니다. 건너뛴 것으로 기록할까요?', [h('p', {}, h('strong', {}, names.join(', '))), '기록한 뒤에도 실행 취소나 기록 취소로 되돌릴 수 있습니다.'],
    '건너뛴 것으로 기록', { danger: false });
}

/** 꼭 챙길 약을 저장했는데 복용 기간이 없을 때 묻는다. */
export function confirmPlan(name) {
  return confirm('복용 일정도 등록할까요?', [h('p', {}, h('strong', {}, name)), '복용 기간이 없으면 현황판의 오늘 복용에 나오지 않습니다.'], '복용 일정 등록', { danger: false, stay: '나중에' });
}

export function confirmDeleteEntry(label, name) {
  return confirm(`이 ${particle(label, '을', '를')} 삭제할까요?`, [h('p', {}, h('strong', {}, name)), UNDO_HINT], '삭제');
}

/**
 * 납부를 어떻게 할지 묻는다. name은 납부 이름이고 숨긴 납부면 null, last는 지난번 납부나 null, isLast는 납입 만기의 마지막 납부인지이다.
 * onSave({ amount, memo, paidDate })는 저장 결과를 돌려준다. 답은 'paid', 'skip', 'edit', 그만두면 null이다.
 */
export function askPayment({ item, name, last, isLast }, onSave) {
  const today = todayLocal();
  const fields = {
    amount: createField('paid-amount', '낸 금액 (원)', moneyInput(), 'card'),
    paidDate: createField('paid-date', '낸 날', dateInput(), 'calendar'),
    memo: createField('paid-memo', '이번 납부의 메모 (선택)', h('textarea', { rows: '1', class: 'short' }), 'note'),
  };
  fields.amount.control.value = groupDigits(item.amount ?? '');
  fields.paidDate.control.value = today;
  fields.memo.control.value = item.memo;
  fields.amount.element.append(h('p', { class: 'hint' }, last
    ? `지난번: ${formatAmount(last)} · 기한 ${formatDate(last.dueDate, today)}`
    : '실제로 낸 금액을 적으세요.'));
  fields.paidDate.element.append(h('p', { class: 'hint' }, '납부기한과 달라도 됩니다.'));
  const formError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const next = item.repeat && !isLast ? nextDueDate(item.repeat, item.dueDate) : null;
  let nextText = null;
  if (isLast) nextText = '납입 만기가 되어 다음 납부는 만들지 않습니다.';
  else if (next) nextText = `다음 납부는 ${formatDate(next, today)} 기한으로 미리 만들어 둡니다.`;

  return open(name === null ? '납부' : `${name} 납부`, (close) => h('form', {
    novalidate: true,
    onsubmit: (event) => {
      event.preventDefault();
      formError.hidden = true;
      const parsed = parseForm({
        type: 'payment', payeeId: item.payeeId, dueDate: item.dueDate, repeat: 'none', sensitive: item.sensitive,
        amount: fields.amount.control.value, memo: fields.memo.control.value, paidDate: fields.paidDate.control.value,
      }, today);
      showErrors(fields, parsed.ok ? {} : parsed.errors);
      if (!parsed.ok) return;
      const result = onSave(parsed.fields);
      if (result.ok) {
        close('paid');
        return;
      }
      formError.textContent = `${result.error.message} 입력한 내용은 남아 있습니다.`;
      formError.hidden = false;
    },
  },
  h('p', {}, `납부기한: ${formatDate(item.dueDate, today)} · ${formatRelative(item.dueDate, today)}`),
  Object.values(fields).map((field) => field.element),
  nextText ? h('p', { class: 'hint' }, nextText) : null,
  formError,
  h('div', { class: 'form-actions' },
    h('button', { type: 'submit', class: 'primary wide' }, '납부 완료로 기록'),
    button('건너뛰기', () => close('skip')),
    button('납부 수정', () => close('edit')))), { hasClose: true });
}

// 고치면 달라지는 것의 [이름, 전, 후].
function differences(existing, fields, today) {
  const describe = (item) => [
    [DUE_LABEL[item.type], formatDate(item.dueDate, today)],
    item.type === 'visit' ? ['시간', item.time ? formatTime(item.time) : '없음'] : ['금액', item.amount === null ? '미입력' : formatMoney(item.amount)],
    ['반복', item.repeat ? formatRepeat(item.repeat) : '없음'],
    ['방문 목적', item.title || '없음'],
    ['메모', item.memo || '없음'],
    ['이름 숨기기', item.sensitive ? '켬' : '끔'],
  ];
  const after = describe(fields);
  return describe(existing).map(([label, value], index) => [label, value, after[index][1]]).filter(([, before, next]) => before !== next);
}

/**
 * 같은 병원이나 납부 대상의 미완료 일정이 이미 있을 때 묻는다. fields는 그 일정을 고칠 때의 입력값이다.
 * 답은 고치면 'fix', 따로 등록하면 'add', 그만두면 null이다.
 */
export function askExisting(existing, fields, name) {
  const today = todayLocal();
  const isVisit = existing.type === 'visit';
  const noun = isVisit ? '방문' : '납부';
  const changes = differences(existing, fields, today);
  const isMoved = existing.repeat && existing.dueDate !== fields.dueDate;
  return open(`이미 등록한 ${particle(noun, '이', '가')} 있습니다`, (close) => h('div', {},
    h('p', {}, h('strong', {}, name), ` · ${DUE_LABEL[existing.type]} ${formatDate(existing.dueDate, today)} · ${formatRelative(existing.dueDate, today)}`),
    changes.length > 0
      ? [h('p', { class: 'group-label' }, `그 ${particle(noun, '을', '를')} 고치면`),
        h('ul', { class: 'panel changes' }, changes.map(([label, before, after]) => h('li', {}, labeled(label, `${before} → ${after}`))))]
      : h('p', {}, '적은 내용과 같습니다. 새로 등록하지 않아도 됩니다.'),
    isMoved ? h('p', { class: 'hint' }, `그다음 ${noun}도 바꾼 날짜를 기준으로 만듭니다.`) : null,
    existing.dueDate <= today
      ? h('p', { class: 'hint' }, isVisit
        ? '이미 다녀왔으면 닫고 그 일정에서 다녀왔어요?를 먼저 누르세요.'
        : `이미 냈으면 닫고 그 납부에서 납부했어요?를 먼저 누르세요.${existing.repeat ? ' 다음 납부는 저절로 생깁니다.' : ''}`)
      : null,
    h('div', { class: 'form-actions' },
      changes.length > 0 ? button(`그 ${noun} 고치기`, () => close('fix'), { class: 'primary wide' }) : null,
      button('따로 하나 더 등록', () => close('add'), { class: 'wide' }))), { hasClose: true });
}

/** 다녀왔으면 true, 아직이면 false, 등록을 그만두면 null. 다녀왔으면 이어서 방문 완료를 확인하는 창을 연다. */
export function askVisited(item) {
  return open('이미 다녀온 방문인가요?', (close) => h('div', {},
    h('p', {}, `방문일이 ${formatFullDate(item.dueDate)}입니다.`),
    h('p', {}, '다녀왔으면 이어서 병원비와 다음 방문을 적습니다.'),
    h('div', { class: 'form-actions' },
      button('아직이에요', () => close(false)),
      button('다녀왔어요', () => close(true), { class: 'primary' }))), { hasClose: true });
}

/** createEntry는 입력 폼, onSave(fields)는 저장 결과를 돌려준다. 추가한 항목을, 그만두면 null을 돌려준다. */
function askNew(label, createEntry, onSave) {
  return open(`새 ${label} 추가`, (close) => createEntry({
    onSave(fields) {
      const result = onSave(fields);
      if (result.ok) close(result.entry);
      return result;
    },
  }), { hasClose: true });
}

export const askNewClinic = (onSave) => askNew('병원', createClinicForm, onSave);
export const askNewMedicine = (data, onSave) => askNew('약', (options) => createMedicineForm({ ...options, data }), onSave);

export const askNewPayKind = (onSave) => askNew('납부 종류', createPayKindForm, onSave);
export const askNewLifeKind = (loadKinds, onSave) => askNew('생활 종류', (options) => createLifeKindForm({ ...options, loadKinds }), onSave);
/** context는 createPayeeForm에 넘길 { loadData, onAddKind }다. */
export const askNewPayee = (context, onSave) => askNew('납부 대상', (options) => createPayeeForm({ ...options, ...context, withPayment: false }), onSave);

/** 목소리가 구글 서버로 가므로 쓰기 전에 동의를 받는다. */
export function confirmDirectVoice() {
  return confirm('구글 음성 인식을 사용할까요?', [
    '말한 목소리가 구글 서버로 전송됩니다. 말한 병원 이름과 금액, 메모, 주위의 말소리도 들어갈 수 있습니다. 크롬이 아닌 브라우저는 다른 회사의 서버로 보낼 수 있습니다.',
    '말로 등록이나, 입력 칸 옆의 말하기를 누르고 듣는 동안에만 보냅니다. 저장된 일정, 약, 메모는 보내지 않습니다. 보낸 목소리를 얼마나 보관하는지는 이 앱이 정할 수 없습니다.',
    '처음 말할 때 크롬이 마이크 사용을 묻습니다. "이번에만 허용"을 고르면 앱을 닫을 때까지 다시 묻지 않을 수 있습니다. 언제든 여기에서 키보드 마이크로 바꿀 수 있습니다.',
  ], '동의하고 사용', { danger: false });
}

/** 글이 음성 회사의 서버로 갈 수 있으므로 처음 읽기 전에 동의를 받는다. */
export function confirmReadAloud() {
  return confirm('약 설명을 소리로 읽을까요?', [
    '읽을 글을 휴대폰의 음성 기능에 넘깁니다. 보통 휴대폰 안에서 처리하지만, 고른 음성에 따라 글이 구글이나 삼성 같은 회사의 서버로 갈 수 있습니다. 어느 쪽인지 이 앱은 알 수 없습니다.',
    '읽어 주기를 누른 칸의 글만 넘깁니다. 다른 기록은 넘기지 않습니다.',
    '소리가 나므로 주위 사람이 들을 수 있습니다. 언제든 전체의 환경 설정, 읽어 주기에서 끌 수 있습니다.',
  ], '동의하고 사용', { danger: false });
}

/** 앱 잠금을 켜기 전에 한계를 알리고 백업을 권한다. */
export function confirmLock({ lastBackup, onBackup }) {
  const last = h('p');
  const showLast = (date) => last.replaceChildren(...labeled('마지막 백업', date ? formatAgo(date) : '없음'));
  showLast(lastBackup);
  return confirm('앱 잠금을 켤까요?', [
    '숫자 6자리를 정하고, 숫자를 잊었을 때 쓸 복구 번호를 받습니다. 종이와 펜을 준비해 주세요.',
    '화면을 가리는 잠금입니다. 기록을 암호로 바꾸지는 않습니다. 백업 파일은 백업과 복원의 백업 파일 잠금에서 따로 잠급니다.',
    '숫자, 지문, 복구 번호를 모두 쓸 수 없으면 기록을 지우고 백업 파일로 되살려야 합니다. 먼저 백업해 두면 안전합니다.',
    last,
    backupFirst(onBackup, () => showLast(todayLocal())),
  ], '숫자 정하기', { danger: false });
}

/** 지문을 켜면 밖으로 나갈 수 있는 것을 알리고 동의를 받는다. */
export function confirmFinger() {
  return confirm('지문으로 열기를 켤까요?', [
    '지문은 휴대폰이 확인합니다. 지문, 숫자, 기록은 이 앱이 밖으로 보내지 않습니다.',
    '대신 휴대폰의 비밀번호 관리에 이 앱을 여는 "열쇠"(패스키)가 하나 생깁니다. 이 열쇠는 구글이나 삼성 계정에 저장되어 같은 계정을 쓰는 다른 기기로 옮겨질 수 있습니다.',
    '지문 창에서 휴대폰의 화면 잠금 번호로 대신 열 수 있으면, 그 번호를 아는 사람도 이 앱을 열 수 있습니다.',
    '언제든 여기에서 끌 수 있습니다. 남은 열쇠는 휴대폰의 비밀번호 관리에서 "하루챙김"을 찾아 지웁니다.',
  ], '동의하고 켜기', { danger: false });
}

export function confirmUnlock(hasFinger) {
  return confirm('앱 잠금을 끌까요?', [
    '앱을 여는 사람은 누구나 내용을 볼 수 있습니다. 기록은 그대로 남습니다.',
    hasFinger ? '지문으로 열기도 꺼집니다. 남은 열쇠는 휴대폰의 비밀번호 관리에서 "하루챙김"을 찾아 지울 수 있습니다.' : null,
  ].filter(Boolean), '끄기', { danger: false });
}

/** folderName은 고른 백업 폴더의 이름이고, 고르지 않았으면 null이다. 브라우저가 알려 주지 않아 전체 경로는 보여줄 수 없다. */
export function confirmBackup({ folderName, fileName, isLocked }) {
  return confirm('백업 파일을 저장할까요?', [
    h('p', {}, labeled('저장할 곳', folderName ? `${folderName} 폴더` : '다운로드 폴더'), h('br'), labeled('파일 이름', fileName)),
    ...(isLocked
      ? ['정해 둔 비밀번호로 잠가서 저장합니다. 복원할 때 그 비밀번호가 필요합니다.', '비밀번호를 잊었으면 취소하고 백업 파일 잠금에서 먼저 바꾸세요.']
      : ['이 파일은 잠그지 않습니다. 파일을 여는 사람은 숨긴 이름과 메모, 약 사진까지 모두 볼 수 있습니다.']),
  ], '파일 저장', { danger: false });
}

/** 의료비 표를 저장하기 전에 무엇이 들어 있는지 알린다. */
export function confirmTable(fileName) {
  return confirm('표 파일로 저장할까요?', [
    h('p', {}, labeled('저장할 곳', '다운로드 폴더'), h('br'), labeled('파일 이름', fileName)),
    '다녀온 날, 병원 이름, 진료비와 약값이 들어갑니다. 숨긴 병원은 이름을 쓰지 않습니다.',
    '이 파일은 잠그지 않습니다. 엑셀이나 구글 스프레드시트로 열 수 있고, 백업 파일이 아니라 복원에는 쓸 수 없습니다.',
  ], '파일 저장', { danger: false });
}

/** 백업 폴더를 정한다. folder는 지금 고른 폴더나 null이다. 답은 'pick', 'reset', 그만두면 null이다. */
export function askBackupFolder(folder) {
  const guide = folder
    ? [
      h('p', {}, labeled('지금 폴더', folder.name)),
      h('p', {}, '다른 폴더로 바꾸려면 휴대폰 안의 빈 새 폴더를 고르세요. 클라우드 폴더를 고르면 백업 파일이 인터넷으로 올라갈 수 있습니다.'),
    ]
    : [
      h('p', {}, '폴더 고르기가 열리면 새 폴더를 만들고 그 폴더를 골라 허용합니다. 이름은 ', h('strong', { lang: 'en' }, FOLDER_NAME), '을 권합니다.'),
      h('p', {}, '앱은 고른 폴더의 파일만 볼 수 있습니다. 사진이나 문서가 든 폴더 말고 빈 새 폴더를 고르세요.'),
      h('p', {}, '휴대폰 안의 폴더를 고르세요. 구글 드라이브 같은 클라우드 폴더를 고르면 백업 파일이 인터넷으로 올라갈 수 있습니다.'),
    ];
  return open('백업 폴더 정하기', (close) => h('div', {},
    guide,
    h('div', { class: 'form-actions' },
      button(folder ? '다른 폴더 고르기' : '폴더 고르기', () => close('pick'), { class: 'primary wide' }),
      folder ? [
        h('p', { class: 'wide reset-note' }, '아래를 누르면 다음 백업부터 다운로드 폴더에 저장합니다. 지금 폴더와 그 안의 파일은 그대로 남습니다.'),
        button('다운로드 폴더로 되돌리기', () => close('reset'), { class: 'wide' }),
      ] : null)), { hasClose: true });
}

const COUNT_LABEL = { items: ['일정', '건'], clinics: ['병원', '곳'], medicines: ['약', '종'], allergies: ['알레르기·부작용', '개'], payees: ['납부 대상', '개'], pensions: ['연금', '개'], deposits: ['입금 기록', '건'], doses: ['복용 기록', '건'], questions: ['물어볼 것', '개'], measures: ['혈압·혈당', '건'], claims: ['실손보험 청구 표시', '건'], labs: ['검사 결과', '장'], meterReadings: ['계량기 지침', '건'], notes: ['일기·아이디어·나들이', '개'] };
const countText = (counts) => Object.entries(counts).map(([name, count]) => `${COUNT_LABEL[name][0]} ${count}${COUNT_LABEL[name][1]}`).join(', ');

/** "2026년 12월 26일 (토) · 2일 전". */
function formatAgo(date) {
  const days = daysBetween(date, todayLocal());
  return [formatFullDate(date), days === 0 ? '오늘' : days > 0 ? `${days}일 전` : null].filter(Boolean).join(' · ');
}

/** 창을 닫지 않고 백업한다. onBackup은 저장 결과를, 그만두면 null을 돌려준다. */
function backupFirst(onBackup, onDone = () => {}) {
  const note = h('p', { role: 'status', hidden: true });
  return h('div', { class: 'backup-first' },
    button([icon('save'), h('span', {}, '지금 내용 먼저 백업하기')], async () => {
      const result = await onBackup();
      if (!result) return;
      note.textContent = result.ok ? `${result.message} 파일이 있는지 확인한 뒤 계속하세요.` : result.error.message;
      note.hidden = false;
      if (result.ok) onDone();
    }),
    note);
}

/** 백업 파일 잠금을 끈다. */
export const confirmBackupUnlock = () => confirm('백업 파일 잠금을 끌까요?', [
  '다음에 저장하는 파일부터 잠그지 않습니다. 파일을 여는 사람은 내용을 모두 볼 수 있습니다.',
  '전에 잠근 파일은 그대로 잠겨 있어 그 비밀번호가 필요합니다. 적어 둔 종이를 버리지 마세요.',
], '잠금 끄기');

/** 지금 데이터를 읽을 수 없으면 current는 null, 파일을 저장한 날을 모르면 fileDate는 null이다. */
export function confirmRestore({ current, file, fileDate, onBackup }) {
  const now = current && countData(current);
  const next = countData(file);
  const lost = current ? countLost(current, file) : {};
  const hasNow = now !== null && Object.values(now).some((count) => count > 0);
  return confirm('백업 파일로 바꿀까요?', [
    h('p', {}, labeled('파일을 저장한 날', fileDate ? formatAgo(fileDate) : '알 수 없음')),
    h('table', { class: 'compare' },
      h('thead', {}, h('tr', {}, h('td'), h('th', { scope: 'col' }, '지금'), h('th', { scope: 'col' }, '파일'))),
      h('tbody', {}, Object.entries(COUNT_LABEL).map(([name, [label, unit]]) => h('tr', {},
        h('th', { scope: 'row' }, label),
        h('td', {}, now ? `${now[name]}${unit}` : '모름'),
        h('td', {}, `${next[name]}${unit}`))))),
    Object.keys(lost).length > 0 ? h('p', { class: 'warning' }, `주의: 파일이 지금보다 적습니다. 줄어드는 것: ${countText(lost)}`) : null,
    `합치지 않고 지금 내용을 모두 파일의 내용으로 바꿉니다. ${current ? '바꾼 직후에는 실행 취소로 되돌릴 수 있습니다.' : '지금 내용을 읽을 수 없어 실행 취소는 할 수 없습니다.'}`,
    hasNow ? backupFirst(onBackup) : null,
  ].filter(Boolean), '모두 바꾸기');
}

/** 되돌릴 수 없으므로 지워지는 것과 마지막 백업을 보여주고 말을 직접 적게 한다. 읽을 수 없으면 current는 null이다. */
export function confirmClear({ current, lastBackup, onBackup }) {
  const last = h('p');
  const showLast = (date) => last.replaceChildren(...labeled('마지막 백업', date ? formatAgo(date) : '없음'));
  showLast(lastBackup);
  return confirm('모두 지우기 전에 확인해 주세요', [
    h('p', {}, labeled('지워지는 것', current ? countText(countData(current)) : '저장된 모든 내용(읽을 수 없어 수는 알 수 없습니다)')),
    h('p', {}, '나들이 사진도 지우고, 앱 잠금을 켰으면 잠금도 함께 꺼집니다.'),
    h('p', {}, labeled('남는 것', '저장해 둔 백업 파일과 사진 파일')),
    last,
    h('p', { class: 'warning' }, '주의: 지운 뒤에는 되돌릴 수 없습니다.'),
    current ? backupFirst(onBackup, () => showLast(todayLocal())) : null,
  ].filter(Boolean), '모두 삭제', { word: '삭제' });
}
