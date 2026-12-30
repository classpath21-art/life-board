// 오늘 복용의 해: 켤 햇살과 약마다의 햇살 색 추천.

import { hiddenIn } from './doses.js';
import { MEDICINE_COLORS } from './items.js';

/** 해 그림의 모양. one은 약 하나에 햇살 하나, full은 해로 보이게 햇살을 가득 그린다. 첫째가 기본이다. */
export const SUN_STYLES = ['one', 'full'];

const FULL_RAYS = 8; // 해로 보이는 가장 적은 햇살 수. 색도 여덟이라 이보다 약이 많으면 약마다 색을 나누지 않는다.
const MANY_RAYS = 12; // 숫자와 겹치지 않게 그릴 수 있는 가장 많은 햇살 수

/**
 * 오늘 복용의 해에 그릴 햇살. recorded는 먹을 약의 순서대로 기록했는지이다.
 * 여덟까지는 index로 몇째 약의 햇살인지 알린다. 더 많으면 isWide이고 index가 없다.
 * one은 열둘까지 약의 수만큼 그린다. 그 밖에는 열두 개를 기록한 만큼 앞에서부터 켠다.
 */
export function sunRays(recorded, style = SUN_STYLES[0]) {
  const count = recorded.length;
  if (count > FULL_RAYS) {
    if (style === 'one' && count <= MANY_RAYS) return { rays: recorded.map((isOn) => ({ index: null, isOn })), isWide: true };
    const done = recorded.filter(Boolean).length;
    const on = done > 0 ? Math.max(1, Math.floor((done * MANY_RAYS) / count)) : 0;
    return { rays: Array.from({ length: MANY_RAYS }, (_, order) => ({ index: null, isOn: order < on })), isWide: true };
  }
  const each = style === 'full' ? Math.ceil(FULL_RAYS / count) : 1;
  return { rays: recorded.flatMap((isOn, index) => Array.from({ length: each }, () => ({ index, isOn }))), isWide: false };
}

/** 이름을 숨긴 약의 햇살 색. 약의 색을 드러내지 않는다. */
export const HIDDEN_RAY = 'yellow';

// 작은 햇살에서 헷갈리기 쉬운 색의 짝과, 남은 색을 추천하는 순서.
const SIMILAR = [['red', 'pink'], ['red', 'orange'], ['red', 'brown'], ['orange', 'brown'], ['orange', 'yellow'], ['yellow', 'white'], ['yellow', 'green']];
const ORDER = ['blue', 'pink', 'yellow', 'green', 'orange', 'white', 'red', 'brown'];

const isSimilar = (a, b) => SIMILAR.some((pair) => pair.includes(a) && pair.includes(b));

// 가장 적게 쓴 색 가운데 약 색을 먼저 고르고, 없으면 쓰는 색들과 헷갈리지 않는 색을 고른다.
function recommend(look, used) {
  const uses = (color) => used.filter((other) => other === color).length;
  const fewest = Math.min(...MEDICINE_COLORS.map(uses));
  const free = ORDER.filter((color) => uses(color) === fewest);
  if (look && free.includes(look.color)) return look.color;
  const confusing = (color) => used.filter((other) => isSimilar(color, other)).length;
  return free.toSorted((a, b) => confusing(a) - confusing(b))[0];
}

/**
 * 복용 완료하지 않은 일정이 있는 약의 햇살 색. 약 id마다 { color, isOwn, isShared }를 담은 Map이다.
 * 등록한 순서대로 정하므로 새 약을 더해도 앞의 약의 색은 바뀌지 않는다. 직접 고른 색은 겹쳐도 그대로 쓴다.
 * isOwn은 약 색과 같은지, isShared는 다른 약과 겹치는지이다. draft는 입력 중인 { id, look, ray }이고 새 약이면 id가 null이다.
 */
export function rayColors(data, draft = null) {
  const inUse = data.medicines.filter(({ id }) => id === draft?.id
    || data.items.some((item) => item.type === 'medicine' && item.medicineId === id && item.completedAt === null));
  const entries = inUse.map((medicine) => (medicine.id === draft?.id ? { ...medicine, ...draft } : medicine));
  if (draft && draft.id === null) entries.push(draft);
  const shown = []; // 해에 보이는 색
  const colors = entries.map((medicine) => {
    const color = medicine.ray ?? recommend(medicine.look, shown);
    shown.push(medicine.id !== null && hiddenIn(data, medicine) ? HIDDEN_RAY : color);
    return color;
  });
  return new Map(entries.map(({ id, look }, index) => [id, {
    color: colors[index],
    isOwn: look?.color === colors[index],
    isShared: shown.some((color, other) => other !== index && color === colors[index]),
  }]));
}
