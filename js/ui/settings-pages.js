// 전체 화면에서 들어가는 화면: 화면 밝기, 글자체와 크기, 말로 등록, 읽어 주기, 백업과 복원, 알아 두세요.

import { canPickFolder } from './backup-folder.js';
import { backupLockLabel } from './backup-lock-setting.js';
import { backupCycleLabel } from './backup-remind.js';
import { h } from './dom.js';
import { formatFullDate } from './format.js';
import { appIcon, backTo, pageHead } from './heading.js';
import { createLettersPicker } from './letters.js';
import { photoBackupNote } from './photo-backup.js';
import { storageProblem } from './problem.js';
import { createReadSetting } from './read-aloud.js';
import { row } from './row.js';
import { createThemePicker } from './theme.js';
import { createVoiceSetting } from './voice-setting.js';

/** 전체에서 들어가는 화면의 틀. */
export const page = (picture, title, actions, ...children) => h('div', { class: 'narrow' },
  backTo('전체', actions.settings),
  pageHead(picture, title),
  h('div', { class: 'settings' }, children));

const sheet = (...children) => h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' }, children));

export function createThemePage({ loadTheme, actions }) {
  const theme = createThemePicker({ loadTheme, onChange: actions.changeTheme });
  return { element: page(['noon', 'morning'], '화면 밝기', actions, sheet(theme.element)), refresh: theme.refresh };
}

export function createLettersPage({ loadLetters, actions }) {
  const letters = createLettersPicker({ loadLetters, onChange: actions.changeLetters });
  return {
    element: page(['letters', 'evening'], '글자체와 크기', actions, ...letters.elements,
      h('p', { class: 'hint' }, '글자체 파일은 고를 때 이 앱의 주소에서 한 번만 받고, 그 뒤에는 인터넷이 없어도 나옵니다. 고딕은 약 0.6MB, 둥근 고딕은 약 0.3MB입니다.')),
    refresh: letters.refresh,
  };
}

export function createVoicePage({ loadDirectVoice, loadVoiceWait, actions }) {
  const voice = createVoiceSetting({ loadDirectVoice, loadVoiceWait, onChange: actions.changeDirectVoice, onWait: actions.changeVoiceWait });
  return {
    element: page(['mic', 'evening'], '말로 등록', actions, h('section', {}, h('h2', { class: 'section-title' }, '음성 인식 방법'), sheet(voice.element)), voice.waiting),
    refresh: voice.refresh,
  };
}

export function createReadPage({ loadReadAloud, actions }) {
  const reading = createReadSetting({ loadReadAloud, onChange: actions.changeReadAloud });
  return {
    element: page(['speaker', 'noon'], '읽어 주기', actions, h('section', {}, h('h2', { class: 'section-title' }, '약 설명 읽어 주기'), sheet(reading.element))),
    refresh: reading.refresh,
  };
}

export function createBackupPage({ load, photos, loadLastBackup, loadBackupCycle, getBackupFolder, getBackupLock, actions }) {
  const status = h('div');
  const lastBackup = h('span');
  const folderNote = h('span');
  const lockNote = h('span');
  const cycleNote = h('span');
  const photoNote = h('span');
  const exportButton = row('save', 'medicine', '백업 파일 저장', lastBackup, actions.exportFile);
  const fileError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const picker = h('input', { type: 'file', accept: '.json,application/json', hidden: true, 'aria-label': '백업 파일 고르기' });
  picker.addEventListener('change', async () => {
    const [file] = picker.files;
    if (!file) return;
    showFileError(null);
    const result = await actions.importFile(file);
    picker.value = ''; // 같은 파일을 다시 골라도 알 수 있게 비운다.
    if (!result.ok) showFileError(`${result.error.message} 기존 일정은 그대로입니다.`);
  });

  function showFileError(message) {
    fileError.textContent = message ?? '';
    fileError.hidden = !message;
  }

  function refresh() {
    const result = load();
    const date = loadLastBackup();
    status.replaceChildren(...(result.ok ? [] : [storageProblem(result, actions)]));
    status.hidden = result.ok;
    lastBackup.textContent = `마지막 백업: ${date ? formatFullDate(date) : '없음'}`;
    const folder = getBackupFolder();
    folderNote.textContent = folder ? `${folder.name} 폴더에 저장합니다` : '정하지 않음 (다운로드 폴더에 저장)';
    lockNote.textContent = backupLockLabel(getBackupLock());
    cycleNote.textContent = backupCycleLabel(loadBackupCycle());
    photoNote.textContent = result.ok ? photoBackupNote(photos.status(result.data.notes)) : '기록을 읽을 수 없습니다';
    exportButton.disabled = !result.ok;
  }

  return {
    element: page(['save', 'medicine'], '백업과 복원', actions,
      status,
      h('div', { class: 'sheet' },
        exportButton,
        row('camera', 'medicine', '사진 백업', photoNote, actions.photoBackup),
        row('restore', 'visit', '백업 파일에서 복원', '지금 내용을 파일의 내용으로 모두 바꿉니다', () => picker.click()),
        // 폴더를 고를 수 없는 브라우저에서는 보이지 않는다.
        canPickFolder() ? row('folder', 'morning', '백업 폴더', folderNote, actions.chooseBackupFolder) : null,
        row('lock', 'bedtime', '백업 파일 잠금', lockNote, actions.backupLock),
        row('calendar', 'noon', '백업 안내 주기', cycleNote, actions.backupCycle),
        picker,
        fileError),
      h('div', { class: 'backup-tips' },
        h('p', {}, '백업 파일은 최근 두세 개만 두고 오래된 것은 파일 앱에서 지우세요. 하나는 PC나 USB에도 복사해 두세요.')),
      // 잘못 누르지 않게 맨 아래에 따로 둔다.
      h('section', {}, h('h2', { class: 'section-title' }, '모두 지우기'), h('div', { class: 'sheet' },
        row('trash', 'danger', '전체 삭제', '기록과 사진을 모두 지우고 잠금도 끕니다', actions.clearAll)))),
    refresh,
  };
}

const KEEP_TEXT = {
  on: '저장 보호: 켜짐. 기기의 공간이 모자라도 브라우저가 일정을 저절로 지우지 않습니다. 직접 지우거나 기기를 잃어버리는 것은 막지 못하니 백업은 계속 필요합니다.',
  off: '저장 보호: 아직 꺼짐. 앱을 열 때마다 브라우저에 요청하며, 켤지는 브라우저가 정합니다. 홈 화면에 추가해 쓰면 켜질 가능성이 높습니다.',
  unknown: '저장 보호: 이 브라우저에서는 알 수 없습니다. 백업을 자주 해 주세요.',
};

// 무엇에 관한 글인지 제목만 훑어보게 한다.
const note = (title, text) => h('p', {}, h('strong', {}, title), text);

export function createAboutPage({ load, getKeepState, actions }) {
  const state = h('p');
  const keep = h('p');
  function refresh() {
    const result = load();
    state.textContent = result.ok ? `저장 상태: 정상 · 일정 ${result.data.items.length}건, 연금 ${result.data.pensions.length}개` : '저장 상태: 확인이 필요합니다.';
    getKeepState().then((value) => { keep.textContent = KEEP_TEXT[value]; });
  }
  return {
    element: page(['info', 'visit'], '알아 두세요', actions, sheet(
      h('p', { class: 'app-name' }, appIcon(), ' 하루챙김 (', h('span', { lang: 'en' }, 'Life Board'), ')'),
      state,
      keep), h('div', { class: 'sheet' }, h('div', { class: 'sheet-body about-list' },
      note('저장되는 곳', '일정은 이 기기의 이 브라우저에만 있습니다. 브라우저 데이터를 지우거나 기기를 바꾸면 사라지며, 다른 기기와 맞춰지지 않습니다.'),
      note('백업 파일', '백업 파일은 처음에는 잠겨 있지 않아 가진 사람이 모두 볼 수 있습니다. 백업과 복원의 백업 파일 잠금에서 비밀번호로 잠글 수 있고, 비밀번호를 잊으면 그 파일은 열 수 없습니다. 전체 삭제를 해도 내려받은 백업 파일은 지워지지 않습니다.'),
      note('나들이 사진', '사진은 백업 파일에 들어가지 않습니다. 백업과 복원의 사진 백업에서 따로 저장하세요. 나들이를 지우거나 사진을 바꾸면 전의 사진은 7일 뒤에 지웁니다.'),
      note('앱 잠금', '화면을 가리는 잠금입니다. 기록을 암호로 바꾸지는 않으니 휴대폰의 화면 잠금도 함께 쓰세요.'),
      note('백업에 없는 것', '화면 밝기, 글자체와 크기, 해 그림의 모양, 접고 펼친 모습, 자주 쓰는 것, 혈압·혈당의 평균 낼 기록과 기준 병원, 앱 잠금, 백업 파일 잠금, 음성 설정은 백업 파일에 들어가지 않습니다. 휴대폰을 바꾸면 다시 고르세요.'),
      note('밖으로 나가는 것', '일정과 금액은 밖으로 보내지 않습니다. 다만 구글 음성 인식을 켜면 말하는 동안의 목소리가 구글 서버로 가고, 읽어 주기를 켜면 휴대폰의 음성에 따라 읽는 약 설명이 음성 회사의 서버로 갈 수 있습니다. 둘 다 전체의 환경 설정에서 끕니다.'),
      note('알림', '알림은 울리지 않습니다. 앱을 열어 현황판을 직접 확인해 주세요.')))),
    refresh,
  };
}
