// 병원 관리 화면의 카드.

import { countUsage, latestVisitDate } from '../rules/clinics.js';
import { aliasLine } from './alias-field.js';
import { callLink } from './call.js';
import { createCatalogList } from './catalog.js';
import { button, h, labeled } from './dom.js';
import { formatDate } from './format.js';
import { questionsButton } from './questions.js';
import { visitLogButton } from './visit-log.js';
import { showToast } from './toast.js';
import { kindBadge } from './kind.js';

async function copyAddress(address) {
  try {
    await navigator.clipboard.writeText(address);
    showToast('주소를 복사했습니다. 지도 앱에 붙여넣으세요.');
  } catch {
    showToast('복사하지 못했습니다. 주소를 길게 눌러 직접 복사해 주세요.', { isError: true });
  }
}

function clinicCard(clinic, data, today, actions) {
  const { items } = data;
  const { visits, medicines } = countUsage(items.filter((item) => item.clinicId === clinic.id));
  const lastVisit = latestVisitDate(items, clinic.id, today);
  const visited = labeled('최근 방문', lastVisit ? formatDate(lastVisit, today) : '없음');
  return { badge: kindBadge('visit'), line: visited, body: [
    clinic.sensitive ? h('p', {}, '현황판에서 이름 숨김') : null,
    h('p', {}, labeled('전화', clinic.phone ?? '없음')),
    h('p', {}, labeled('주소', clinic.address ?? '없음')),
    h('p', {}, labeled('일정', `방문 ${visits}건 · 약 ${medicines}건`)),
    aliasLine(clinic),
    clinic.memo ? h('p', { class: 'card-memo' }, clinic.memo) : null,
    visitLogButton(data, clinic, actions),
    questionsButton(data, clinic.id, clinic.name, actions),
    h('div', { class: 'entry-actions' },
      clinic.phone ? callLink(clinic.name, clinic.phone) : null,
      clinic.address ? button('주소 복사', () => copyAddress(clinic.address), { 'aria-label': `${clinic.name} 주소 복사` }) : null,
      button('지난 방문 넣기', () => actions.pastVisits(clinic.id), { 'aria-label': `${clinic.name} 지난 방문 넣기` }),
      button('수정', () => actions.editClinic(clinic.id), { 'aria-label': `${clinic.name} 수정` })),
  ] };
}

export function createClinicList(context) {
  return createCatalogList({ ...context, list: 'clinics', label: '병원', card: clinicCard, onAdd: context.actions.addClinic });
}
