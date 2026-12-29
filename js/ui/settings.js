// 전체 화면: 자주 여는 도구, 관리, 설정의 목록. 줄마다 지금 상태를 보여주고, 누르면 그 화면으로 들어간다. 새 기능은 도구나 줄을 하나 더한다.

import { todayLocal } from '../rules/dates.js';
import { button, h } from './dom.js';
import { formatShortDate } from './format.js';
import { appBadge, menuHead, refreshToday } from './heading.js';
import { iconBadge } from './icon.js';
import { lettersLabel } from './letters.js';
import { lockLabel } from './lock-setting.js';
import { storageProblem } from './problem.js';
import { readLabel } from './read-aloud.js';
import { row } from './row.js';
import { themeLabel } from './theme.js';
import { versionLabel } from './version.js';
import { voiceLabel } from './voice-setting.js';

const section = (title, ...rows) => h('section', {}, h('h2', { class: 'section-title' }, title), h('div', { class: 'sheet' }, rows));
const tool = (iconName, tone, title, note, onclick) => button([iconBadge(iconName, tone), h('strong', {}, title), h('span', { class: 'row-note' }, note)], onclick, { class: 'tool' });

export function createSettings({ load, loadLastBackup, loadTheme, loadLetters, loadDirectVoice, loadReadAloud, loadLock, actions }) {
  const status = h('div');
  const [clinicNote, medicineNote, payeeNote, pensionNote, themeNote, lettersNote, voiceNote, readNote, backupNote, lockNote] = Array.from({ length: 10 }, () => h('span'));

  const element = h('div', { class: 'narrow' },
    menuHead('list', '전체'),
    h('div', { class: 'settings' },
      status,
      h('div', { class: 'tools' },
        tool('calendar', 'bedtime', '복용 기록', '최근 7일', actions.doses),
        tool('food', 'noon', '칼로리·당 찾기', '음식 이름으로', actions.calories),
        tool('save', 'medicine', '백업과 복원', backupNote, actions.backup),
        tool('help', 'morning', '사용 방법', '묻고 답하기', actions.help)),
      section('관리',
        row('hospital', 'visit', '병원 관리', clinicNote, actions.clinics),
        row('pill', 'medicine', '약 관리', medicineNote, actions.medicines),
        row('card', 'payment', '납부 대상 관리', payeeNote, actions.payees),
        row('bank', 'pension', '연금 관리', pensionNote, actions.pensionList)),
      section('설정',
        row('clock', 'noon', '복용 시간 정하기', '아침, 점심, 저녁, 자기 전', actions.doseTimes),
        row('noon', 'morning', '화면 밝기', themeNote, actions.theme),
        row('letters', 'evening', '글자체와 크기', lettersNote, actions.letters),
        row('mic', 'evening', '말로 등록', voiceNote, actions.voice),
        row('speaker', 'noon', '읽어 주기', readNote, actions.reading),
        row('lock', 'medicine', '앱 잠금', lockNote, actions.lock),
        row('info', 'visit', '알아 두세요', '저장되는 곳, 알림', actions.about),
        row(appBadge(), null, '하루챙김 이야기', '앱 아이콘에 담은 뜻', actions.story),
        row('info', 'visit', '버전', versionLabel(), actions.version))));

  function refresh() {
    refreshToday(element);
    const result = load();
    const date = loadLastBackup();
    status.replaceChildren(...(result.ok ? [] : [storageProblem(result, actions)]));
    status.hidden = result.ok;
    clinicNote.textContent = result.ok ? `${result.data.clinics.length}곳 · 전화번호, 주소` : '전화번호, 주소';
    medicineNote.textContent = result.ok ? `${result.data.medicines.length}종 · 복용 방법, 먹는 때` : '복용 방법, 먹는 때';
    payeeNote.textContent = result.ok ? `${result.data.payees.length}개 · 종류, 기관, 납입 만기` : '종류, 기관, 납입 만기';
    pensionNote.textContent = result.ok ? `${result.data.pensions.length}개 · 회사, 개시일, 보증 기간` : '회사, 개시일, 보증 기간';
    themeNote.textContent = themeLabel(loadTheme().mode);
    lettersNote.textContent = lettersLabel(loadLetters());
    voiceNote.textContent = voiceLabel(loadDirectVoice());
    readNote.textContent = `약 설명 · ${readLabel(loadReadAloud())}`;
    lockNote.textContent = lockLabel(loadLock());
    backupNote.textContent = date ? formatShortDate(date, todayLocal()) : '아직 안 함';
  }

  return { element, refresh };
}
