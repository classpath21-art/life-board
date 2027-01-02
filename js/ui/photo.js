// 사진: 작게 줄이기, 그리기, 고르는 칸. 약 사진과 나들이 사진이 함께 쓴다. 사진은 이 기기에만 저장하고 밖으로 보내지 않는다.

import { MAX_PHOTO_LENGTH } from '../rules/items.js';
import { button, h } from './dom.js';
import { icon } from './icon.js';

// 앞에서부터 해 보고 저장할 수 있는 크기가 되면 멈춘다. 마지막 크기는 항상 충분히 작다.
const SIZES = [[600, 0.75], [600, 0.55], [480, 0.55], [360, 0.5], [240, 0.4]];

export function draw(canvas, image, longest = Infinity) {
  const scale = Math.min(1, longest / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  context.imageSmoothingQuality = 'high';
  context.fillStyle = '#ffffff'; // 투명한 그림의 바탕
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
}

/** 사진 파일을 작은 JPEG의 base64 글자로 바꾼다. 새로 그리므로 찍은 위치 같은 정보는 남지 않는다. 읽을 수 없으면 null. */
async function shrinkPhoto(file) {
  try {
    const image = await createImageBitmap(file);
    const canvas = h('canvas');
    for (const [longest, quality] of SIZES) {
      draw(canvas, image, longest);
      const photo = canvas.toDataURL('image/jpeg', quality).split(',')[1];
      if (photo && photo.length <= MAX_PHOTO_LENGTH) return photo;
    }
  } catch {
    // 아래에서 null을 돌려준다.
  }
  return null;
}

/** 저장된 사진을 그린다. 보안 정책을 풀지 않으려고 img 대신 canvas를 쓴다. label이 없으면 화면 읽기에서 뺀다. */
export function photoCanvas(photo, label = null) {
  const canvas = h('canvas', { class: 'photo', width: '1', height: '1', ...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' }) });
  const bytes = Uint8Array.from(atob(photo), (letter) => letter.charCodeAt(0));
  drawBytes(canvas, bytes).catch(() => canvas.replaceWith(icon('pill')));
  return canvas;
}

/** JPEG의 내용을 canvas에 그린다. */
export async function drawBytes(canvas, bytes) {
  draw(canvas, await createImageBitmap(new Blob([bytes], { type: 'image/jpeg' })));
}

const MEDICINE = {
  name: '약 사진', read: shrinkPhoto, paint: (photo) => photoCanvas(photo, '넣은 약 사진'),
  hint: '약만 가까이에서 찍으세요. 약봉투의 이름이나 병원은 나오지 않게 해 주세요. 사진은 이 기기에만 저장합니다.',
};

/**
 * 다른 입력칸처럼 control.value로 읽고 쓴다. 약 사진의 값은 base64 글자 또는 null이다.
 * read(파일)은 값으로 쓸 것을, 읽을 수 없으면 null을, 까닭이 따로 있으면 { error }를 돌려준다. paint(값)은 보여 줄 그림이다.
 */
export function createPhotoField({ name, read, paint, hint } = MEDICINE) {
  let photo = null;
  const preview = h('div', { class: 'photo-preview' });
  const status = h('p', { class: 'hint', role: 'status' });
  const error = h('p', { class: 'field-error', role: 'alert', hidden: true });

  function setError(message) {
    error.textContent = message ? `확인: ${message}` : '';
    error.hidden = !message;
  }

  function picker(props) {
    const input = h('input', { type: 'file', accept: 'image/*', hidden: true, ...props });
    input.addEventListener('change', async () => {
      const [file] = input.files;
      if (!file) return;
      setError(null);
      status.textContent = '사진을 작게 줄이고 있습니다.';
      // 다 줄이기 전에 저장하면 사진이 빠지므로 잠깐 막는다.
      const submit = element.closest('form')?.querySelector('button[type="submit"]');
      if (submit) submit.disabled = true;
      const shrunk = await read(file);
      if (submit) submit.disabled = false;
      input.value = ''; // 같은 사진을 다시 골라도 알 수 있게 비운다.
      const isRead = shrunk !== null && !shrunk.error;
      if (isRead) control.value = shrunk;
      else setError(shrunk?.error ?? '사진을 읽지 못했습니다. 다른 사진을 골라 주세요.');
      status.textContent = isRead ? '사진을 넣었습니다. 아직 저장되지 않았습니다.' : '';
    });
    return input;
  }
  const camera = picker({ capture: 'environment', 'aria-label': `${name} 찍기` });
  const gallery = picker({ 'aria-label': `${name} 고르기` });
  const cameraButton = button('사진 찍기', () => camera.click());
  const removeButton = button('사진 빼기', () => {
    control.value = null;
    status.textContent = '사진을 뺐습니다. 아직 저장되지 않았습니다.';
    cameraButton.focus();
  });

  const control = {
    get value() { return photo; },
    set value(next) {
      photo = next || null;
      preview.replaceChildren(...(photo ? [paint(photo)] : []));
      preview.hidden = !photo;
      removeButton.hidden = !photo;
    },
    focus: () => cameraButton.focus(),
  };

  const element = h('div', { class: 'field', role: 'group', 'aria-label': name },
    h('p', { class: 'group-label' }, icon('camera'), h('span', {}, `${name} (선택)`)),
    preview,
    h('div', { class: 'photo-actions' }, cameraButton, button('갤러리에서 고르기', () => gallery.click()), removeButton),
    camera, gallery, status, error,
    h('p', { class: 'hint' }, hint));
  control.value = null;
  /** 저장한 뒤 칸을 비운다. */
  const clear = () => { control.value = null; status.textContent = ''; setError(null); };
  return { element, control, setError, clear };
}
