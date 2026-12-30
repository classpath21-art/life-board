// 약 정보 입력칸과, 사진에서 복사한 글자로 이름 채우기.

import { todayLocal } from '../rules/dates.js';
import { upcomingDoseDays } from '../rules/doses.js';
import { parseMedicineForm, pasteLines } from '../rules/medicines.js';
import { rayColors } from '../rules/rays.js';
import { button, h } from './dom.js';
import { createSlotField } from './dose-times.js';
import { createEntryForm } from './entry-form.js';
import { createChoiceField, createField, textInput } from './field.js';
import { PRESCRIBED_LABEL } from './format.js';
import { createLookField } from './look.js';
import { createMustField } from './must.js';
import { createPhotoField } from './photo.js';
import { createRayField } from './ray.js';
import { DOSAGE_INTRO, addReader } from './read-aloud.js';
import { createScheduleField } from './schedule.js';
import { stopSpeaking } from './speak.js';
import { foldToggle } from './fold.js';

// 처음 등록할 때 없어도 되고 자주 고치지 않는 칸.
const MORE = { names: ['photo', 'look', 'ray', 'condition', 'manufacturer', 'effects', 'dosage', 'memo'], summary: '사진, 모양, 햇살 색, 병명, 효능, 메모', onHide: stopSpeaking };

// 붙여넣은 글자는 저장하지 않는다. 고른 줄만 이름 칸에 넣는다.
function createPaste(nameField) {
  const text = createField('medicine-paste', '복사한 글자를 여기에 붙여넣으세요', h('textarea', { rows: '3', autocomplete: 'off' }));
  const guide = h('p', { class: 'hint', role: 'status' });
  const lines = h('div', { class: 'paste-lines' });
  const area = h('div', { class: 'paste', id: 'medicine-paste-area', hidden: true },
    h('p', { class: 'hint' }, '약봉투 사진을 갤러리에서 열고 텍스트 추출로 글자를 복사해 오세요. 붙여넣은 글자는 저장하지 않습니다.'),
    text.element, guide, lines);

  function toggle(shown) {
    area.hidden = !shown;
    toggleButton.setAttribute('aria-expanded', String(shown));
    if (shown) text.control.focus();
  }

  function update() {
    const choices = pasteLines(text.control.value);
    guide.textContent = choices.length > 0 ? '약 이름이 있는 줄을 누르세요. 채운 뒤에 고칠 수 있습니다.' : '';
    lines.replaceChildren(...choices.map((line) => button(line, () => {
      nameField.control.value = line;
      nameField.setError(null);
      text.control.value = '';
      update();
      toggle(false);
      nameField.control.focus();
    })));
  }
  text.control.addEventListener('input', update);

  const toggleButton = foldToggle('복사한 글자로 채우기', area, toggle);
  return [toggleButton, area];
}

/** data는 저장된 데이터다. 먹는 때의 시간과 다음 먹는 날을 보여줄 때만 쓴다. allowReading을 주면 길게 적는 칸에 읽어 주기 버튼을 둔다. */
export function createMedicineForm({ data, allowReading = null, ...options }) {
  const id = options.previous?.id ?? null;
  const fields = {
    name: createField('medicine-name', '약 이름', textInput(), 'pill'),
    prescribed: createChoiceField('medicine-prescribed', '약 구분', Object.entries(PRESCRIBED_LABEL), 'list'),
    photo: createPhotoField(),
    look: createLookField(),
    ray: createRayField((ray) => {
      const look = fields.look.control.value;
      return { ...rayColors(data, { id, look, ray }).get(id), look };
    }),
    condition: createField('medicine-condition', '관련 병명 (선택)', textInput(), 'note'),
    directions: createField('medicine-directions', '복용 방법 (선택)', textInput(), 'info'),
    must: createMustField(),
    slots: createSlotField(data.doseTimes),
    schedule: createScheduleField((schedule, today) => upcomingDoseDays(data, id, schedule, today)),
    manufacturer: createField('medicine-manufacturer', '제조사 (선택)', textInput(), 'note'),
    effects: createField('medicine-effects', '효능·효과 (선택)', h('textarea', { rows: '3' }), 'note'),
    dosage: createField('medicine-dosage', '용법·용량 (선택)', h('textarea', { rows: '3' }), 'note'),
    memo: createField('medicine-memo', '메모 (선택)', h('textarea', { rows: '2' }), 'note'),
  };
  fields.ray.refresh();
  fields.prescribed.control.value = 'true';
  fields.prescribed.element.append(h('p', { class: 'hint' }, '병원에서 보여 주기에는 처방약이 먼저 나오고, 영양제·그 밖의 약은 접혀서 나옵니다.'));
  fields.look.element.addEventListener('change', fields.ray.refresh);
  fields.name.element.append(...createPaste(fields.name));
  fields.condition.element.append(h('p', { class: 'hint' }, '현황판과 흐름에는 나오지 않습니다.'));
  fields.directions.element.append(h('p', { class: 'hint' }, '처방받은 대로 짧게 적으세요. 예: 식사와 관계없이 1일 1회. 현황판에도 나옵니다.'));
  fields.effects.element.append(h('p', { class: 'hint' }, '약봉투나 복약안내문의 설명을 옮겨 적으세요.'));
  fields.dosage.element.append(h('p', { class: 'hint' }, '안내문의 일반적인 설명입니다. 처방과 다르면 의사나 약사의 안내를 따르세요.'));
  const form = createEntryForm({
    ...options, previous: options.previous && { ...options.previous, prescribed: String(options.previous.prescribed) }, fields, more: MORE,
    parse: (values) => parseMedicineForm({ ...values, prescribed: values.prescribed === 'true' }, todayLocal()), addLabel: '약 추가',
  });
  if (allowReading) {
    addReader(fields.effects, { label: '효능·효과', allow: allowReading });
    addReader(fields.dosage, { label: '용법·용량', intro: DOSAGE_INTRO, allow: allowReading });
    addReader(fields.memo, { label: '메모', allow: allowReading });
  }
  return form;
}
