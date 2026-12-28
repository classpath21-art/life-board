// 설정 화면: 관리, 복용, 앱 사용, 데이터와 안내의 목록. 줄마다 지금 상태를 보여주고, 누르면 그 화면으로 들어간다.

import { h } from './dom.js';
import { formatFullDate } from './format.js';
import { storageProblem } from './problem.js';
import { row } from './row.js';
import { themeLabel } from './theme.js';
import { voiceLabel } from './voice-setting.js';

const section = (title, ...rows) => h('section', {}, h('h2', { class: 'section-title' }, title), h('div', { class: 'sheet' }, rows));

export function createSettings({ load, loadLastBackup, loadTheme, loadDirectVoice, actions }) {
  const status = h('div');
  const [clinicNote, medicineNote, payeeNote, themeNote, voiceNote, backupNote] = Array.from({ length: 6 }, () => h('span'));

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
      section('앱 사용',
        row('noon', 'morning', '화면 밝기', themeNote, actions.theme),
        row('mic', 'evening', '말로 등록', voiceNote, actions.voice)),
      section('데이터와 안내',
        row('save', 'medicine', '백업과 복원', backupNote, actions.backup),
        row('help', 'morning', '사용 방법', '자주 묻는 질문', actions.help),
        row('info', 'visit', '알아 두세요', '저장되는 곳, 알림', actions.about))));

  function refresh() {
    const result = load();
    const date = loadLastBackup();
    status.replaceChildren(...(result.ok ? [] : [storageProblem(result, actions)]));
    status.hidden = result.ok;
    clinicNote.textContent = result.ok ? `${result.data.clinics.length}곳 · 전화번호, 주소` : '전화번호, 주소';
    medicineNote.textContent = result.ok ? `${result.data.medicines.length}종 · 복용 방법, 먹는 때` : '복용 방법, 먹는 때';
    payeeNote.textContent = result.ok ? `${result.data.payees.length}개 · 종류, 기관, 납입 만기` : '종류, 기관, 납입 만기';
    themeNote.textContent = themeLabel(loadTheme().mode);
    voiceNote.textContent = voiceLabel(loadDirectVoice());
    backupNote.textContent = `마지막 백업: ${date ? formatFullDate(date) : '없음'}`;
  }

  return { element, refresh };
}
