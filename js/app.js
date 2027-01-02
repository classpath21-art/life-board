// 화면 전환과 동작 연결. 규칙과 저장소를 화면에 이어 준다.

import { backupFileDate, backupFileName, checkBackupSize, needsBackup, parseBackup, readLocked, serializeBackup } from './rules/backup.js';
import { addItem, buildItem, findPending, finishItem, mergeFields, removeItem, restoreItem, undoCompleteAndAdded, updateItem } from './rules/changes.js';
import { findEntry } from './rules/catalog.js';
import { clinicCatalog, visitDate } from './rules/clinics.js';
import { completeItem, isLastPayment, redoComplete, undoComplete } from './rules/completion.js';
import { addDays, classifyDueDate, timeLocal, todayLocal } from './rules/dates.js';
import { dueSlots, hiddenIn, recordDoses, restoreDoses, unplannedMedicines } from './rules/doses.js';
import { withRemember } from './rules/folds.js';
import { allergyCatalog } from './rules/hospital.js';
import { emptyData } from './rules/items.js';
import { medicineCatalog } from './rules/medicines.js';
import { medicalCsv, medicalYear } from './rules/medical.js';
import { addClaim, dropVisits, entriesTotal, removeClaim, restoreClaims, setReceipt } from './rules/claims.js';
import { addReading, removeReading, restoreReadings, updateReading } from './rules/meters.js';
import { addLab, removeLab, restoreLab, setLabRange, setLabTests, shownTests, updateLab } from './rules/labs.js';
import { addMeasures, hasVisitMeasures, removeMeasure, restoreMeasure, setRanges, updateMeasure, visitedClinics } from './rules/measures.js';
import { addNote, canBeOuting, outingFrom, outingOf, removeNote, restoreNotes, updateNote } from './rules/notes.js';
import { addQuestion, removeQuestion, restoreQuestion, setAsked } from './rules/questions.js';
import { findSameLife, lifeKindCatalog, upcoming } from './rules/life.js';
import { payKindCatalog, payeeCatalog } from './rules/payees.js';
import { isHidden, itemTitle } from './rules/names.js';
import { addPastDeposits, removePastDeposits } from './rules/pastdeposits.js';
import { addPastPayments, removePastPayments } from './rules/pastpayments.js';
import { addPastVisits, removePastVisits } from './rules/pastvisits.js';
import { previousPayment } from './rules/payments.js';
import { findDeposit, nextPendingMonth, payDate, pensionCatalog, removeDeposit, restoreDeposit, saveDeposit, undoSaveDeposit } from './rules/pensions.js';
import { themeAt } from './rules/theme.js';
import { particle } from './rules/words.js';
import { createFolderStore, createPhotoStore, createKeeper, createStore } from './storage/store.js';
import { pickFolder, saveToFolder } from './ui/backup-folder.js';
import { isBackupPassword, lockText, makeBackupKey, unlockText } from './ui/backup-lock.js';
import { askFilePassword, askNewPassword, createBackupLockPage } from './ui/backup-lock-setting.js';
import { createAllergyForm } from './ui/allergies.js';
import { backupAgeText, createBackupCyclePage } from './ui/backup-remind.js';
import { createBoard } from './ui/board.js';
import { createCalories } from './ui/calories.js';
import { createCatalogScreen } from './ui/catalog.js';
import { createClinicForm } from './ui/clinic-form.js';
import { createClinicList } from './ui/clinics.js';
import { askDeposit, askPension } from './ui/deposit.js';
import {
  askBackupFolder, askExisting, askNewClinic, askNewMedicine, askNewLifeKind, askNewPayKind, askNewPayee, askPayment, askVisited, confirmBackup, confirmTable, confirmBackupUnlock, confirmClear, confirmDelete, confirmDeleteLab, confirmDeleteNote, confirmDeleteReading, confirmDeleteMeasure, confirmPlan, confirmSkipMust,
  confirmDeleteEntry, confirmDirectVoice, confirmLeave, confirmNewDraft, confirmReadAloud, confirmRestore, showPhoto,
} from './ui/dialogs.js';
import { createDoseTimesScreen } from './ui/dose-times.js';
import { createDoseHistory } from './ui/doses.js';
import { downloadText } from './ui/download.js';
import { createGuide } from './ui/guide.js';
import { createHelp } from './ui/help.js';
import { askMedicineDone, askVisitDone } from './ui/finish.js';
import { createFlow } from './ui/flow.js';
import { createForm } from './ui/form.js';
import { COST_METHOD_LABEL, SLOT_LABEL, formatDate, formatFullDate } from './ui/format.js';
import { createHospitalPage } from './ui/hospital.js';
import { icon } from './ui/icon.js';
import { createList } from './ui/list.js';
import { createLock } from './ui/lock.js';
import { createLockKeys } from './ui/lock-keys.js';
import { createLockPage } from './ui/lock-setting.js';
import { createMedicineForm } from './ui/medicine-form.js';
import { createMedicineList } from './ui/medicines.js';
import { createLifeKindForm, createLifeKindList } from './ui/life.js';
import { createPayKindForm, createPayeeForm } from './ui/payee-form.js';
import { createPayKindList, createPayeeList } from './ui/payees.js';
import { createPastDeposits, createPastPayments } from './ui/past-payments.js';
import { createPastVisits } from './ui/past-visits.js';
import { askClaim, askReceipt, createClaims } from './ui/claims.js';
import { createPayCategory } from './ui/pay-category.js';
import { createPayTrend } from './ui/pay-trend.js';
import { createPayments } from './ui/payments.js';
import { createPensionForm } from './ui/pension-form.js';
import { createPensionList, createPensions } from './ui/pensions.js';
import { cancelListening, useWait } from './voice/listen.js';
import { pinSearches, useVoiceFields } from './ui/voice-field.js';
import { useVoiceFill } from './ui/voice-fill.js';
import { canHash } from './ui/secret.js';
import { askNote, createNotesPage } from './ui/notes.js';
import { createOutingPage } from './ui/outing.js';
import { createPhotoBackupPage, createPhotos } from './ui/photo-backup.js';
import { createQuestionsPage } from './ui/questions.js';
import { createVisitLog } from './ui/visit-log.js';
import { createSettings } from './ui/settings.js';
import { createStoryPage } from './ui/story.js';
import { createAboutPage, createBackupPage, createReadPage, createThemePage, createLettersPage, createVoicePage } from './ui/settings-pages.js';
import { askReading, createMeter } from './ui/meters.js';
import { askLab, askLabRange, askLabTests } from './ui/labs.js';
import { askMeasure, askMeasurePlace, askOwnRanges, askVisitClinic, showRanges } from './ui/measure-form.js';
import { createMeasureCompare } from './ui/measure-compare.js';
import { createMedicalYear } from './ui/medical-year.js';
import { createMeasuresPage, measureText } from './ui/measures.js';
import { createInstaller } from './ui/install.js';
import { createFavoritesPage } from './ui/favorites.js';
import { createFoldMemory } from './ui/fold.js';
import { createFoldsPage } from './ui/fold-setting.js';
import { createSunPage } from './ui/sun-setting.js';
import { applyLetters } from './ui/letters.js';
import { createTopBar } from './ui/top-bar.js';
import { applyTheme, tintBar } from './ui/theme.js';
import { stopSpeaking } from './ui/speak.js';
import { showToast } from './ui/toast.js';
import { startUpdates } from './ui/update.js';
import { createVersionPage } from './ui/version.js';
import { guardDoubleTap, placeChanged } from './ui/double-tap.js';
import { formState, isChanged } from './ui/unsaved.js';

const DAY_CHECK_MS = 15000;
const DOUBLE_TAP_MS = 700;

const store = createStore();
const folderStore = createFolderStore();
const photos = createPhotos({ store: createPhotoStore(), onChange: () => { if (current && (current === views.backup || current === views.photoBackup)) refresh(); } });
const keeper = createKeeper();
const container = document.getElementById('view');
const addButton = document.getElementById('add');
const topBar = createTopBar(container);
const navButtons = [...document.querySelectorAll('.nav button')];

let current = null;
let shownName = null;
let shownState = null; // 방문 기록에 넣은 { name, id }
let addFrom = 'board'; // 등록 화면을 연 화면
let editFrom = 'list'; // 수정을 마치면 돌아갈 화면
let doseTimes = emptyData().doseTimes;
let shownMoment = null;
let lastTap = -Infinity;
let keepAsked = false;
let editing = null; // 나가면 쓰던 내용이 사라지는 화면의 { element, start }. 저장했으면 null이다.

/** 바꾸기 직전에 다시 읽고, 규칙을 적용하고, 저장한다. */
function change(apply) {
  const loaded = store.load();
  if (!loaded.ok) return loaded;
  const result = apply(loaded.data);
  if (!result.ok || result.changed === false) return result;
  const saved = store.save(result.data);
  return saved.ok ? result : saved;
}

// 날이 바뀌거나 약 먹을 때나 화면 밝기를 바꿀 때가 되면 달라진다. 달라지면 화면을 다시 그린다.
const moment = () => `${todayLocal()} ${dueSlots(doseTimes, timeLocal())} ${themeAt(store.loadTheme(), timeLocal())}`;

// 연달아 누르면 바뀐 자리에 온 다른 버튼까지 눌릴 수 있어 막는다.
function isDoubleTap() {
  if (performance.now() - lastTap < DOUBLE_TAP_MS) return true;
  lastTap = performance.now();
  return false;
}

function refresh() {
  doseTimes = loadData().doseTimes;
  shownMoment = moment();
  applyTheme(themeAt(store.loadTheme(), timeLocal()));
  applyLetters(store.loadLetters());
  current?.refresh?.();
  tintBar(container);
  topBar.update();
}

function focusHeading() {
  container.querySelector('h1')?.focus({ preventScroll: true });
}

function reportFailure(result) {
  showToast(result.error.message, { isError: true });
  refresh();
}

// 바꾼 내용을 화면에 반영한다. 누른 버튼이 사라지므로 제목으로 초점을 옮긴다.
function afterChange(message, onUndo = null, keep = false, more = null) {
  refresh();
  placeChanged();
  focusHeading();
  showToast(message, { onUndo, keep, more });
}

// 방문, 납부, 입금, 다 먹은 약을 기록한 뒤에 알린다. 백업한 지 오래됐으면 하루에 한 번 지금 백업을 함께 보여준다.
function afterRecord(message, onUndo, more = null) {
  const today = todayLocal();
  const { items, pensions } = loadData();
  const lastBackup = store.loadLastBackup();
  const isDue = !more && needsBackup([...items, ...pensions], lastBackup, today, store.loadBackupCycle()) && store.loadReminded() !== today;
  if (isDue) store.saveReminded(today);
  afterChange(message, onUndo, false, isDue ? { text: backupAgeText(lastBackup, today), label: '지금 백업', onclick: actions.exportFile } : more);
}

// 고른 백업 폴더. 고르지 않았으면 null.
let backupFolder = null;
const folderReady = folderStore.load().then((folder) => {
  backupFolder = folder;
  if (folder) refresh();
});

// 백업을 저장할 폴더를 바꾼다. null이면 다운로드 폴더이다. 예전 폴더와 그 안의 파일은 그대로 둔다.
async function setBackupFolder(folder, onUndo = null) {
  const saved = await folderStore.save(folder);
  if (!saved.ok) {
    reportFailure(saved);
    return;
  }
  backupFolder = folder;
  await photos.forgetSaved();
  afterChange(`이제 백업을 ${folder ? `${folder.name} 폴더` : '다운로드 폴더'}에 저장합니다.`, onUndo);
}

// 백업 파일을 잠그는지와 잠그는 열쇠. 켜져 있는데 열쇠가 없으면 잠그지 않은 파일을 몰래 만들지 않고 알린다.
let backupKey = null;
const backupKeyReady = folderStore.loadKey().then((key) => {
  backupKey = key;
  if (key) refresh();
});
const getBackupLock = () => ({ isOn: store.loadBackupLock(), key: backupKey });

// 사진을 백업하지 않았으면 기록을 백업할 때 함께 알린다.
function photoReminder(data) {
  const unsaved = photos.status(data.notes)?.unsaved ?? 0;
  return unsaved > 0 ? ` 아직 백업하지 않은 나들이 사진이 ${unsaved}장 있습니다. 사진 백업에서 저장하세요.` : '';
}

// 확인을 받고 고른 폴더나 다운로드 폴더에 백업 파일을 저장한다. 성공하면 message에 저장한 곳을 담고, 그만두면 null.
async function saveBackupFile() {
  await Promise.all([folderReady, backupKeyReady]);
  const folder = backupFolder;
  const { isOn: isLocked, key } = getBackupLock();
  if (isLocked && !key) return { ok: false, error: { code: 'no-key', message: '백업을 잠그는 열쇠를 찾지 못해 저장하지 않았습니다. 백업 파일 잠금에서 비밀번호를 다시 정해 주세요.' } };
  const now = new Date();
  const today = todayLocal(now);
  const name = backupFileName(today, timeLocal(now), isLocked);
  if (!await confirmBackup({ folderName: folder?.name ?? null, fileName: name, isLocked })) return null;
  const loaded = store.load();
  if (!loaded.ok) return loaded;
  let text = serializeBackup(loaded.data, isLocked);
  if (isLocked) {
    text = await lockText(text, key).catch(() => null);
    if (text === null) return { ok: false, error: { code: 'lock-failed', message: '백업 파일을 잠그지 못해 저장하지 않았습니다. 다시 시도해 주세요.' } };
  }
  let message = '백업 파일을 다운로드 폴더에 내려받습니다.';
  if (folder && await saveToFolder(folder, name, text)) {
    message = `${folder.name} 폴더에 저장하고 내용을 확인했습니다.`;
  } else {
    downloadText(name, text);
    if (folder) message = `${folder.name} 폴더에 저장하지 못해 다운로드 폴더에 내려받습니다. 백업과 복원에서 백업 폴더를 다시 골라 주세요.`;
  }
  const saved = store.saveLastBackup(today);
  if (!saved.ok) return saved;
  refresh();
  return { ok: true, message: message + photoReminder(loaded.data) };
}

// 교체한 뒤 다른 변경이 없을 때만 교체 전 데이터로 돌아간다.
function undoReplace(previous, replaced) {
  const result = change((data) => (JSON.stringify(data) === JSON.stringify(replaced)
    ? { ok: true, data: previous }
    : { ok: false, error: { code: 'changed', message: '복원한 뒤 일정이 바뀌어 되돌리지 않았습니다.' } }));
  if (!result.ok) reportFailure(result);
  else afterChange('복원을 취소하고 이전 일정으로 되돌렸습니다.');
}

function undoCompletion(id, added = null, original = null, isNew = false, taken = [], measured = []) {
  const result = change((data) => undoCompleteAndAdded(data, id, added, original, isNew, taken, measured));
  if (!result.ok) reportFailure(result);
  else afterChange([isNew ? '등록을 취소했습니다.' : '완료를 취소했습니다.', result.notice?.message].filter(Boolean).join(' '));
}

/** 완료 이력에서 취소한다. 잘못 눌렀으면 다시 완료로 되돌릴 수 있다. */
function cancelCompletion(id) {
  if (isDoubleTap()) return;
  const result = change((data) => undoComplete(data, id));
  if (!result.ok) {
    reportFailure(result);
    return;
  }
  if (!result.changed) {
    refresh();
    return;
  }
  const { item } = result.undone;
  // 잰 것은 방문을 취소해도 잰 것이므로 지우지 않고 알린다.
  const kept = item.type === 'visit' && hasVisitMeasures(result.data, item) ? '병원에서 잰 혈압·혈당은 그대로 있습니다.' : null;
  afterChange([item.skipped ? '건너뛰기를 취소했습니다.' : '완료를 취소했습니다.', result.notice?.message, kept].filter(Boolean).join(' '), () => {
    const redone = change((data) => redoComplete(data, result.undone));
    if (redone.ok) afterChange('원래대로 되돌렸습니다.');
    else reportFailure(redone);
  });
}

/**
 * 방문이나 약은 창에서 확인하고 한 번에 기록한다. isNew이면 이미 다녀온 방문을 새로 등록하는 것이다.
 * 기록하면 onSaved()를 부른 뒤 알린다. 창을 닫으면 아무것도 바꾸지 않고 null을 돌려준다.
 */
async function settleItem(item, { isNew = false, onSaved = refresh } = {}) {
  const data = loadData();
  const isVisit = item.type === 'visit';
  let result = null;
  const answer = await (isVisit ? askVisitDone : askMedicineDone)({ item, name: isHidden(item, data) ? null : itemTitle(item, data) }, ({ changes, added, measures }) => {
    result = change((latest) => finishItem(latest, item, { changes, added, isNew, measures }));
    return result;
  });
  if (!answer) return null;
  onSaved();
  if (!result.changed) return result;
  const completed = result.data.items.find(({ id }) => id === item.id);
  // 같은 일정이 이미 있으면 새로 만들지 않았으므로, 되돌릴 때 지우지 않는다.
  const next = result.existing ?? answer.added ?? result.data.items.find(({ id }) => id === completed.nextId);
  if (answer.wantsMedicine && (!addForm?.hasDraft() || await confirmNewDraft())) {
    addForm = createAddForm({ type: 'medicine', clinicId: completed.clinicId, startDate: visitDate(completed) });
    openAdd();
  }
  afterRecord([
    isVisit ? '방문 완료로 기록했습니다.' : '복용 완료로 기록했습니다.',
    next && (isVisit ? `다음 방문은 ${formatDate(next.dueDate, todayLocal())}입니다.` : (result.existing ? '새로 받은 약은 이미 등록되어 있습니다.' : '새로 받은 약도 등록했습니다.')),
    answer.measures?.length > 0 && '잰 것은 혈압·혈당·검사에서 볼 수 있습니다.',
    answer.hasCosts && '병원비는 지출에서 볼 수 있습니다.',
  ].filter(Boolean).join(' '), () => undoCompletion(item.id, result.existing ? null : answer.added, item, isNew, result.taken, result.measured));
  return result;
}

/** 생활은 확인할 것이 없어 바로 기록하고, 반복이면 다음 날짜를 알린다. */
function settleLife(item) {
  const result = change((data) => completeItem(data, item.id));
  if (!result.ok || !result.changed) {
    if (result.ok) refresh();
    else reportFailure(result);
    return;
  }
  const { nextId } = result.data.items.find(({ id }) => id === item.id);
  const next = result.data.items.find(({ id }) => id === nextId);
  // 다녀온 곳이면 나들이로 이어 적을 수 있게 한다. 지금 적지 않아도 완료 이력에서 적을 수 있다.
  const more = canBeOuting(result.data, item) && !outingOf(result.data, item.id)
    ? { text: '사진도 남길까요? 나중에 완료 이력에서 적어도 됩니다.', label: '나들이로 적기', onclick: () => writeOuting(item.id) } : null; // 알림은 누르면 사라지므로 두 번 눌리지 않는다.
  afterRecord(`한 일로 기록했습니다.${next ? ` 다음은 ${formatDate(next.dueDate, todayLocal())}입니다.` : ''}`, () => undoCompletion(item.id, null, item), more);
}

/** 납부는 낸 금액과 낸 날을 확인하고 완료하거나, 이번만 건너뛴다. */
async function settlePayment(item) {
  const data = loadData();
  const isLast = isLastPayment(data, item);
  let result = null;
  const answer = await askPayment({ item, name: isHidden(item, data) ? null : itemTitle(item, data), last: previousPayment(data.items, item), isLast }, ({ amount, memo, paidDate }) => {
    result = change((latest) => completeItem(latest, item.id, { today: paidDate, changes: { amount, memo } }));
    return result;
  });
  if (answer === 'edit') actions.edit(item.id);
  if (answer === 'skip') result = change((latest) => completeItem(latest, item.id, { changes: { skipped: true } }));
  if (answer !== 'paid' && answer !== 'skip') return;
  if (!result.ok) {
    reportFailure(result);
    return;
  }
  if (!result.changed) {
    refresh();
    return;
  }
  const { nextId } = result.data.items.find((candidate) => candidate.id === item.id);
  const next = result.data.items.find((candidate) => candidate.id === nextId);
  let more = '';
  if (next) more = ` 다음 납부기한은 ${formatDate(next.dueDate, todayLocal())}입니다.`;
  else if (isLast) more = ' 납입 만기가 되어 다음 납부는 없습니다.';
  afterRecord(`${answer === 'paid' ? '납부 완료로 기록했습니다.' : '이번 납부를 건너뛰었습니다.'}${more}`, () => undoCompletion(item.id, null, item));
}

// 확인하거나 건너뛴 뒤 다음 입금 예정일을 알린다. message는 무엇을 했는지이다.
function afterDeposit(result, pensionId, message) {
  const pension = findEntry(result.data.pensions, pensionId);
  const next = nextPendingMonth(result.data, pension);
  const more = next === null ? ' 받을 입금을 모두 확인했습니다.' : ` 다음 예정일: ${formatDate(payDate(pension, next).date, todayLocal())}`;
  afterRecord(`${message}${more}`, () => {
    const undone = change((data) => undoSaveDeposit(data, result));
    if (undone.ok) afterChange('입금 완료를 되돌렸습니다.');
    else reportFailure(undone);
  });
}

function cancelDeposit(record) {
  const result = change((data) => removeDeposit(data, record.id));
  if (!result.ok) {
    reportFailure(result);
    return;
  }
  const more = result.returns ? '확인할 입금에 다시 나옵니다.' : '챙기기 시작하기 전이거나 받는 기간에 없는 달이라 확인할 입금에는 나오지 않습니다. 다시 넣으려면 지난 입금 넣기를 쓰세요.';
  afterChange(`${record.skipped ? '건너뛰기를' : '입금 완료를'} 취소했습니다. ${more}`, () => {
    const restored = change((data) => restoreDeposit(data, result.removed));
    if (restored.ok) afterChange('기록을 다시 넣었습니다.');
    else reportFailure(restored);
  });
}

/** 실손보험 청구 표시를 바꾸는 apply를 돌려준다. 바꾸면 알릴 때 되돌릴 수 있게 앞뒤를 기억한다. */
function claimChange(apply) {
  const step = { result: null, before: null };
  step.run = (...values) => {
    step.result = change((data) => {
      step.before = data.claims;
      return apply(data, ...values);
    });
    return step.result;
  };
  return step;
}

function afterNotes(result, before, message, more = null) {
  afterChange(message, () => {
    const undone = change((data) => restoreNotes(data, before, result.data.notes));
    if (undone.ok) afterChange('바꾸기 전으로 되돌렸습니다.');
    else reportFailure(undone);
  }, false, more);
}

/** 일기·아이디어를 바꾸고 되돌릴 수 있게 알린다. */
function changeNotes(apply, message) {
  let before = null;
  const result = change((data) => {
    before = data.notes;
    return apply(data);
  });
  if (result.ok) afterNotes(result, before, message);
  else reportFailure(result);
  return result.ok;
}

function afterClaim({ result, before }, message) {
  if (!result.ok) {
    reportFailure(result);
    return;
  }
  afterChange(message, () => {
    const undone = change((data) => restoreClaims(data, before, result.data.claims));
    if (undone.ok) afterChange('바꾸기 전으로 되돌렸습니다.');
    else reportFailure(undone);
  });
}

// 저장한 것과 쓰던 내용을 모두 지운다. 앱 잠금도 꺼진다.
async function eraseAll() {
  const result = store.clearAll();
  if (!result.ok) return result;
  await folderStore.save(null);
  await folderStore.saveKey(null);
  await photos.clear();
  backupFolder = null;
  backupKey = null;
  addForm = null;
  pastForm = null;
  return result;
}

/** 한 생활 일정을 나들이로 이어 적는다. 간 곳과 날짜는 채워 둔다. 이미 적었으면 그것을 연다. */
async function writeOuting(itemId) {
  const data = loadData();
  const item = data.items.find(({ id }) => id === itemId);
  const written = outingOf(data, itemId);
  if (written) actions.openOuting(written.id);
  if (!item || written) return;
  let result = null;
  let before = null;
  const answer = await askNote(outingFrom(data, item, todayLocal()), photos, (fields) => {
    result = change((latest) => {
      before = latest.notes;
      return addNote(latest, fields);
    });
    return result;
  });
  if (answer === 'saved') {
    const { id } = outingOf(result.data, itemId);
    afterNotes(result, before, '나들이에 적었습니다.', { text: '일기·아이디어·나들이에 모아 둡니다.', label: '나들이 보기', onclick: () => actions.openOuting(id) });
  }
}

const actions = {
  /** 그 달의 입금을 확인하거나, 이미 확인했으면 고친다. */
  async openDeposit(pensionId, month) {
    if (isDoubleTap()) return;
    const data = loadData();
    const entry = findDeposit(data, pensionId, month, todayLocal());
    if (!entry) return;
    let result = null;
    const answer = await askDeposit(entry, data, (fields, keepAmount) => {
      result = change((latest) => saveDeposit(latest, pensionId, month, fields, keepAmount));
      return result;
    });
    if (answer === 'edit') actions.editPension(pensionId);
    if (answer === 'cancel') cancelDeposit(entry.record);
    if (answer === 'skip') result = change((latest) => saveDeposit(latest, pensionId, month, { receivedDate: null, amount: null, bank: null, memo: '', skipped: true }));
    if (answer !== 'saved' && answer !== 'skip') return;
    if (!result.ok) reportFailure(result);
    else afterDeposit(result, pensionId, answer === 'skip' ? '이번 입금을 건너뛰었습니다.' : entry.record ? '입금 기록을 고쳤습니다.' : '입금 완료로 기록했습니다.');
  },
  /** 연금을 고르게 하고 그 연금의 다음 입금을 확인한다. 연금이 없으면 먼저 추가한다. */
  async addDeposit() {
    const data = loadData();
    const answer = data.pensions.length === 0 ? 'add' : await askPension(data);
    if (answer === 'add') actions.addPension();
    else if (answer) {
      lastTap = -Infinity; // 창에서 고른 것은 연달아 누른 것이 아니다.
      await actions.openDeposit(answer.pensionId, answer.month);
    }
  },
  async complete(item) {
    if (isDoubleTap()) return;
    if (item.type === 'life') settleLife(item);
    else await (item.type === 'payment' ? settlePayment(item) : settleItem(item));
  },
  /** target은 { date, slot, medicineIds }. status가 null이면 기록을 지운다. */
  async recordDoses(target, status) {
    if (isDoubleTap()) return;
    if (status === 'skipped') {
      const data = loadData();
      const must = target.medicineIds.map((id) => findEntry(data.medicines, id)).filter((medicine) => medicine?.must);
      if (must.length > 0 && !await confirmSkipMust(must.map((medicine) => (hiddenIn(data, medicine) ? '약 (이름 숨김)' : medicine.name)))) return;
    }
    // 지난 날의 기록은 실제로 먹은 시각을 알 수 없어 비워 둔다.
    const time = target.date === todayLocal() ? timeLocal() : null;
    const result = change((data) => recordDoses(data, target, status, time));
    if (!result.ok) {
      reportFailure(result);
      return;
    }
    const done = { taken: '약을 먹은 것으로 기록했습니다.', skipped: '약을 건너뛴 것으로 기록했습니다.' }[status] ?? '약의 기록을 지웠습니다.';
    afterChange(`${SLOT_LABEL[target.slot]} ${done}`, () => {
      const undone = change((data) => restoreDoses(data, target, result.previous));
      if (undone.ok) afterChange('기록을 되돌렸습니다.');
      else reportFailure(undone);
    });
  },
  /** 꼭 챙길 약에 빠진 것을 채우는 곳을 연다. 끝난 약은 앞의 처방을 이어받는다. */
  async planMedicine(id) {
    if (isDoubleTap()) return;
    const today = todayLocal();
    const plan = unplannedMedicines(loadData(), today).find(({ medicine }) => medicine.id === id);
    if (!plan) refresh();
    else if (plan.reason === 'slots') actions.editMedicine(id);
    // 아직 복용 완료로 기록하지 않았으면 그 창에서 새로 받은 약도 함께 받는다.
    else if (plan.last?.completedAt === null) await settleItem(plan.last);
    else if (!addForm?.hasDraft() || await confirmNewDraft()) {
      const next = plan.last && addDays(plan.endDate, 1);
      addForm = createAddForm({ type: 'medicine', medicineId: id, clinicId: plan.last?.clinicId, startDate: next && (next > today ? next : today), from: plan.last });
      openAdd();
    }
  },
  /** 꼭 챙길 약 표시만 끈다. 약과 기록은 그대로 둔다. */
  unmarkMust(id) {
    if (isDoubleTap()) return;
    const result = change((data) => medicineCatalog.setMust(data, id, false));
    if (!result.ok) {
      reportFailure(result);
      return;
    }
    afterChange('꼭 챙길 약 표시를 껐습니다. 약과 기록은 그대로 있습니다.', () => {
      const undone = change((data) => medicineCatalog.setMust(data, id, true));
      if (undone.ok) afterChange('꼭 챙길 약으로 되돌렸습니다.');
      else reportFailure(undone);
    });
  },
  changeTheme(theme) {
    const result = store.saveTheme(theme);
    if (result.ok) {
      applyTheme(themeAt(theme, timeLocal()));
      tintBar(container);
    }
    return result;
  },
  changeFolds(remember) {
    return store.saveFolds(withRemember(store.loadFolds(), remember));
  },
  resetFolds() {
    const result = store.saveFolds({ ...store.loadFolds(), open: {} });
    if (result.ok) foldMemory.reset();
    return result;
  },
  changeLetters(letters) {
    const result = store.saveLetters(letters);
    if (result.ok) applyLetters(letters);
    return result;
  },
  changeSunStyle: store.saveSunStyle,
  changeFavorites: store.saveFavorites,
  changeBackupCycle: store.saveBackupCycle,
  changeVoiceWait: store.saveVoiceWait,
  /** 구글 음성 인식을 고를 때는 동의를 받는다. 그만두면 null을 돌려준다. */
  async changeDirectVoice(isOn) {
    if (isOn && !await confirmDirectVoice()) return null;
    return store.saveDirectVoice(isOn);
  },
  /** 읽어 주기를 켤 때는 동의를 받는다. 그만두면 null을 돌려준다. */
  async changeReadAloud(isOn) {
    if (isOn && !await confirmReadAloud()) return null;
    return store.saveReadAloud(isOn);
  },
  /** 읽어 주기를 눌렀을 때 읽어도 되는지. 동의한 적이 없으면 묻는다. */
  async allowReading() {
    if (store.loadReadAloud()) return true;
    const result = await actions.changeReadAloud(true);
    if (result?.ok === false) reportFailure(result);
    return result?.ok === true;
  },
  doses: () => navigate('doses', current === views.board ? 'board' : null),
  doseTimes: () => navigate('doseTimes'),
  undoComplete: cancelCompletion,
  edit(id) {
    editFrom = ['medicalYear', 'visitLog'].includes(shownName) ? shownName : ['flow', 'payments'].find((name) => current === views[name]) ?? 'list';
    navigate('edit', id);
  },
  // 목록과 흐름은 같은 메뉴라 뒤로 가기에 쌓지 않는다.
  schedule: (view) => navigate(view, null, true),
  add: () => openAdd(),
  list: () => navigate('list'),
  /** 종류를 골라 둔 등록 화면을 연다. 쓰던 내용은 그대로 둔다. */
  start(type) {
    addForm ??= createAddForm();
    addForm.chooseType(type);
    openAdd();
  },
  help: () => navigate('help'),
  /** 사용 방법의 한 질문을 펼쳐서 연다. */
  openHelp(question) {
    navigate('help');
    views.help.open(question);
  },
  openFlow: () => navigate('flow'),
  /** 일정의 목록에서 찾는다. */
  findItems(query) {
    views.list.find(query);
    navigate('list');
  },
  guide: () => navigate('guide'),
  calories: () => navigate('calories'),
  board: () => navigate('board'),
  settings: () => navigate('settings'),
  theme: () => navigate('theme'),
  letters: () => navigate('letters'),
  folds: () => navigate('folds'),
  sun: () => navigate('sun'),
  favorites: () => navigate('favorites'),
  backupCycle: () => navigate('backupCycle'),
  voice: () => navigate('voice'),
  reading: () => navigate('reading'),
  backup: () => navigate('backup'),
  /** 꺼져 있으면 바로 비밀번호를 정하고, 켜져 있으면 관리하는 화면을 연다. */
  async backupLock() {
    await backupKeyReady;
    if (store.loadBackupLock() || !canHash()) navigate('backupLock');
    else await actions.setBackupPassword();
  },
  async setBackupPassword() {
    const isChange = store.loadBackupLock();
    const isSaved = await askNewPassword(isChange, async (password) => {
      const key = await makeBackupKey(password).catch(() => null);
      if (!key) return { ok: false, error: { message: '이 브라우저에서는 백업 파일을 잠글 수 없습니다.' } };
      const saved = await folderStore.saveKey(key);
      if (!saved.ok) return saved;
      backupKey = key;
      return store.saveBackupLock(true);
    });
    if (isSaved) afterChange(isChange ? '비밀번호를 바꿨습니다. 새 비밀번호로 잠근 백업 파일을 저장해 두세요.' : '백업 파일 잠금을 켰습니다. 이제 백업 파일 저장을 눌러 잠근 파일을 만들어 두세요.');
  },
  checkBackupPassword: (password) => isBackupPassword(password, backupKey),
  async turnOffBackupLock() {
    if (!await confirmBackupUnlock()) return;
    const saved = store.saveBackupLock(false);
    if (!saved.ok) {
      reportFailure(saved);
      return;
    }
    backupKey = null;
    await folderStore.saveKey(null);
    afterChange('백업 파일 잠금을 껐습니다.');
  },
  about: () => navigate('about'),
  version: () => navigate('version'),
  checkUpdate: () => updates.check(),
  openUpdate: () => updates.open(),
  isUpdateReady: () => Boolean(updates?.isReady()),
  story: () => navigate('story'),
  lock: () => navigate('lock'),
  saveBackup: saveBackupFile,
  notify: (message) => afterChange(message),
  payCategory: (period, category) => navigate('payCategory', { period, category }),
  /** 실손보험 청구. 의료비나 자주 쓰는 것에서 열고, 연 화면으로 돌아간다. */
  /** 가스비와 지침. 전기와 수도도 같은 화면이다. */
  meter: (kindId) => navigate('meter', { kindId, from: current === views.settings ? 'settings' : null }),
  claims: () => navigate('claims', current === views.settings ? 'settings' : null),
  medicalYear: (year) => navigate('medicalYear', { year, from: current === views.settings ? 'settings' : null }),
  /** 보는 해를 바꾸면 돌아올 때도 그 해가 나오게 한다. */
  keepMedicalYear(year, from) {
    shownState = { name: 'medicalYear', id: { year, from } };
    history.replaceState(shownState, '');
  },
  async saveMedicalYear(year) {
    const fileName = `하루챙김-의료비-${year}.csv`;
    if (!await confirmTable(fileName)) return;
    const data = loadData();
    downloadText(fileName, medicalCsv(data, medicalYear(data, year), COST_METHOD_LABEL), 'text/csv');
    showToast('표 파일을 다운로드 폴더에 내려받습니다.');
  },
  /** entries는 청구할 것에서 고른 것이다. 창에서 진료비나 약값만 고르면 나머지는 청구할 것에 남는다. */
  async claimVisits(entries) {
    if (isDoubleTap()) return;
    let left = false;
    const step = claimChange((data, { claimedDate, entries: chosen }) => {
      left = entriesTotal(chosen) < entriesTotal(entries);
      return addClaim(data, chosen, claimedDate);
    });
    if (await askClaim(entries, step.run) === 'saved') afterClaim(step, `청구 완료로 기록했습니다. ${left ? '청구하지 않은 것은 청구할 것에 남아 있습니다.' : '입금되면 입금됐어요?를 누르세요.'}`);
  },
  dropVisits(entries) {
    if (isDoubleTap()) return;
    const step = claimChange((data) => dropVisits(data, entries));
    step.run();
    afterClaim(step, `${entries.length}건을 목록에서 뺐습니다.`);
  },
  returnVisit(id) {
    if (isDoubleTap()) return;
    const step = claimChange((data) => removeClaim(data, id));
    step.run();
    afterClaim(step, '청구할 것에 다시 넣었습니다.');
  },
  /** 청구한 것의 입금을 적거나 고치고, 청구나 입금을 취소한다. */
  async openClaim(entry) {
    if (isDoubleTap()) return;
    const { id, receivedDate } = entry.claim;
    const step = claimChange((data, fields) => setReceipt(data, id, fields));
    const answer = await askReceipt(entry, step.run);
    if (answer === 'saved') afterClaim(step, receivedDate === null ? '입금 완료로 기록했습니다.' : '입금 기록을 고쳤습니다.');
    if (answer !== 'cancel') return;
    const cancel = claimChange((data) => (receivedDate === null ? removeClaim(data, id) : setReceipt(data, id, { receivedDate: null, amount: null })));
    cancel.run();
    afterClaim(cancel, receivedDate === null ? '청구를 취소했습니다. 청구할 것에 다시 나옵니다.' : '입금 완료를 취소했습니다. 입금 기다리는 것에 다시 나옵니다.');
  },
  /** from은 지출이 아닌 화면에서 열 때 그 화면의 이름이다. */
  payTrend: (period, kindId, from = null) => navigate('payTrend', { period, kindId, from }),
  payments() {
    views.payments.reset();
    navigate('payments');
  },
  /** 현황판의 합계에서 지출이나 연금의 이번 달이나 올해를 연다. */
  openTotals(view, period) {
    views[view].reset(period);
    navigate(view);
  },
  pensions() {
    views.pensions.reset();
    navigate('pensions');
  },
  pensionList: () => navigate('pensionList'),
  pastDeposits: (id) => navigate('pastDeposits', id),
  addPension: () => navigate('pension'),
  editPension: (id) => navigate('pension', id),
  clinics: () => navigate('clinics'),
  addClinic: () => navigate('clinic'),
  editClinic: (id) => navigate('clinic', id),
  medicines: () => navigate('medicines'),
  addMedicine: () => navigate('medicine'),
  payees: () => navigate('payees'),
  addPayee: () => navigate('payee'),
  pastPayments: (id) => navigate('pastPayments', id),
  pastVisits: (id) => navigate('pastVisits', id),
  editPayee: (id) => navigate('payee', id),
  payKinds: () => navigate('payKinds'),
  addPayKind: () => navigate('payKind'),
  lifeKinds: () => navigate('lifeKinds'),
  addLifeKind: () => navigate('lifeKind'),
  editLifeKind: (id) => navigate('lifeKind', id),
  editPayKind: (id) => navigate('payKind', id),
  showPhoto,
  /** 병원에서 보여 주기. 연 화면으로 돌아간다. */
  hospital: () => navigate('hospital', ['board', 'settings'].find((name) => current === views[name]) ?? null),
  /** 진료 때 물어볼 것. 현황판이나 병원 관리에서 연다. */
  /** year는 처음 보여줄 해('YYYY')이고 없으면 내역이 있는 가까운 때를 보여준다. */
  visitLog: (clinicId, year = null) => navigate('visitLog', { clinicId, year, from: shownName === 'medicalYear' ? 'medicalYear' : 'clinics' }),
  /** 고른 기간을 기억해, 방문을 고치고 돌아오면 그대로 보여준다. */
  keepVisitLog(id) {
    shownState = { name: 'visitLog', id };
    history.replaceState(shownState, '');
  },
  questions: (clinicId) => navigate('questions', { clinicId, from: current === views.board ? 'board' : 'clinics' }),
  addQuestion: (clinicId, text) => change((data) => addQuestion(data, clinicId, text)),
  setAsked(id, asked) {
    const result = change((data) => setAsked(data, id, asked));
    if (!result.ok) reportFailure(result);
  },
  removeQuestion(id) {
    const result = change((data) => removeQuestion(data, id));
    if (!result.ok) {
      reportFailure(result);
      return;
    }
    afterChange('물어볼 것을 지웠습니다.', () => {
      const restored = change((data) => restoreQuestion(data, result));
      if (restored.ok) afterChange('다시 넣었습니다.');
      else reportFailure(restored);
    });
  },
  /** 일기·아이디어. */
  notes: () => navigate('notes'),
  /** 나들이만 보는 화면으로 바로 연다. */
  outings: () => navigate('notes', { shown: 'outing' }),
  openOuting: (id) => navigate('outing', id),
  writeOuting(itemId) {
    if (!isDoubleTap()) return writeOuting(itemId);
  },
  /** 고른 구분과 보던 때를 기억해, 나들이를 크게 보고 돌아오면 그대로 보여준다. */
  keepNotes(id) {
    shownState = { name: 'notes', id };
    history.replaceState(shownState, '');
  },
  async savePhoto({ photoId, date }) {
    const bytes = await photos.loadFull(photoId);
    if (bytes) downloadText(`나들이-${date}.jpg`, bytes, 'image/jpeg');
    showToast(bytes ? '사진을 다운로드 폴더에 내려받습니다.' : '사진이 이 휴대폰에 없습니다.', { isError: !bytes });
  },
  photoBackup: () => navigate('photoBackup'),
  /** tell(글)은 얼마나 했는지 알린다. 잘못되었으면 결과를 돌려주어 화면에 쓴다. */
  async savePhotos(tell) {
    await Promise.all([folderReady, backupKeyReady]);
    const { isOn: isLocked, key } = getBackupLock();
    if (isLocked && !key) return { ok: false, error: { code: 'no-key', message: '백업을 잠그는 열쇠를 찾지 못해 저장하지 않았습니다. 백업 파일 잠금에서 비밀번호를 다시 정해 주세요.' } };
    const result = await photos.save(loadData().notes, { folder: backupFolder, isLocked, key }, tell);
    if (result.ok) showToast(result.message, { keep: true });
    return result;
  },
  async restorePhotos(files, tell) {
    const result = await photos.restore(files, loadData().notes, tell);
    if (result?.ok) showToast(result.message, { keep: true });
    return result;
  },
  /** 적었으면 true. 못 적었으면 알린다. */
  addNote: (fields) => changeNotes((data) => addNote(data, fields), '적었습니다.'),
  /** onSaved(날짜)는 화면이 그 달을 보여주게 한다. */
  async openNote(note, onSaved) {
    if (isDoubleTap()) return;
    let result = null;
    let before = null;
    const answer = await askNote(note, photos, (fields) => {
      result = change((data) => {
        before = data.notes;
        return updateNote(data, note.id, fields);
      });
      return result;
    });
    if (answer === 'saved') {
      onSaved(result.data.notes.find(({ id }) => id === note.id).date);
      afterNotes(result, before, '고쳤습니다.');
    }
    if (answer === 'delete' && await confirmDeleteNote(note.place ? `${note.place}\n${note.text}`.trim() : note.text)) changeNotes((data) => removeNote(data, note.id), '삭제했습니다.');
  },
  install: () => installer.start(installer.state().way),
  closeInstall() {
    const result = installer.close();
    if (result.ok) afterChange('전체의 앱 정보에서 언제든 설치할 수 있습니다.');
    else reportFailure(result);
  },
  /** kind를 주면 혈압, 혈당, 검사 수치 가운데 그것을 고른 채로 연다. */
  measures(kind) {
    if (typeof kind === 'string') views.measures.pick(kind);
    navigate('measures');
  },
  /** 혈압이나 혈당을 적는다. entry가 있으면 고치거나 지운다. */
  async openMeasure(kind, entry = null) {
    if (isDoubleTap()) return;
    let result = null;
    const answer = await askMeasure(kind, entry, (fields) => {
      result = change((data) => (entry ? updateMeasure(data, entry.id, fields) : addMeasures(data, [fields])));
      return result;
    });
    if (answer === 'delete') {
      if (await confirmDeleteMeasure(measureText(entry, todayLocal()))) actions.deleteMeasure(entry.id);
      return;
    }
    if (answer !== 'saved') return;
    const undo = (data) => (entry ? updateMeasure(data, entry.id, result.previous) : removeMeasure(data, result.added[0].id));
    afterChange(entry ? '기록을 고쳤습니다.' : `${kind === 'pressure' ? '혈압을' : '혈당을'} 적었습니다.`, () => {
      const undone = change(undo);
      if (undone.ok) afterChange(entry ? '고치기 전으로 되돌렸습니다.' : '적은 것을 취소했습니다.');
      else reportFailure(undone);
    });
  },
  deleteMeasure(id) {
    const result = change((data) => removeMeasure(data, id));
    if (!result.ok) {
      reportFailure(result);
      return;
    }
    afterChange('기록을 삭제했습니다.', () => {
      const restored = change((data) => restoreMeasure(data, result));
      if (restored.ok) afterChange('기록을 다시 넣었습니다.');
      else reportFailure(restored);
    });
  },
  /** 살펴볼 검사 항목을 고른다. */
  async chooseLabTests() {
    const answer = await askLabTests(loadData(), (picked, added) => change((data) => setLabTests(data, picked, added)));
    if (answer === 'saved') refresh();
  },
  /** 결과지 한 장을 적거나 고친다. 처음이면 살펴볼 항목부터 고른다. */
  async openLab(lab = null) {
    if (isDoubleTap()) return;
    const isPicked = () => shownTests(loadData()).length > 0;
    if (!lab && !isPicked()) await actions.chooseLabTests();
    if (!lab && !isPicked()) return;
    let result = null;
    let answer = null;
    let draft = null;
    do {
      answer = await askLab(lab, loadData(), draft, (fields) => {
        result = change((data) => (lab ? updateLab(data, lab.id, fields) : addLab(data, fields)));
        return result;
      });
      draft = answer?.draft ?? null;
      if (draft) await actions.chooseLabTests();
    } while (draft && isPicked());
    if (answer === 'delete') {
      if (await confirmDeleteLab(formatDate(lab.date, todayLocal()))) actions.deleteLab(lab.id);
      return;
    }
    if (answer !== 'saved') return;
    afterChange(lab ? '검사 결과를 고쳤습니다.' : '검사 결과를 적었습니다.', () => {
      const undone = change((data) => {
        if (!lab) return removeLab(data, result.added);
        const { id, ...fields } = result.previous;
        return updateLab(data, id, fields);
      });
      if (undone.ok) afterChange(lab ? '고치기 전으로 되돌렸습니다.' : '적은 것을 취소했습니다.');
      else reportFailure(undone);
    });
  },
  deleteLab(id) {
    const result = change((data) => removeLab(data, id));
    if (!result.ok) {
      reportFailure(result);
      return;
    }
    afterChange('검사 결과를 삭제했습니다.', () => {
      const restored = change((data) => restoreLab(data, result));
      if (restored.ok) afterChange('검사 결과를 다시 넣었습니다.');
      else reportFailure(restored);
    });
  },
  /** 계량기 지침을 적거나 고친다. onSaved(날짜)는 화면이 그 달을 보여주게 한다. */
  async openReading(kindId, reading, onSaved) {
    if (isDoubleTap()) return;
    let step = null;
    const run = (apply) => {
      let before = null;
      const result = change((data) => {
        before = data.meterReadings;
        return apply(data);
      });
      step = { result, before };
      return result;
    };
    let date = null;
    const answer = await askReading(kindId, reading, loadData(), (fields) => {
      date = fields.date;
      return run((data) => (reading ? updateReading(data, reading.id, fields) : addReading(data, kindId, fields)));
    });
    if (answer === 'delete') {
      if (!await confirmDeleteReading(formatDate(reading.date, todayLocal()))) return;
      run((data) => removeReading(data, reading.id));
    } else if (answer !== 'saved') return;
    else onSaved(date);
    const { result, before } = step;
    if (!result.ok) {
      reportFailure(result);
      return;
    }
    afterChange(answer === 'delete' ? '지침을 삭제했습니다.' : reading ? '지침을 고쳤습니다.' : '지침을 적었습니다.', () => {
      const undone = change((data) => restoreReadings(data, before, result.data.meterReadings));
      if (undone.ok) afterChange('바꾸기 전으로 되돌렸습니다.');
      else reportFailure(undone);
    });
  },
  async openLabRange(test) {
    if (isDoubleTap()) return;
    let result = null;
    const answer = await askLabRange(test, ({ range }) => {
      result = change((data) => setLabRange(data, test.id, range));
      return result;
    });
    if (answer !== 'saved') return;
    afterChange('범위를 저장했습니다.', () => {
      const undone = change((data) => setLabRange(data, test.id, result.previous));
      if (undone.ok) afterChange('전의 범위로 되돌렸습니다.');
      else reportFailure(undone);
    });
  },
  async chooseMeasurePlace() {
    const place = await askMeasurePlace(store.loadMeasurePlace());
    if (place === null) return;
    const result = store.saveMeasurePlace(place);
    if (result.ok) refresh();
    else reportFailure(result);
  },
  compareVisits: (kind, timing) => navigate('measureCompare', { kind, timing }),
  async chooseVisitClinic(current) {
    const id = await askVisitClinic(visitedClinics(loadData(), todayLocal()), current, todayLocal());
    if (id === null) return;
    const result = store.saveMeasureClinic(id);
    if (result.ok) refresh();
    else reportFailure(result);
  },
  /** 참고 범위를 보여주고, 의사가 알려 준 범위를 적게 한다. */
  async openRanges(kind) {
    if (await showRanges(kind, loadData()) !== 'edit') return;
    let result = null;
    const answer = await askOwnRanges(kind, loadData(), (fields) => {
      result = change((data) => setRanges(data, fields));
      return result;
    });
    if (answer !== 'saved') return;
    afterChange('참고 범위를 바꿨습니다.', () => {
      const undone = change((data) => setRanges(data, result.previous));
      if (undone.ok) afterChange('전의 참고 범위로 되돌렸습니다.');
      else reportFailure(undone);
    });
  },
  addAllergy: () => navigate('allergy'),
  editAllergy: (id) => navigate('allergy', id),
  editMedicine: (id) => navigate('medicine', id),
  restoreBackup() {
    const result = store.restoreBackup();
    if (result.ok) afterChange('직전 저장본으로 복구했습니다.');
    else reportFailure(result);
  },
  async exportFile() {
    const result = await saveBackupFile();
    if (result?.ok) afterChange(result.message, null, true);
    else if (result) reportFailure(result);
  },
  async chooseBackupFolder() {
    await folderReady;
    const answer = await askBackupFolder(backupFolder);
    if (!answer) return;
    const picked = answer === 'pick' ? await pickFolder() : { ok: true, folder: null };
    if (!picked.ok) {
      reportFailure(picked);
      return;
    }
    if (answer === 'pick' && !picked.folder) return;
    const previous = backupFolder;
    await setBackupFolder(picked.folder, () => setBackupFolder(previous));
  },
  /** 파일이 잘못되었으면 오류를 돌려주고 아무것도 바꾸지 않는다. */
  async importFile(file) {
    const tooBig = checkBackupSize(file.size);
    if (tooBig) return tooBig;
    let text;
    try {
      text = await file.text();
    } catch {
      return { ok: false, error: { code: 'read-failed', message: '파일을 읽지 못했습니다. 다시 골라 주세요.' } };
    }
    const locked = readLocked(text);
    if (locked) {
      if (!locked.ok) return locked;
      if (!canHash()) return { ok: false, error: { code: 'no-crypto', message: '이 브라우저에서는 잠긴 백업 파일을 열 수 없습니다.' } };
      text = await askFilePassword(backupFileDate(file.name), (password) => unlockText(locked.file, password));
      if (text === null) return { ok: true };
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) return parsed;

    const shown = store.load();
    const agreed = await confirmRestore({
      current: shown.ok ? shown.data : null, file: parsed.data, fileDate: backupFileDate(file.name), onBackup: saveBackupFile,
    });
    if (!agreed) return { ok: true };
    const previous = store.load();
    const replaced = store.replaceAll(parsed.data);
    if (!replaced.ok) return replaced;
    afterChange(`백업 파일의 내용으로 바꿨습니다. 일정 ${parsed.data.items.length}건, 병원 ${parsed.data.clinics.length}곳, 약 ${parsed.data.medicines.length}종, 납부 대상 ${parsed.data.payees.length}개, 연금 ${parsed.data.pensions.length}개.`,
      previous.ok ? () => undoReplace(previous.data, parsed.data) : null, true);
    return { ok: true };
  },
  async clearAll() {
    const shown = store.load();
    if (!await confirmClear({ current: shown.ok ? shown.data : null, lastBackup: store.loadLastBackup(), onBackup: saveBackupFile })) return;
    const result = await eraseAll();
    if (result.ok) afterChange('모두 삭제했습니다.');
    else reportFailure(result);
  },
};

let updates = null; // 새 버전 알림. 화면을 모두 만든 뒤에 시작한다.
const foldMemory = createFoldMemory(store);
// 설치할 수 있게 되면 현황판과 전체에서만 다시 그린다. 쓰던 화면은 건드리지 않는다.
const refreshInstall = () => { if (current === views?.board || current === views?.settings) refresh(); };
const installer = createInstaller({
  loadInstall: store.loadInstall, saveInstall: store.saveInstall, onChange: refreshInstall,
  onInstalled() {
    refreshInstall();
    showToast('설치했습니다. 이제 홈 화면의 하루챙김 아이콘으로만 여세요.', { keep: true });
  },
});

const context = { photos, getInstall: installer.state, load: store.load, loadFolds: store.loadFolds, foldMemory, loadLastBackup: store.loadLastBackup, loadBackupCycle: store.loadBackupCycle, getKeepState: keeper.state, getBackupFolder: () => backupFolder, getBackupLock, loadTheme: store.loadTheme, loadLetters: store.loadLetters, loadSunStyle: store.loadSunStyle, loadFavorites: store.loadFavorites, loadMeasurePlace: store.loadMeasurePlace, loadMeasureView: store.loadMeasureView, saveMeasureView: store.saveMeasureView, loadMeasureClinic: store.loadMeasureClinic, loadDirectVoice: store.loadDirectVoice, loadVoiceWait: store.loadVoiceWait, loadReadAloud: store.loadReadAloud, loadLock: store.loadLock, saveLock: store.saveLock, keys: createLockKeys(store), actions };
const views = {
  board: createBoard(context), flow: createFlow(context), list: createList(context), settings: createSettings(context),
  theme: createThemePage(context), letters: createLettersPage(context), sun: createSunPage(context), measures: createMeasuresPage(context), favorites: createFavoritesPage(context), folds: createFoldsPage(context), voice: createVoicePage(context), reading: createReadPage(context), backup: createBackupPage(context), photoBackup: createPhotoBackupPage(context), backupLock: createBackupLockPage(context), backupCycle: createBackupCyclePage(context), about: createAboutPage(context), version: createVersionPage(context), story: createStoryPage(context), lock: createLockPage(context), guide: createGuide(context), help: createHelp(context),
  clinics: createClinicList(context), medicines: createMedicineList(context),
  payees: createPayeeList(context), payKinds: createPayKindList(context), lifeKinds: createLifeKindList(context), payments: createPayments(context),
  pensions: createPensions(context), pensionList: createPensionList(context),
};

useWait(store.loadVoiceWait);
useVoiceFields({ loadDirectVoice: store.loadDirectVoice });
useVoiceFill({ loadDirectVoice: store.loadDirectVoice });

// 다른 메뉴를 보고 와도 쓰던 내용이 남도록 등록할 때까지 같은 화면을 쓴다.
let addForm = null;
let pastForm = null; // { name, id, screen }. 납부 대상이나 연금을 바꾸면 새로 만든다.

function loadData() {
  const loaded = store.load();
  return loaded.ok ? loaded.data : emptyData();
}

const onAddClinic = () => askNewClinic((fields) => change((data) => clinicCatalog.add(data, fields)));
const onAddMedicine = () => askNewMedicine(loadData(), (fields) => change((data) => medicineCatalog.add(data, fields)));

const onAddKind = () => askNewPayKind((fields) => change((data) => payKindCatalog.add(data, fields)));
const loadLifeKinds = () => loadData().lifeKinds;
const onAddLifeKind = () => askNewLifeKind(loadLifeKinds, (fields) => change((data) => lifeKindCatalog.add(data, fields)));
const onAddPayee = () => askNewPayee({ loadData, onAddKind }, (fields) => change((data) => payeeCatalog.add(data, fields)));

// 새로 등록하지 않고 이미 있는 일정을 고친다.
function fixExisting(existing, fields) {
  const result = change((data) => updateItem(data, existing.id, fields));
  if (result.ok) {
    addForm = null;
    navigate('board');
    showToast(`이미 있던 ${particle(existing.type === 'visit' ? '방문' : '납부', '을', '를')} 고쳤습니다.`);
  }
  return result;
}

// 등록 화면에서 나가면 돌아갈 화면의 이름. 여기에 없는 화면에서 열면 현황판으로 간다.
const ADD_FROM = { board: '현황판', list: '일정', flow: '일정', payments: '지출', help: '사용 방법', settings: '전체' };

function openAdd() {
  if (shownName !== 'add') addFrom = ADD_FROM[shownName] ? shownName : 'board';
  navigate('add');
}

function createAddForm(initial = null) {
  return createForm({
    initial,
    onCancel: () => navigate(addFrom),
    loadData,
    loadDirectVoice: store.loadDirectVoice,
    onAddClinic,
    onAddMedicine,
    onAddPayee,
    onAddLifeKind,
    // 화면을 그대로 두고 이어서 등록한다. 남길 칸은 입력 화면이 정한다.
    onSaveMore(fields) {
      const result = change((data) => addItem(data, buildItem(fields)));
      if (result.ok) showToast('등록했습니다. 다음 약을 골라 주세요.');
      return result;
    },
    async onSave(fields) {
      const item = fields.type === 'life' ? upcoming(buildItem(fields), todayLocal()) : buildItem(fields);
      const data = loadData();
      if (item.type === 'life' && findSameLife(data, item)) return { ok: false, error: { code: 'same', message: '같은 생활 일정이 이미 있습니다.' } };
      const existing = findPending(data, item, todayLocal());
      if (existing) {
        const merged = mergeFields(existing, item);
        const answer = await askExisting(existing, merged, itemTitle(existing, data));
        if (answer === null) return null;
        if (answer === 'fix') return fixExisting(existing, merged);
      }
      // 다녀온 뒤에 등록하는 방문은 바로 완료로 넣는다.
      const visited = item.type === 'visit' && item.dueDate <= todayLocal() ? await askVisited(item) : false;
      if (visited === null) return null;
      const leave = () => {
        addForm = null;
        navigate('board');
      };
      if (visited) return settleItem(item, { isNew: true, onSaved: leave });
      const result = change((data) => addItem(data, item));
      if (result.ok) {
        leave();
        showToast(item.type === 'payment' && classifyDueDate(item.dueDate, todayLocal()) === 'later'
          ? '등록했습니다. 30일보다 뒤의 납부는 지출과 일정에서 볼 수 있습니다.'
          : '등록했습니다.');
      }
      return result;
    },
  });
}

function createEditForm(id) {
  const loaded = store.load();
  const item = loaded.ok && loaded.data.items.find((candidate) => candidate.id === id);
  if (!item) return null;
  // 한 해 의료비 정리는 보던 해가 방문 기록에 있으므로 앞 화면으로 돌아간다.
  const leave = () => (['medicalYear', 'visitLog'].includes(editFrom) ? history.back() : navigate(editFrom, null, true));
  const leaveSaved = () => leaveEditing(leave);
  return createForm({
    previous: item,
    loadData,
    onAddClinic,
    onAddMedicine,
    onAddPayee,
    onAddLifeKind,
    onCancel: leave,
    backName: { payments: '지출', medicalYear: '의료비 정리', visitLog: '다녀온 내역' }[editFrom] ?? '일정',
    onSave(fields) {
      const result = change((data) => updateItem(data, id, fields));
      if (result.ok) {
        leaveSaved();
        showToast('수정했습니다.');
      }
      return result;
    },
    async onDelete() {
      if (!await confirmDelete(item, itemTitle(item, loadData()))) return;
      const result = change((data) => removeItem(data, id));
      if (!result.ok) {
        reportFailure(result);
        return;
      }
      leaveSaved();
      showToast('삭제했습니다.', {
        onUndo() {
          const restored = change((data) => restoreItem(data, result.removed, result.index));
          if (restored.ok) afterChange('삭제를 취소했습니다.');
          else reportFailure(restored);
        },
      });
    },
  });
}

// 병원, 약, 납부 대상, 납부 종류, 연금의 추가·수정 화면. list는 저장 데이터의 목록 이름, view는 돌아갈 화면이다.
function createEntryEditor({ list, view = list, label, backName, catalog, createEntry, onSaved = null }, id) {
  const loaded = store.load();
  const previous = id && loaded.ok ? findEntry(loaded.data[list], id) : null;
  if (id && !previous) return null;
  const leave = () => navigate(view, null, true);
  const leaveSaved = () => leaveEditing(leave);
  return createCatalogScreen(list, label, createEntry, {
    previous,
    backName,
    onCancel: leave,
    onSave(fields) {
      const result = change((data) => (previous ? catalog.update(data, id, fields) : catalog.add(data, fields)));
      if (result.ok) {
        leaveSaved();
        showToast(previous ? `${label} 정보를 수정했습니다.` : `${particle(label, '을', '를')} 추가했습니다.`);
        onSaved?.(result.entry?.id ?? id, previous);
      }
      return result;
    },
    onDelete: previous && (async () => {
      // 쓰는 일정이 있으면 확인 창을 열기 전에 알린다.
      const check = catalog.remove(loadData(), id);
      if (!check.ok) {
        reportFailure(check);
        return;
      }
      if (!await confirmDeleteEntry(label, previous.name)) return;
      const result = change((data) => catalog.remove(data, id));
      if (!result.ok) {
        reportFailure(result);
        return;
      }
      leaveSaved();
      showToast(`${particle(label, '을', '를')} 삭제했습니다.`, {
        onUndo() {
          const restored = change((data) => catalog.restore(data, result));
          if (restored.ok) afterChange('삭제를 취소했습니다.');
          else reportFailure(restored);
        },
      });
    }),
  });
}

// 꼭 챙길 약으로 새로 표시했는데 복용 기간이 없으면 이어서 등록할지 묻는다.
async function askToPlan(id, previous) {
  const plan = unplannedMedicines(loadData(), todayLocal()).find(({ medicine }) => medicine.id === id);
  if (!plan || plan.reason === 'slots' || previous?.must) return;
  if (!await confirmPlan(plan.medicine.name)) return;
  lastTap = -Infinity; // 창에서 고른 것은 연달아 누른 것이 아니다.
  await actions.planMedicine(id);
}

const EDITORS = {
  clinic: { list: 'clinics', label: '병원', catalog: clinicCatalog, createEntry: createClinicForm },
  medicine: { list: 'medicines', label: '약', catalog: medicineCatalog, createEntry: (options) => createMedicineForm({ ...options, data: loadData(), allowReading: actions.allowReading }), onSaved: askToPlan },
  allergy: { list: 'allergies', view: 'medicines', label: '알레르기·부작용', backName: '약 관리', catalog: allergyCatalog, createEntry: createAllergyForm },
  payee: { list: 'payees', label: '납부 대상', catalog: payeeCatalog, createEntry: (options) => createPayeeForm({ ...options, loadData, onAddKind }) },
  payKind: { list: 'payKinds', label: '납부 종류', catalog: payKindCatalog, createEntry: createPayKindForm },
  lifeKind: { list: 'lifeKinds', label: '생활 종류', catalog: lifeKindCatalog, createEntry: (options) => createLifeKindForm({ ...options, loadKinds: loadLifeKinds }) },
  pension: { list: 'pensions', view: 'pensionList', label: '연금', catalog: pensionCatalog, createEntry: (options) => createPensionForm({ ...options, loadData }) },
};

// 지난 납부, 지난 입금, 지난 방문을 한꺼번에 넣는 화면. list는 저장 데이터의 목록 이름, view는 돌아갈 화면이다.
const PAST_FORMS = {
  pastPayments: { list: 'payees', view: 'payees', noun: '납부', create: (payee, options) => createPastPayments({ ...options, payee }), add: addPastPayments, remove: removePastPayments },
  pastDeposits: { list: 'pensions', view: 'pensionList', noun: '입금', create: (pension, options) => createPastDeposits({ ...options, pension }), add: addPastDeposits, remove: removePastDeposits },
  pastVisits: { list: 'clinics', view: 'clinics', noun: '방문', create: (clinic, options) => createPastVisits({ ...options, clinic }), add: (data, id, entries) => addPastVisits(data, id, entries, todayLocal()), remove: removePastVisits },
};

function openPastForm(name, id) {
  const { list, view, noun, create, add, remove } = PAST_FORMS[name];
  const entry = findEntry(loadData()[list], id);
  if (!entry) return null;
  const leave = () => {
    pastForm = null;
    navigate(view, null, true);
  };
  if (pastForm?.id !== id || pastForm.name !== name) {
    pastForm = { name, id, screen: create(entry, {
      loadData, onCancel: leave,
      onSave(entries) {
        const result = change((data) => add(data, id, entries));
        if (!result.ok) return result;
        leave();
        showToast(`지난 ${noun} ${new Set(entries.map((entry) => entry.date ?? entry)).size}건을 넣었습니다.`, {
          onUndo() {
            const undone = change((data) => remove(data, result.added));
            if (!undone.ok) reportFailure(undone);
            else afterChange(undone.kept > 0 ? `넣은 것을 취소했습니다. 그 사이에 고친 ${undone.kept}건은 남겼습니다.` : '넣은 것을 모두 취소했습니다.');
          },
        });
        return result;
      },
    }) };
  }
  pastForm.screen.render();
  pastForm.start ??= formState(pastForm.screen.element);
  return pastForm.screen;
}

function createDoseTimesEditor() {
  const leave = () => navigate('settings', null, true);
  return createDoseTimesScreen({
    doseTimes: loadData().doseTimes,
    onCancel: leave,
    onSave(times) {
      const result = change((data) => ({ ok: true, data: { ...data, doseTimes: times } }));
      if (result.ok) {
        leaveEditing(leave);
        showToast('복용 시간을 저장했습니다. 휴대폰 시계 앱의 알람도 맞춰 주세요.');
      }
      return result;
    },
  });
}

// 메뉴 이름과 다른 그림을 쓰는 메뉴.
const NAV_ICON = { list: 'calendar', payments: 'wallet', pensions: 'bank', settings: 'list' };

// 오른쪽 아래의 버튼. 화면마다 가장 자주 하는 일 하나이고, 여기에 없는 화면에서는 보이지 않는다.
const ADD_BUTTON = {
  board: ['등록', () => actions.add()], list: ['등록', () => actions.add()], flow: ['등록', () => actions.add()],
  payments: ['납부 등록', () => actions.start('payment')], pensions: ['입금 등록', () => actions.addDeposit()],
};

// 아래 메뉴에 없는 화면은 어느 메뉴에 속하는지 정해 둔다.
const PARENT_VIEW = {
  theme: 'settings', letters: 'settings', sun: 'settings', favorites: 'settings', measures: 'settings', measureCompare: 'settings', folds: 'settings', voice: 'settings', reading: 'settings', backup: 'settings', backupLock: 'settings', backupCycle: 'settings', about: 'settings', version: 'settings', story: 'settings', lock: 'settings', help: 'settings', guide: 'settings', calories: 'settings',
  clinics: 'settings', clinic: 'settings', medicines: 'settings', medicine: 'settings', allergy: 'settings', hospital: 'settings', questions: 'settings', doseTimes: 'settings', doses: 'settings', pension: 'settings', pensionList: 'settings', pastDeposits: 'settings', flow: 'list', payCategory: 'payments', payTrend: 'payments', meter: 'payments', claims: 'payments', medicalYear: 'payments',
  payees: 'settings', payee: 'settings', payKinds: 'settings', payKind: 'settings', lifeKinds: 'settings', lifeKind: 'settings', notes: 'settings', outing: 'settings', photoBackup: 'settings', pastPayments: 'settings', pastVisits: 'settings', visitLog: 'settings',
};

function show(name, id) {
  cancelListening(); // 다른 화면으로 가면 마이크를 끄고 읽기를 멈춘다.
  stopSpeaking();
  let view = views[name];
  if (name === 'add') {
    view = addForm ??= createAddForm();
    view.setBack(ADD_FROM[addFrom]);
  }
  if (name === 'edit') view = createEditForm(id);
  if (PAST_FORMS[name]) view = openPastForm(name, id);
  if (name === 'calories') view = createCalories(context); // 나갔다 오면 새로 시작한다.
  if (name === 'payCategory') view = createPayCategory(context, id);
  if (name === 'claims') view = createClaims(context, id);
  if (name === 'meter') view = createMeter(context, id);
  if (name === 'notes') view = createNotesPage(context, id); // 열 때마다 새로 시작한다.
  if (name === 'outing') view = createOutingPage(context, id);
  if (name === 'medicalYear') view = createMedicalYear(context, id);
  if (name === 'payTrend') view = createPayTrend(context, id);
  if (name === 'doses') view = createDoseHistory(context, id === 'board');
  if (name === 'hospital') view = createHospitalPage(context, id);
  if (name === 'measureCompare') view = createMeasureCompare(context, id);
  if (name === 'questions') view = createQuestionsPage(context, id);
  if (name === 'visitLog') view = createVisitLog(context, id);
  if (name === 'doseTimes') view = createDoseTimesEditor();
  if (EDITORS[name]) view = createEntryEditor(EDITORS[name], id);
  if (!view) {
    name = PAST_FORMS[name]?.view ?? EDITORS[name]?.view ?? EDITORS[name]?.list ?? 'list';
    view = views[name];
  }
  current = view;
  refresh();
  container.replaceChildren(view.element);
  pinSearches(container);
  tintBar(container);
  placeChanged();
  editing = name === 'edit' || name === 'doseTimes' || name === 'questions' || EDITORS[name] ? { element: view.element, start: formState(view.element) } : view.draft ? { element: view.draft, start: formState(view.draft) } : null;
  shownState = { name, id };
  for (const element of navButtons) {
    const shown = { add: addFrom, edit: editFrom, doses: id ?? 'doses', hospital: id ?? 'hospital', questions: id?.from, claims: id ?? 'claims', medicalYear: id?.from ?? 'medicalYear', meter: id?.from ?? 'meter' }[name] ?? name;
    const active = element.dataset.view === (PARENT_VIEW[shown] ?? shown);
    if (active) element.setAttribute('aria-current', 'page');
    else element.removeAttribute('aria-current');
  }
  const add = ADD_BUTTON[name];
  addButton.hidden = !add;
  if (add) addButton.replaceChildren(icon('add'), add[0]);
  shownName = name;
  window.scrollTo(0, 0);
  topBar.update();
  focusHeading();
  askToKeep();
}

addButton.addEventListener('click', () => ADD_BUTTON[shownName][1]());

// 지킬 일정이나 연금이 생기면 앱을 열 때마다 한 번 저장 보호를 요청한다. 처음 연 빈 앱에서는 묻지 않는다.
function askToKeep() {
  const { items, pensions, notes } = loadData();
  if (keepAsked || items.length + pensions.length + notes.length === 0) return;
  keepAsked = true;
  keeper.request();
}

// 저장한 뒤에는 묻지 않고 나간다.
function leaveEditing(leave) {
  editing = null;
  leave();
}

/** 저장하지 않은 내용이 있으면 물어보고, 나가도 되면 leave()를 부른다. */
async function askToLeave(leave) {
  if (await confirmLeave()) leaveEditing(leave);
}

/** 앱을 새로 열면 사라지는 것이 있는지. 다른 화면에 두고 온 등록과 지난 납부 넣기도 본다. */
const hasUnsaved = () => isUnsaved() || Boolean(addForm?.hasDraft()) || (pastForm !== null && isChanged(pastForm.screen.element, pastForm.start));

const isUnsaved = () => editing !== null && isChanged(editing.element, editing.start);

function navigate(name, id = null, replace = false) {
  if (isUnsaved()) {
    askToLeave(() => navigate(name, id, replace));
    return;
  }
  history[replace ? 'replaceState' : 'pushState']({ name, id }, '');
  show(name, id);
}

for (const element of navButtons) {
  const { view } = element.dataset;
  element.prepend(icon(NAV_ICON[view] ?? view));
  // 지출과 연금은 메뉴에서 열 때마다 이번 달부터 보여준다.
  // 전체는 메뉴에서 열 때마다 찾던 말을 비운다. 찾은 화면에서 돌아올 때는 남긴다.
  element.addEventListener('click', () => {
    if (view === 'settings' || view === 'board') views[view].reset();
    if (view === 'payments' || view === 'pensions') actions[view]();
    else navigate(view);
  });
}
// 창이 열려 있으면 뒤로 가기는 창만 닫고, 쓰던 내용이 있으면 먼저 묻는다. 이미 옮겨 간 방문 기록은 보던 화면으로 다시 맞춘다.
window.addEventListener('popstate', (event) => {
  const dialog = [...document.querySelectorAll('dialog:not(.lock)')].at(-1);
  if (dialog || isUnsaved()) {
    history.pushState(shownState, '');
    if (document.querySelector('dialog.lock')) return; // 잠긴 동안에는 뒤의 화면을 그대로 둔다.
    if (dialog) dialog.close();
    else askToLeave(() => history.back());
    return;
  }
  show(event.state?.name ?? 'board', event.state?.id);
});

const lock = createLock({
  ...context,
  backupInfo() {
    const date = store.loadLastBackup();
    return { place: backupFolder ? `${backupFolder.name} 폴더` : '다운로드 폴더', last: date && formatFullDate(date) };
  },
  /** 잠긴 화면의 초기화. 열려 있던 창과 화면을 닫고 백업 파일을 고를 수 있는 화면으로 간다. */
  async onReset() {
    const result = await eraseAll();
    if (!result.ok) return result;
    for (const dialog of document.querySelectorAll('dialog:not(.lock)')) dialog.close();
    leaveEditing(() => navigate('backup', null, true));
    showToast('초기화했습니다. 백업 파일이 있으면 아래의 백업 파일에서 복원을 눌러 되살리세요.', { keep: true });
    return result;
  },
  onOpen: () => { if (!document.querySelector('dialog')) focusHeading(); },
});


// 앱으로 돌아오거나 자정이 지나거나 약 먹을 때가 되면 날짜와 때를 다시 계산한다. 입력 화면은 다시 그리지 않는다.
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    cancelListening();
    stopSpeaking();
    lock.leave();
  } else {
    lock.back();
    refresh();
  }
});
window.addEventListener('pageshow', (event) => { if (event.persisted) { lock.back(); refresh(); } });
setInterval(() => { if (moment() !== shownMoment) refresh(); }, DAY_CHECK_MS);

guardDoubleTap();
lock.start();
// 읽지 못한 기록으로 정리하면 쓰는 사진까지 지우게 되므로 그때는 정리하지 않는다.
const loadedNotes = store.load();
photos.start(loadedNotes.ok ? loadedNotes.data.notes : null);
navigate('board', null, true);

// 오프라인 실행과 새 버전 알림. 등록하지 못해도 앱은 그대로 쓸 수 있다.
navigator.serviceWorker?.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
updates = startUpdates(container, { canReload: async () => !hasUnsaved() || confirmLeave(), onReady: () => views.version.refresh() });
