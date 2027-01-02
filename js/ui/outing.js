// 나들이 하나를 크게 보는 화면과 나들이 사진: 줄이기, 목록의 작은 사진, 고르는 칸. 사진은 이 휴대폰에만 둔다.

import { newId } from '../rules/items.js';
import { button, h } from './dom.js';
import { formatFullDate } from './format.js';
import { backTo, pageHead } from './heading.js';
import { icon } from './icon.js';
import { createPhotoField, draw, drawBytes } from './photo.js';
import { storageProblem } from './problem.js';

const THUMB = [320, 0.7]; // 목록의 5.5rem 칸에서 또렷하게 보이는 크기
// 앞에서부터 해 보고 GOOD_BYTES보다 작아지면 멈춘다.
const SIZES = [[1280, 0.8], [1280, 0.65], [1024, 0.6]];
const GOOD_BYTES = 400 * 1024;
const MISSING = '사진이 이 휴대폰에 없습니다';

const encode = (canvas, quality) => new Promise((resolve) => { canvas.toBlob((blob) => resolve(blob ? blob.arrayBuffer() : null), 'image/jpeg', quality); });

/** 사진을 크고 작은 JPEG 둘로 줄인다. 새로 그리므로 찍은 위치 같은 정보는 남지 않는다. 읽을 수 없으면 null. */
async function shrink(blob) {
  try {
    const image = await createImageBitmap(blob);
    const canvas = h('canvas');
    let full = null;
    for (const [longest, quality] of SIZES) {
      draw(canvas, image, longest);
      full = await encode(canvas, quality);
      if (full && full.byteLength <= GOOD_BYTES) break;
    }
    draw(canvas, image, THUMB[0]);
    const thumb = await encode(canvas, THUMB[1]);
    image.close();
    return full && thumb ? { full, thumb } : null;
  } catch {
    return null;
  }
}

/** 백업에서 되살린 사진의 작은 사진을 만든다. 큰 사진은 그대로 쓴다. 사진이 아니면 null. */
export async function withThumb(bytes) {
  const made = await shrink(new Blob([bytes], { type: 'image/jpeg' }));
  return made && { full: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), thumb: made.thumb };
}

// 읽어 오는 동안 자리를 비워 두고, 없으면 그렇다고 쓴다.
function picture(load, className, label) {
  const canvas = h('canvas', { class: 'photo', width: '1', height: '1', ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }) });
  const box = h('span', { class: className }, canvas);
  load().then((bytes) => (bytes ? drawBytes(canvas, bytes) : Promise.reject(new Error('없음'))))
    .catch(() => {
      box.classList.add('is-missing');
      box.replaceChildren(icon('camera'), h('span', {}, MISSING));
    });
  return box;
}

/** 목록의 작은 사진. 사진을 넣지 않은 나들이면 null. */
export const outingThumb = ({ photoId }, photos) => (photoId === null ? null : picture(() => photos.loadThumb(photoId), 'outing-thumb', null));

/** 사진을 고르면 바로 사진 저장소에 넣고, 값은 그 사진의 이름이다. 적지 않고 나가면 쓰지 않는 사진으로 정리된다. */
export const createOutingPhoto = (photos) => createPhotoField({
  name: '사진 한 장',
  hint: '긴 쪽을 1,280픽셀로 줄이고 찍은 위치는 지워서 이 휴대폰에만 저장합니다. 갤러리의 원본은 그대로입니다.',
  async read(file) {
    const images = await shrink(file);
    if (!images) return null;
    const id = newId();
    const saved = await photos.add(id, images);
    return saved.ok ? id : { error: saved.error.message };
  },
  paint: (id) => picture(() => photos.loadFull(id), 'outing-photo', '넣은 사진'),
});

export function createOutingPage({ load, photos, actions }, id) {
  const find = () => { const result = load(); return result.ok ? result.data.notes.find((note) => note.id === id && note.kind === 'outing') : null; };
  if (!find()) return null;
  const title = pageHead(['note', 'evening'], find().place);
  const content = h('div');
  const save = button('사진 내려받기', () => actions.savePhoto(find()));
  const buttons = h('div', { class: 'form-actions outing-actions' }, button('수정', () => actions.openNote(find(), () => {})), save);
  let shownPhoto; // 사진은 바뀌었을 때만 다시 읽는다.
  let photo = null;
  return {
    element: h('div', { class: 'narrow outing' }, backTo('일기·아이디어·나들이', () => history.back()), title, content, buttons),
    refresh() {
      const result = load();
      const note = find();
      buttons.hidden = !note;
      if (!note) {
        content.replaceChildren(result.ok ? h('p', { class: 'none' }, '이 나들이는 삭제했습니다.') : storageProblem(result, actions));
        return;
      }
      title.querySelector('h1').lastChild.textContent = note.place;
      if (note.photoId !== shownPhoto) {
        shownPhoto = note.photoId;
        photo = note.photoId === null ? null : picture(() => photos.loadFull(note.photoId), 'outing-photo', `${note.place} 사진`);
      }
      save.hidden = note.photoId === null;
      content.replaceChildren(h('div', { class: 'sheet' }, h('div', { class: 'sheet-body' }, ...[photo, h('p', { class: 'row-note' }, formatFullDate(note.date)), note.text ? h('p', { class: 'note-text' }, note.text) : null].filter(Boolean))));
    },
  };
}
