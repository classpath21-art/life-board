// 설정 화면: 관리(병원, 약, 납부 대상), 복용, 화면 밝기, 음성 인식 방법, 데이터(백업과 복원, 전체 삭제), 안내.

import { button, h } from './dom.js';
import { formatFullDate } from './format.js';
import { icon, iconBadge } from './icon.js';
import { storageProblem } from './problem.js';
import { createThemePicker } from './theme.js';
import { createVoiceSetting } from './voice-setting.js';

function row(iconName, tone, title, note, onclick) {
  return button([iconBadge(iconName, tone), h('span', { class: 'row-text' }, h('strong', {}, title), h('span', { class: 'row-note' }, note)), icon('next', 'row-mark')],
    onclick, { class: 'row' });
}

const section = (title, ...children) => h('section', {}, h('h2', { class: 'section-title' }, title), h('div', { class: 'sheet' }, children));

export function createSettings({ load, loadLastBackup, loadTheme, loadDirectVoice, actions }) {
  const status = h('div');
  const clinicNote = h('span');
  const medicineNote = h('span');
  const payeeNote = h('span');
  const lastBackup = h('span');
  const state = h('p');
  const exportButton = row('save', 'medicine', '백업 파일 저장', lastBackup, actions.exportFile);
  const fileError = h('p', { class: 'field-error', role: 'alert', hidden: true });
  const theme = createThemePicker({ loadTheme, onChange: actions.changeTheme });
  const voice = createVoiceSetting({ loadDirectVoice, onChange: actions.changeDirectVoice });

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

  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '설정')),
    h('div', { class: 'settings' },
      status,
      section('관리',
        row('hospital', 'visit', '병원 관리', clinicNote, actions.clinics),
        row('pill', 'medicine', '약 관리', medicineNote, actions.medicines),
        row('card', 'payment', '납부 대상 관리', payeeNote, actions.payees)),
      section('복용',
        row('clock', 'noon', '복용 시간 정하기', '아침, 점심, 저녁, 자기 전', actions.doseTimes),
        row('calendar', 'bedtime', '복용 기록 보기', '최근 7일', actions.doses)),
      section('화면 밝기', h('div', { class: 'sheet-body' }, theme.element)),
      section('말로 등록: 음성 인식 방법', h('div', { class: 'sheet-body' }, voice.element)),
      section('데이터',
        exportButton,
        row('restore', 'visit', '백업 파일에서 복원', '지금 내용을 파일의 내용으로 모두 바꿉니다', () => picker.click()),
        picker,
        fileError,
        row('trash', 'danger', '전체 삭제', '모든 일정, 병원, 약, 납부 대상, 복용 기록을 지웁니다', actions.clearAll)),
      section('알아 두세요', h('div', { class: 'sheet-body' },
        state,
        h('p', {}, '일정은 이 기기의 이 브라우저에만 있습니다. 브라우저 데이터를 지우거나 기기를 바꾸면 사라지며, 다른 기기와 맞춰지지 않습니다.'),
        h('p', {}, '백업 파일은 암호화되지 않으니 안전한 곳에 보관해 주세요. 전체 삭제를 해도 내려받은 백업 파일은 지워지지 않습니다.'),
        h('p', {}, '알림은 울리지 않습니다. 앱을 열어 현황판을 직접 확인해 주세요.')))));

  function refresh() {
    const result = load();
    const date = loadLastBackup();
    status.replaceChildren(...(result.ok ? [] : [storageProblem(result, actions)]));
    status.hidden = result.ok;
    clinicNote.textContent = result.ok ? `${result.data.clinics.length}곳 · 전화번호, 주소` : '전화번호, 주소';
    medicineNote.textContent = result.ok ? `${result.data.medicines.length}종 · 복용 방법, 먹는 때` : '복용 방법, 먹는 때';
    payeeNote.textContent = result.ok ? `${result.data.payees.length}개 · 종류, 기관, 납입 만기` : '종류, 기관, 납입 만기';
    state.textContent = result.ok ? `저장 상태: 정상 · 일정 ${result.data.items.length}건` : '저장 상태: 확인이 필요합니다.';
    lastBackup.textContent = `마지막 백업: ${date ? formatFullDate(date) : '없음'}`;
    exportButton.disabled = !result.ok;
    theme.refresh();
    voice.refresh();
  }

  return { element, refresh };
}
