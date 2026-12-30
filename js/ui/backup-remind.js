// 백업한 지 오래됐다는 안내의 글과, 안내 주기를 고르는 화면.

import { BACKUP_CYCLES } from '../rules/backup.js';
import { daysBetween } from '../rules/dates.js';
import { particle } from '../rules/words.js';
import { button, h } from './dom.js';
import { backTo, pageHead } from './heading.js';

const LABEL = { 7: '1주', 14: '2주', 30: '한 달' };

export const backupCycleLabel = (days) => `백업한 지 ${particle(LABEL[days], '이', '가')} 지나면 알립니다`;

/** 현황판과, 기록한 뒤의 알림에 쓴다. lastBackup은 마지막 백업일이나 null이다. */
export const backupAgeText = (lastBackup, today) => (lastBackup === null ? '아직 백업한 적이 없습니다.' : `백업한 지 ${daysBetween(lastBackup, today)}일 지났습니다.`);

export function createBackupCyclePage({ loadBackupCycle, actions }) {
  const buttons = BACKUP_CYCLES.map((days) => button(LABEL[days], () => {
    const result = actions.changeBackupCycle(days);
    showError(result.ok ? null : result.error.message);
    refresh();
  }));
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  function showError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
  }

  function refresh() {
    const chosen = loadBackupCycle();
    BACKUP_CYCLES.forEach((days, index) => buttons[index].setAttribute('aria-pressed', String(days === chosen)));
  }

  return {
    element: h('div', { class: 'narrow' },
      backTo('백업과 복원', actions.backup),
      pageHead(['calendar', 'noon'], '백업 안내 주기'),
      h('div', { class: 'settings' },
        h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' },
          h('div', { class: 'choices', role: 'group', 'aria-label': '백업 안내 주기' }, buttons),
          h('p', { class: 'hint' }, '백업한 지 이만큼 지나면 현황판과, 방문이나 납부를 기록한 뒤에 알립니다. 저절로 백업되지는 않으니 지금 백업을 눌러 주세요.'),
          error)),
        h('div', { class: 'backup-tips' },
          h('p', {}, '주기가 짧아도 휴대폰을 잃어버리면 그 안의 백업 파일도 함께 사라집니다. 최근 파일 하나는 PC나 USB에도 복사해 두세요.'),
          h('p', {}, '고른 주기는 이 휴대폰에만 저장되고 백업 파일에는 들어가지 않습니다.')))),
    refresh() {
      showError(null);
      refresh();
    },
  };
}
