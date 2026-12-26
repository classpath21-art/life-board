// 병원 관리 화면: 목록과 추가·수정.

import { clinicUsage, latestVisitDate } from '../rules/clinics.js';
import { todayLocal } from '../rules/dates.js';
import { createClinicForm } from './clinic-form.js';
import { button, h } from './dom.js';
import { formatDate } from './format.js';
import { storageProblem } from './problem.js';
import { showToast } from './toast.js';

async function copyAddress(address) {
  try {
    await navigator.clipboard.writeText(address);
    showToast('주소를 복사했습니다. 지도 앱에 붙여넣으세요.');
  } catch {
    showToast('복사하지 못했습니다. 주소를 길게 눌러 직접 복사해 주세요.', { isError: true });
  }
}

function clinicCard(clinic, items, today, actions) {
  const { visits, medicines } = clinicUsage(items, clinic.id);
  const lastVisit = latestVisitDate(items, clinic.id, today);
  return h('li', { class: 'panel' },
    h('h2', {}, clinic.name),
    clinic.sensitive ? h('p', {}, '현황판에서 이름 숨김') : null,
    h('p', {}, `전화 ${clinic.phone ?? '없음'}`),
    h('p', {}, `주소 ${clinic.address ?? '없음'}`),
    h('p', {}, `방문 ${visits}건 · 약 ${medicines}건 · 최근 방문 ${lastVisit ? formatDate(lastVisit, today) : '없음'}`),
    clinic.memo ? h('p', { class: 'card-memo' }, clinic.memo) : null,
    h('div', { class: 'clinic-actions' },
      // 누르면 기기의 전화 앱이 번호를 채워 열린다. 바로 걸리지는 않는다.
      clinic.phone ? h('a', { class: 'link-button', href: `tel:${clinic.phone.replace(/[^\d+]/g, '')}`, 'aria-label': `${clinic.name} 전화` }, '전화') : null,
      clinic.address ? button('주소 복사', () => copyAddress(clinic.address), { 'aria-label': `${clinic.name} 주소 복사` }) : null,
      button('수정', () => actions.editClinic(clinic.id), { 'aria-label': `${clinic.name} 수정` })));
}

export function createClinicList({ load, actions }) {
  const results = h('div');
  const element = h('div', { class: 'narrow' },
    h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, '병원 관리')),
    h('div', { class: 'form-actions' },
      button('새 병원 추가', actions.addClinic, { class: 'primary' }),
      button('설정으로', actions.settings)),
    results);

  function refresh() {
    const result = load();
    if (!result.ok) {
      results.replaceChildren(storageProblem(result, actions));
      return;
    }
    const { clinics, items } = result.data;
    const today = todayLocal();
    results.replaceChildren(clinics.length > 0
      ? h('ul', { class: 'clinics' }, clinics
        .toSorted((a, b) => a.name.localeCompare(b.name, 'ko'))
        .map((clinic) => clinicCard(clinic, items, today, actions)))
      : h('p', { class: 'none' }, '등록한 병원이 없습니다.'));
  }

  return { element, refresh };
}

export function createClinicScreen(options) {
  return {
    element: h('div', { class: 'narrow' },
      h('header', { class: 'page-head' }, h('h1', { tabindex: '-1' }, options.previous ? '병원 수정' : '새 병원 추가')),
      createClinicForm(options)),
  };
}
