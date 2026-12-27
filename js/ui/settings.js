// 설정 화면: 저장 상태, 병원과 약 관리, 백업과 복원, 안내, 전체 삭제.

import { button, h } from './dom.js';
import { formatFullDate } from './format.js';
import { storageProblem } from './problem.js';

export function createSettings({ load, loadLastBackup, actions }) {
  const status = h('div');
  const lastBackup = h('p');
  const exportButton = button('백업 파일 저장', actions.exportFile, { class: 'primary' });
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

  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '설정')),
    h('div', { class: 'settings' },
      status,
      h('section', { class: 'panel' },
        h('h2', {}, '병원 관리'),
        h('p', {}, '병원 이름, 전화번호, 주소를 한 번만 등록해 두고 방문과 약에서 고릅니다.'),
        button('병원 관리 열기', actions.clinics)),
      h('section', { class: 'panel' },
        h('h2', {}, '약 관리'),
        h('p', {}, '약 이름, 관련 병명, 복용 방법, 효능·효과 등을 한 번만 적어 두고 약을 등록할 때 고릅니다.'),
        button('약 관리 열기', actions.medicines)),
      h('section', { class: 'panel' },
        h('h2', {}, '복용 시간과 기록'),
        h('p', {}, '아침, 점심, 저녁, 자기 전의 시간을 정하고 최근 7일의 기록을 봅니다.'),
        button('복용 시간 정하기', actions.doseTimes),
        button('복용 기록 보기', actions.doses)),
      h('section', { class: 'panel' },
        h('h2', {}, '백업'),
        lastBackup,
        h('p', {}, '모든 일정, 완료 이력, 병원과 약 정보, 복용 기록을 파일 하나로 저장합니다. 암호화되지 않은 파일이니 안전한 곳에 보관해 주세요.'),
        exportButton),
      h('section', { class: 'panel' },
        h('h2', {}, '복원'),
        h('p', {}, '백업 파일의 일정, 병원, 약, 복용 기록으로 전체를 바꿉니다. 지금 내용과 합치지 않습니다.'),
        button('백업 파일에서 복원', () => picker.click()),
        picker,
        fileError),
      h('section', { class: 'panel' },
        h('h2', {}, '알아 두세요'),
        h('p', {}, '일정은 이 기기의 이 브라우저에만 있습니다. 브라우저 데이터를 지우거나 기기를 바꾸면 사라지며, 다른 기기와 맞춰지지 않습니다.'),
        h('p', {}, '알림은 울리지 않습니다. 앱을 열어 현황판을 직접 확인해 주세요.')),
      h('section', { class: 'panel' },
        h('h2', {}, '전체 삭제'),
        h('p', {}, '모든 일정, 병원, 약, 복용 기록, 직전 저장본을 지웁니다. 내려받은 백업 파일은 지워지지 않습니다.'),
        button('전체 삭제', actions.clearAll, { class: 'danger' }))));

  function refresh() {
    const result = load();
    const date = loadLastBackup();
    status.replaceChildren(result.ok
      ? h('section', { class: 'panel' },
        h('h2', {}, '저장 상태'),
        h('p', {}, `정상 · 일정 ${result.data.items.length}건 · 병원 ${result.data.clinics.length}곳`))
      : storageProblem(result, actions));
    lastBackup.textContent = `마지막 백업: ${date ? formatFullDate(date) : '없음'}`;
    exportButton.disabled = !result.ok;
  }

  return { element, refresh };
}
