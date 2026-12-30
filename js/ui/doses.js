// 오늘 복용(현황판)과 복용 기록 화면.

import { timeLocal, todayLocal } from '../rules/dates.js';
import { restingMedicines, todayDoses, weekDoses } from '../rules/doses.js';
import { HIDDEN_RAY, rayColors, sunRays } from '../rules/rays.js';
import { button, h, svg } from './dom.js';
import { SLOT_LABEL, formatDate, formatTime, formatWeekday } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon, iconBadge } from './icon.js';
import { ASK_LABEL, completeButton } from './kind.js';
import { medicineBadge } from './look.js';
import { mustBadge } from './must.js';
import { storageProblem } from './problem.js';
import { rayDot } from './ray.js';

const nameOf = ({ medicine, hidden }) => (hidden ? '약 (이름 숨김)' : medicine.name);

function doseText({ status, time }) {
  const text = status === 'taken' ? '✓ 먹음' : '– 건너뜀';
  return time ? `${text} · ${formatTime(time)}에 기록` : text;
}

// 약마다 기록하는 줄과, 기록하지 않은 약이 둘 이상일 때 한꺼번에 기록하는 버튼. colors를 주면 이름 옆에 해의 햇살과 같은 색의 점을 둔다.
function doseRows(date, slot, entries, actions, colors = null) {
  const record = (medicineIds, status) => actions.recordDoses({ date, slot, medicineIds }, status);
  const left = entries.filter(({ dose, off }) => !dose && !off).map(({ medicine }) => medicine.id);
  return [
    h('ul', { class: 'dose-rows' }, entries.map((entry) => {
      const { medicine, hidden, dose, off } = entry;
      const name = nameOf(entry);
      const add = (label, status) => button(label, () => record([medicine.id], status), { 'aria-label': `${name} ${label}` });
      return h('li', { class: 'dose-row' },
        h('div', { class: 'dose-medicine' }, medicineBadge(hidden ? null : medicine, actions.showPhoto), h('div', {},
          h('p', { class: 'dose-name' }, name,
            colors && !hidden ? [' ', rayDot(colors.get(medicine.id)?.color ?? HIDDEN_RAY)] : null,
            medicine.must ? [' ', mustBadge()] : null),
          !hidden && medicine.directions ? h('p', { class: 'hint' }, medicine.directions) : null,
          off ? h('p', { class: 'dose-off' }, '예정 없음 · 이날 먹었으면 기록하세요.') : null,
          dose ? h('p', { class: `dose-${dose.status}` }, doseText(dose)) : null)),
        h('div', { class: 'dose-actions' }, dose
          ? add('기록 취소', null)
          : [completeButton(ASK_LABEL.dose, () => record([medicine.id], 'taken'), { 'aria-label': `${name} ${ASK_LABEL.dose}` }), add('건너뛰기', 'skipped')]));
    })),
    left.length > 1
      ? completeButton(`${SLOT_LABEL[slot]} 약 모두 ${ASK_LABEL.dose}`, () => record(left, 'taken'), { class: 'dose-all' })
      : null,
  ];
}

function summaryLine(state, entries) {
  if (state === 'missing') {
    const done = entries.filter(({ dose }) => dose).length;
    return h('span', { class: 'fold-line soon' }, done > 0 ? `기록할 시간 · ${entries.length}종 중 ${done}종 기록함` : '기록할 시간');
  }
  if (state === 'later') return h('span', { class: 'fold-line' }, `아직 아님 · ${entries.map(nameOf).join(', ')}`);
  const skipped = entries.filter(({ dose }) => dose.status === 'skipped').length;
  const times = entries.map(({ dose }) => dose.time).filter(Boolean).sort();
  return h('span', { class: 'fold-line' }, [
    skipped > 0 ? `기록 마침 · 먹음 ${entries.length - skipped} · 건너뜀 ${skipped}` : `✓ ${entries.length}종 모두 먹음`,
    times.length > 0 ? [' · ', h('span', { class: 'keep' }, formatTime(times.at(-1)))] : null,
  ]);
}

// 앱 아이콘(icons/icon.svg)의 언덕. 아이콘은 512, 해 그림은 80 크기라 줄여서 그린다.
const HILLS = ['M0 300C130 240 300 250 512 320V512H0Z', 'M0 390C170 320 340 350 512 400V512H0Z', 'M0 460C180 410 350 420 512 465V512H0Z'];

// 앱 아이콘을 닮은 해. 햇살을 약끼리 똑같이 나누고, 기록한 약의 햇살을 그 약의 햇살 색으로 켠다.
function sun(all, colors) {
  const done = all.filter(({ dose }) => dose).length;
  const { rays, isWide } = sunRays(all.map(({ dose }) => Boolean(dose)));
  const each = 360 / rays.length;
  const isShared = rays.length > all.length;
  const colorOf = (index) => {
    const entry = all[index];
    return entry && !entry.hidden ? colors.get(entry.medicine.id)?.color ?? HIDDEN_RAY : HIDDEN_RAY;
  };
  return svg('svg', { class: 'sun', viewBox: '0 0 80 80', role: 'img', 'aria-label': `${all.length}개 중 ${done}개 기록함` },
    svg('rect', { class: 'sun-sky', width: '80', height: '80' }),
    svg('g', { class: 'sun-hills', transform: 'scale(0.15625)' }, HILLS.map((d) => svg('path', { d }))),
    rays.map(({ index, isOn }, order) => svg('path', {
      class: isOn ? `sun-ray sun-${colorOf(index)}` : 'sun-ray sun-off',
      d: isWide ? 'M40 5v4' : 'M40 5.5v8',
      transform: `rotate(${(order + (isShared ? 0.5 : 0)) * each} 40 40)`,
    })),
    svg('circle', { class: 'sun-disc', cx: '40', cy: '40', r: isWide ? '24' : '19.5' }),
    svg('text', { x: '40', y: '45.6' }, `${done}/${all.length}`));
}

// 오늘 얼마나 기록했는지와 다음에 할 일. 누르면 아래의 때별 기록을 펴거나 접는다. missed는 어제 빠진 기록이다.
function hero(slots, all, colors, doseTimes, missed, props) {
  const countMust = (entries) => entries.filter(({ medicine }) => medicine.must).length;
  const mustLeft = countMust(all.filter(({ dose }) => !dose));
  const mustMissed = countMust(missed);
  const done = all.filter(({ dose }) => dose).length;
  const next = slots.find(({ state }) => state === 'missing') ?? slots.find(({ state }) => state === 'later');
  let title = `오늘 먹을 약 ${all.length - done}개 남았어요`;
  if (all.length === 0) title = '오늘 먹을 약이 없어요';
  else if (done === all.length) title = '오늘 약을 모두 기록했어요';
  return h('button', { type: 'button', class: 'hero dose-hero', ...props },
    all.length > 0 ? sun(all, colors) : iconBadge('check', 'medicine'),
    h('span', { class: 'fold-text' }, h('span', { class: 'fold-title' }, title),
    mustLeft > 0 ? h('span', { class: 'fold-line must-left' }, `꼭 챙길 약 ${mustLeft}개 남음`) : null,
    next
      ? h('span', { class: `fold-line${next.state === 'missing' ? ' soon' : ''}` }, `${next.state === 'missing' ? '지금 기록할 시간' : '다음'}: `,
        h('span', { class: 'keep' }, `${SLOT_LABEL[next.slot]} ${formatTime(doseTimes[next.slot])}`))
      : null,
    missed.length > 0 ? h('span', { class: 'fold-line' }, `어제 기록 없음 ${missed.length}건`, mustMissed > 0 ? [' · ', h('span', { class: 'keep' }, `꼭 챙길 약 ${mustMissed}건`)] : null) : null),
    icon('down', 'fold-mark'));
}

/** 현황판의 오늘 복용. 맨 위 카드만 두고 접어 두며, 기록할 때가 되면 저절로 펼치고 기록을 마치면 접는다. 복용 기간인 약이 없으면 null을 돌려준다. */
export function createTodayDoses(actions) {
  // 직접 펴거나 접은 것. 날이 바뀌면 잊는다.
  let toggled = new Map();
  let toggledDay = null;
  // 전체를 직접 펴거나 접은 것. 기록할 때나 기록한 수가 다 찬 것이 바뀌면 잊는다. 그래서 아침에 접어도 저녁에 다시 펼쳐진다.
  let whole = { moment: null, open: null };

  return (data, today) => {
    if (toggledDay !== today) {
      toggled = new Map();
      toggledDay = today;
    }
    const time = timeLocal();
    const slots = todayDoses(data, today, time);
    const resting = restingMedicines(data, today);
    if (slots.length === 0 && resting.length === 0) return null;
    const all = slots.flatMap(({ entries }) => entries);
    // 자기 전 약을 자정 뒤에 먹는 때가 많아, 어제 빠진 기록을 알려 준다.
    const missed = weekDoses(data, today, time).rows
      .flatMap(({ cells }) => cells.at(-2).entries).filter(({ dose, off }) => !dose && !off);
    const colors = rayColors(data);
    const due = slots.filter(({ state }) => state === 'missing').map(({ slot }) => slot);
    const moment = [today, ...due, all.every(({ dose }) => dose) ? 'done' : ''].join();
    if (whole.moment !== moment) whole = { moment, open: null };
    const details = h('div', { class: 'dose-details', id: 'dose-details' },
      resting.length > 0 ? h('ul', { class: 'resting', 'aria-label': '오늘 먹는 날이 아닌 약' }, resting.map((entry) => h('li', {},
        nameOf(entry), h('span', { class: 'hint' }, entry.next ? ` · 다음 ${formatDate(entry.next, today)}` : ' · 남은 기간에 예정 없음')))) : null,
      h('div', { class: 'sheet' },
        slots.map(({ slot, entries, state }) => {
          const body = h('div', { class: 'fold-body', id: `dose-${slot}` }, h('div', { class: 'fold-box' }, doseRows(today, slot, entries, actions, sunRays(all).isWide ? null : colors)));
          const toggle = h('button', { type: 'button', class: 'fold-button', 'aria-controls': body.id, onclick: () => {
            toggled.set(slot, body.hidden);
            setOpen(body.hidden);
          } },
          iconBadge(slot, slot),
          h('span', { class: 'fold-text' },
            h('span', { class: 'fold-title' }, `${SLOT_LABEL[slot]} ${formatTime(data.doseTimes[slot])}`),
            summaryLine(state, entries)),
          icon('down', 'fold-mark'));
          const setOpen = (open) => {
            toggle.setAttribute('aria-expanded', String(open));
            body.hidden = !open;
          };
          setOpen(toggled.get(slot) ?? state === 'missing');
          return h('section', { class: 'fold' }, h('h3', {}, toggle), body);
        }),
        button([icon('calendar'), h('span', {}, missed.length > 0 ? `복용 기록 보기 · 어제 기록 없음 ${missed.length}건` : '복용 기록 보기'), icon('next', 'row-mark')], actions.doses, { class: 'sheet-link' })));
    const top = hero(slots, all, colors, data.doseTimes, missed, { 'aria-controls': details.id, onclick: () => {
      whole.open = details.hidden;
      setWhole(whole.open);
    } });
    const setWhole = (open) => {
      top.setAttribute('aria-expanded', String(open));
      details.hidden = !open;
    };
    setWhole(whole.open ?? due.length > 0);
    return h('section', { class: 'doses kind-medicine', 'aria-label': '오늘 복용' }, h('h2', {}, top), details);
  };
}

const MARK = {
  taken: ['✓', '먹음'], skipped: ['–', '건너뜀 있음'], missing: ['?', '기록 없음'], later: ['·', '아직 아님'],
  off: ['', '예정 없음'],
};

/** isFromBoard이면 현황판에서 열었다. 아니면 전체로 돌아간다. */
export function createDoseHistory({ load, actions }, isFromBoard) {
  const content = h('div');
  const element = h('div', { class: 'narrow' },
    isFromBoard ? backTo('현황판', actions.board) : backTo('전체', actions.settings),
    pageHead(['calendar', 'bedtime'], '복용 기록',
      h('p', { class: 'hint' }, '최근 7일입니다. 칸을 누르면 그날 기록을 고칩니다.')),
    content);
  let selected = null; // { date, slot }

  function refresh() {
    const result = load();
    if (!result.ok) {
      content.replaceChildren(storageProblem(result, actions));
      return;
    }
    const today = todayLocal();
    const { dates, rows, counts } = weekDoses(result.data, today, timeLocal());
    if (rows.length === 0) {
      content.replaceChildren(h('p', { class: 'none' }, '아직 기록이 없습니다. 약 관리에서 먹는 때를 고르면 현황판에서 기록할 수 있습니다.'));
      return;
    }
    const cells = rows.flatMap((row) => row.cells).filter(({ state }) => state !== null);
    const current = cells.find(({ date, slot }) => date === selected?.date && slot === selected?.slot)
      ?? cells.find(({ state }) => state === 'missing') ?? cells.at(-1);
    selected = { date: current.date, slot: current.slot };

    const cellButton = (cell) => {
      const [mark, text] = MARK[cell.state];
      return button(mark, () => { selected = { date: cell.date, slot: cell.slot }; refresh(); focusCell(); }, {
        class: `dose-cell dose-${cell.state}`, 'aria-pressed': String(cell === current),
        'aria-label': `${formatDate(cell.date, today)} ${SLOT_LABEL[cell.slot]} ${text}`,
      });
    };
    content.replaceChildren(
      h('div', { class: 'panel' }, h('table', { class: 'dose-table' },
        h('thead', {}, h('tr', {}, h('td', {}), dates.map((date) => h('th', { scope: 'col', class: date === today ? 'dose-today' : null },
          h('span', {}, formatWeekday(date)), h('span', {}, String(Number(date.slice(8)))))))),
        h('tbody', {}, rows.map((row) => h('tr', {}, h('th', { scope: 'row' }, icon(row.slot, `tone-${row.slot}`), h('span', {}, SLOT_LABEL[row.slot])),
          row.cells.map((cell) => h('td', {}, cell.state === null ? null : cellButton(cell))))))),
      h('p', { class: 'hint dose-legend' }, Object.values(MARK).map(([mark, text]) => h('span', {}, `${mark || '빈칸'} ${text}`))),
      h('p', {}, `먹음 ${counts.taken} · 건너뜀 ${counts.skipped} · 기록 없음 ${counts.missing}`)),
      h('section', { class: 'panel dose-detail' },
        h('h2', {}, `${formatDate(current.date, today)} ${SLOT_LABEL[current.slot]}`),
        doseRows(current.date, current.slot, current.entries, actions)));
  }

  const focusCell = () => content.querySelector('.dose-cell[aria-pressed="true"]').focus({ preventScroll: true });

  return { element, refresh };
}
