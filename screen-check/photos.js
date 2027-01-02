// 나들이 사진 시험의 도우미: 지어낸 사진, 사진 저장소 읽기와 바꾸기.

// 시험에서 쓸 지어낸 그림. 크게 그려서 줄이는지도 본다.
export const paint = (page, [sky, hill], width = 2400, height = 1600) => page.evaluate(async ({ sky, hill, width, height }) => {
  const canvas = Object.assign(document.createElement('canvas'), { width, height });
  const pen = canvas.getContext('2d');
  pen.fillStyle = sky;
  pen.fillRect(0, 0, width, height);
  pen.fillStyle = hill;
  pen.beginPath();
  [[0, height], [width * 0.35, height * 0.4], [width * 0.6, height * 0.7], [width * 0.8, height * 0.5], [width, height]].forEach(([x, y], index) => (index ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.fill();
  return canvas.toDataURL('image/jpeg', 0.9).split(',')[1];
}, { sky, hill, width, height }).then((text) => ({ name: 'IMG_0001.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(text, 'base64') }));

/** 사진 저장소에 있는 사진의 상태. */
export const stored = (page) => page.evaluate(() => new Promise((resolve, reject) => {
  const opening = indexedDB.open('lifeboard:photos');
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
    const request = opening.result.transaction('info').objectStore('info').getAll();
    request.onsuccess = () => { opening.result.close(); resolve(request.result); };
  };
}));
/** 사진 저장소를 바꾼다. photos는 [{ info, photo: base64나 null }]이고, isCleared이면 먼저 모두 지운다. */
export const putPhotos = (page, photos, isCleared = false) => page.evaluate(({ photos, isCleared }) => new Promise((resolve, reject) => {
  const opening = indexedDB.open('lifeboard:photos');
  opening.onerror = () => reject(opening.error);
  opening.onsuccess = () => {
    const transaction = opening.result.transaction(['full', 'thumb', 'info'], 'readwrite');
    const [full, thumb, info] = ['full', 'thumb', 'info'].map((name) => transaction.objectStore(name));
    if (isCleared) for (const table of [full, thumb, info]) table.clear();
    for (const one of photos) {
      const bytes = Uint8Array.from(atob(one.photo ?? ''), (letter) => letter.charCodeAt(0)).buffer;
      full.put(bytes, one.info.id);
      thumb.put(bytes, one.info.id);
      info.put({ size: bytes.byteLength, savedAt: null, unusedSince: null, ...one.info }, one.info.id);
    }
    transaction.oncomplete = () => { opening.result.close(); resolve(); };
    transaction.onabort = () => reject(transaction.error);
  };
}), { photos, isCleared });
