// 사용자가 고른 폴더에 백업 파일을 저장한다. 고른 폴더 하나만 다루고, 되지 않으면 부르는 쪽이 내려받기로 저장한다.

export const FOLDER_NAME = 'LifeBoard-Backup'; // 새로 만들 때 권하는 이름

export const canPickFolder = (scope = globalThis) => typeof scope.showDirectoryPicker === 'function';

/** 휴대폰의 폴더 고르기를 연다. 누른 직후에만 열린다. 그만두면 folder가 null이다. */
export async function pickFolder(scope = globalThis) {
  try {
    return { ok: true, folder: await scope.showDirectoryPicker({ id: 'backup', mode: 'readwrite', startIn: 'documents' }) };
  } catch (error) {
    if (error.name === 'AbortError') return { ok: true, folder: null };
    return { ok: false, error: { code: 'folder-failed', message: '이 폴더는 쓸 수 없습니다. 새 폴더를 만들어 골라 주세요.' } };
  }
}

const MODE = { mode: 'readwrite' };

/** 폴더에 쓸 수 있는지. 허락이 풀렸으면 묻는다. 누른 직후에만 물을 수 있다. */
export async function canUseFolder(folder) {
  try {
    return await folder.queryPermission(MODE) === 'granted' || await folder.requestPermission(MODE) === 'granted';
  } catch {
    return false;
  }
}

/** 이름이 같고 비어 있지 않은 파일이 있는지. */
export async function isInFolder(folder, fileName) {
  try {
    return (await (await folder.getFileHandle(fileName)).getFile()).size > 0;
  } catch {
    return false;
  }
}

function isSame(a, b) {
  const [left, right] = [new Uint8Array(a), new Uint8Array(b)];
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

/** content는 글자나 사진의 ArrayBuffer이다. 저장한 뒤 다시 읽어 내용이 같으면 true. 쓰다가 실패한 파일은 정상 백업으로 보이지 않게 지운다. */
export async function saveToFolder(folder, fileName, content) {
  let file = null;
  try {
    if (!await canUseFolder(folder)) return false;
    file = await folder.getFileHandle(fileName, { create: true });
    const writer = await file.createWritable();
    await writer.write(content);
    await writer.close();
    const saved = await file.getFile();
    if (typeof content === 'string' ? await saved.text() === content : isSame(content, await saved.arrayBuffer())) return true;
  } catch {
    // 폴더가 지워졌거나 허락이 풀렸거나 공간이 모자란다.
  }
  if (file) await folder.removeEntry(fileName).catch(() => {});
  return false;
}
