// 저장된 데이터를 읽지 못했을 때의 안내.
// 저장된 내용을 바꾸지 않고, 고를 수 있는 방법만 알려 준다.

import { button, h } from './dom.js';

export function storageProblem(result, actions) {
  return h('section', { class: 'problem', role: 'alert' },
    h('h2', {}, '저장된 일정을 읽지 못했습니다'),
    h('p', {}, result.error.message),
    result.canRestore
      ? h('p', {}, '바로 전에 저장한 내용으로 되돌릴 수 있습니다. 마지막에 바꾼 내용은 빠질 수 있습니다.')
      : h('p', {}, '저장된 내용은 지우지 않고 그대로 두었습니다.'),
    result.error.code === 'corrupt' && !result.canRestore
      ? h('p', {}, '설정의 백업과 복원에서 백업 파일로 복원하거나, 전체 삭제로 처음부터 새로 시작할 수 있습니다.')
      : null,
    result.canRestore ? button('직전 저장본으로 복구', actions.restoreBackup, { class: 'primary' }) : null);
}
