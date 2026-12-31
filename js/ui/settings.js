// 전체 화면: 고른 자주 쓰는 것과 종류별로 접어 둔 줄. 줄마다 지금 상태를 보여주고, 누르면 그 화면으로 들어간다. 새 기능은 맞는 묶음에 줄을 하나 더한다.

import { CURRENT } from '../data/versions.js';
import { unclaimedVisits } from '../rules/claims.js';
import { todayLocal } from '../rules/dates.js';
import { button, h } from './dom.js';
import { createFind } from './find.js';
import { FAVORITE_ITEMS, favoritesLabel } from './favorites.js';
import { foldGroup } from './fold.js';
import { foldsLabel } from './fold-setting.js';
import { formatShortDate } from './format.js';
import { appBadge, menuHead, refreshToday } from './heading.js';
import { iconBadge } from './icon.js';
import { lettersLabel } from './letters.js';
import { lockLabel } from './lock-setting.js';
import { storageProblem } from './problem.js';
import { readLabel } from './read-aloud.js';
import { row } from './row.js';
import { sunLabel } from './sun-setting.js';
import { themeLabel } from './theme.js';
import { versionLabel } from './version.js';
import { voiceLabel } from './voice-setting.js';

const tool = ([iconName, tone, title], note, onclick) => button([iconBadge(iconName, tone), h('strong', {}, title), h('span', { class: 'row-note' }, note)], onclick, { class: 'tool' });

export function createSettings({ load, loadLastBackup, loadTheme, loadLetters, loadSunStyle, loadFavorites, loadFolds, loadDirectVoice, loadReadAloud, loadLock, getInstall, foldMemory, actions }) {
  const status = h('div');
  const tools = h('div', { class: 'tools' });
  const folds = foldMemory.state('settings');
  const group = (key, [picture, tone], title, line, ...rows) => foldGroup(folds, key, { picture, tone, title, line, count: `${rows.length}개` }, h('div', { class: 'fold-box' }, rows));
  const [clinicNote, medicineNote, payeeNote, pensionNote, themeNote, lettersNote, sunNote, foldsNote, voiceNote, readNote, backupNote, lockNote, favoritesNote, measureNote, noteNote, claimNote] = Array.from({ length: 16 }, () => h('span'));

  const install = row('install', 'medicine', '휴대폰에 설치', '아이콘으로 바로 열기', actions.install);
  const about = group('about', ['info', 'visit'], '앱 정보', `사용 방법 · 이야기 · 버전 ${CURRENT.number}`,
    install,
    row('help', 'morning', '사용 방법', '묻고 답하기', actions.help),
    row('info', 'visit', '알아 두세요', '저장되는 곳, 알림', actions.about),
    row(appBadge(), null, '하루챙김 이야기', '앱 아이콘에 담은 뜻', actions.story),
    row('info', 'visit', '버전', versionLabel(), actions.version));
  const find = createFind({ actions, isShown: (key) => key !== 'install' || getInstall().way !== null, onSearch: (isSearching) => { content.hidden = isSearching; } });
  const content = h('div', { class: 'settings' });
  const element = h('div', { class: 'narrow' },
    menuHead('list', '전체'),
    find.element, content);
  content.append(
    status,
    tools,
    // 때마다 적거나 보는 것은 적고 보는 것, 등록해 두고 쓰는 것은 관리, 앱을 쓰는 방식은 환경 설정, 읽어 보는 것은 앱 정보에 둔다.
    h('div', {},
      group('record', ['note', 'evening'], '적고 보는 것', '혈압 · 일기 · 청구 · 가스비',
        row('heart', 'visit', '혈압·혈당·검사', measureNote, actions.measures),
        row('calendar', 'bedtime', '복용 기록', '최근 7일', actions.doses),
        row('note', 'evening', '일기·아이디어', noteNote, actions.notes),
        row('food', 'noon', '칼로리·당 찾기', '음식 이름으로', actions.calories),
        row('card', 'payment', '실손보험 청구', claimNote, actions.claims),
        row('hospital', 'visit', '한 해 의료비 정리', '진료비와 약값', () => actions.medicalYear(todayLocal().slice(0, 4))),
        row('card', 'payment', '가스비와 지침', '쓴 양과 흐름', () => actions.meter('gas'))),
      group('manage', ['list', 'medicine'], '하루챙김 관리', '병원 · 약 · 납부 · 연금 · 백업',
        row('hospital', 'visit', '병원 관리', clinicNote, actions.clinics),
        row('pill', 'medicine', '약 관리', medicineNote, actions.medicines),
        row('clock', 'noon', '복용 시간 정하기', '아침, 점심, 저녁, 자기 전', actions.doseTimes),
        row('card', 'payment', '납부 대상 관리', payeeNote, actions.payees),
        row('bank', 'pension', '연금 관리', pensionNote, actions.pensionList),
        row('calendar', 'life', '생활 종류 관리', '생일, 자동차 검사, 필터 교체', actions.lifeKinds),
        row('save', 'medicine', '백업과 복원', backupNote, actions.backup)),
      group('preferences', ['noon', 'morning'], '환경 설정', '화면 · 글자 · 소리 · 앱 잠금',
        row('noon', 'morning', '화면 밝기', themeNote, actions.theme),
        row('letters', 'evening', '글자체와 크기', lettersNote, actions.letters),
        row('morning', 'noon', '오늘 복용의 해 그림', sunNote, actions.sun),
        row('star', 'medicine', '자주 쓰는 것', favoritesNote, actions.favorites),
        row('folds', 'visit', '접기와 펼치기', foldsNote, actions.folds),
        row('mic', 'evening', '말로 등록', voiceNote, actions.voice),
        row('speaker', 'noon', '읽어 주기', readNote, actions.reading),
        row('lock', 'medicine', '앱 잠금', lockNote, actions.lock)),
      about));

  function refresh() {
    refreshToday(element);
    find.refresh();
    // 설치했으면 설치하는 줄을 빼고 개수도 맞춘다.
    install.hidden = getInstall().way === null;
    about.querySelector('.fold-count').textContent = `${install.hidden ? 4 : 5}개`;
    const result = load();
    const date = loadLastBackup();
    status.replaceChildren(...(result.ok ? [] : [storageProblem(result, actions)]));
    status.hidden = result.ok;
    clinicNote.textContent = result.ok ? `${result.data.clinics.length}곳 · 전화번호, 주소` : '전화번호, 주소';
    medicineNote.textContent = result.ok ? `${result.data.medicines.length}종 · 복용 방법, 먹는 때` : '복용 방법, 먹는 때';
    noteNote.textContent = result.ok && result.data.notes.length > 0 ? `${result.data.notes.length}개 · 짧은 메모` : '짧은 메모';
    measureNote.textContent = result.ok ? `${result.data.measures.length + result.data.labs.length}건 · 평균, 흐름` : '평균, 흐름';
    payeeNote.textContent = result.ok ? `${result.data.payees.length}개 · 기관, 납입 만기` : '기관, 납입 만기';
    pensionNote.textContent = result.ok ? `${result.data.pensions.length}개 · 회사, 보증 기간` : '회사, 보증 기간';
    themeNote.textContent = themeLabel(loadTheme().mode);
    lettersNote.textContent = lettersLabel(loadLetters());
    sunNote.textContent = sunLabel(loadSunStyle());
    foldsNote.textContent = foldsLabel(loadFolds());
    voiceNote.textContent = voiceLabel(loadDirectVoice());
    readNote.textContent = `약 설명 · ${readLabel(loadReadAloud())}`;
    lockNote.textContent = lockLabel(loadLock());
    const backedUp = date ? formatShortDate(date, todayLocal()) : '아직 안 함';
    backupNote.textContent = `마지막 백업: ${backedUp}`;
    const favorites = loadFavorites();
    favoritesNote.textContent = favoritesLabel(favorites);
    const count = (list, unit) => (result.ok ? `${result.data[list].length}${unit}` : '보기');
    const unclaimed = result.ok ? unclaimedVisits(result.data, todayLocal()).length : null;
    claimNote.textContent = unclaimed === null ? '보기' : unclaimed > 0 ? `청구할 것 ${unclaimed}건` : '청구할 것 없음';
    const notes = {
      meter: '쓴 양과 흐름', notes: '짧은 메모', claims: claimNote.textContent,
      medicines: count('medicines', '종'), clinics: count('clinics', '곳'), payees: count('payees', '개'), pensionList: count('pensions', '개'),
      doses: '최근 7일', calories: '음식 이름으로', help: '묻고 답하기', hospital: '큰 글자로', measures: result.ok ? `${result.data.measures.length + result.data.labs.length}건` : '보기', backup: backedUp,
    };
    tools.hidden = favorites.length === 0;
    tools.replaceChildren(...favorites.map((name) => tool(FAVORITE_ITEMS[name], notes[name], actions[name])));
  }

  return { element, refresh, reset: find.clear };
}
