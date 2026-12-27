// 약의 모양과 색: 그림과 고르는 칸. 실제 약을 알아보기 쉽게 할 뿐이고, 앱이 그림으로 약을 판단하지 않는다.

import { MEDICINE_COLORS, MEDICINE_SHAPES } from '../rules/items.js';
import { button, h, svg } from './dom.js';
import { COLOR_LABEL, SHAPE_LABEL } from './format.js';
import { icon } from './icon.js';
import { kindBadge } from './kind.js';
import { photoCanvas } from './photo.js';

const path = (d, className = 'look-color') => svg('path', { d, class: className });
const LINE = 'look-line';

// 색을 칠한 뒤 테두리를 그려, 하얀 약도 바탕과 구분되게 한다. 캡슐의 반쪽은 항상 하얗다.
const SHAPES = {
  tablet: () => [path('M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16z'), path('M12 7.5v9', LINE)],
  capsule: () => [path('M12 7.5h5a4.5 4.5 0 0 1 0 9h-5z', 'look-white'), path('M12 7.5H7a4.5 4.5 0 0 0 0 9h5z')],
  oval: () => [path('M12 6.5c5.2 0 9.5 2.2 9.5 5.5s-4.3 5.5-9.5 5.5S2.5 15.3 2.5 12 6.8 6.5 12 6.5z')],
  liquid: () => [path('M8.5 3h7v3.5h-7z', 'look-white'), path('M9 6.5h6c0 2 3 2.5 3 5V19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-7.5c0-2.5 3-3 3-5z'), path('M9 14h6', LINE)],
  drops: () => [path('M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z')],
};

const picture = ({ shape, color }) => svg('svg', { class: `look look-${color}`, viewBox: '0 0 24 24', 'aria-hidden': 'true' }, SHAPES[shape]());

/**
 * 약 이름 앞에 붙일 그림. 사진, 모양과 색, 모두 같은 약 그림 순서로 있는 것을 쓴다. 이름을 숨긴 약은 null을 넣는다.
 * onOpen(medicine)이 있으면 사진을 눌러 크게 볼 수 있다.
 */
export function medicineBadge(medicine, onOpen = null) {
  if (medicine?.photo && onOpen) {
    return button(photoCanvas(medicine.photo), () => onOpen(medicine), { class: 'photo-button', 'aria-label': `${medicine.name} 사진 크게 보기` });
  }
  if (medicine?.photo) return h('span', { class: 'icon-badge' }, photoCanvas(medicine.photo));
  return medicine?.look ? h('span', { class: 'icon-badge look-badge' }, picture(medicine.look)) : kindBadge('medicine');
}

/** 다른 입력칸처럼 control.value로 읽고 쓴다. 값은 { shape, color } 또는 null이다. 색은 모양을 고른 뒤에 나온다. */
export function createLookField() {
  const radio = (name, value) => h('input', { type: 'radio', name, value });
  const shapes = ['', ...MEDICINE_SHAPES].map((shape) => radio('look-shape', shape));
  const colors = MEDICINE_COLORS.map((color) => radio('look-color', color));
  const picked = (inputs) => inputs.find((input) => input.checked).value;
  const shapeSpots = shapes.map(() => h('span', { class: 'look-spot' }));
  const colorSpots = colors.map(() => h('span', { class: 'look-spot' }));

  const choice = (input, spot, label) => h('label', { class: 'type-choice slot-choice look-choice' },
    input, spot, h('span', {}, label), icon('check', 'choice-mark'));
  const colorArea = h('fieldset', { class: 'types look-colors' },
    h('legend', {}, h('span', {}, '약 색')),
    h('div', { class: 'color-choices' }, colors.map((input, index) => choice(input, colorSpots[index], COLOR_LABEL[input.value]))));

  // 모양에는 고른 색을, 색에는 고른 모양을 그려 결과를 바로 보여준다.
  function update() {
    const shape = picked(shapes);
    const color = picked(colors);
    shapes.forEach((input, index) => shapeSpots[index].replaceChildren(input.value ? picture({ shape: input.value, color }) : icon('pill')));
    colorArea.hidden = shape === '';
    if (shape) colors.forEach((input, index) => colorSpots[index].replaceChildren(picture({ shape, color: input.value })));
  }

  const control = {
    get value() { return picked(shapes) ? { shape: picked(shapes), color: picked(colors) } : null; },
    set value(look) {
      for (const input of shapes) input.checked = input.value === (look?.shape ?? '');
      for (const input of colors) input.checked = input.value === (look?.color ?? MEDICINE_COLORS[0]);
      update();
    },
    focus: () => shapes[0].focus(),
  };
  control.value = null;

  return {
    element: h('div', { onchange: update },
      h('fieldset', { class: 'types' },
        h('legend', {}, icon('pill'), h('span', {}, '약 모양 (선택)')),
        h('div', { class: 'shape-choices' }, shapes.map((input, index) => choice(input, shapeSpots[index], SHAPE_LABEL[input.value] ?? '고르지 않음')))),
      colorArea),
    control,
    setError() {}, // 정해진 것 중에서만 고르므로 잘못될 수 없다.
  };
}
