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

/** 저장한 뒤 다시 읽어 내용이 같으면 true. 쓰다가 실패한 파일은 정상 백업으로 보이지 않게 지운다. */
export async function saveToFolder(folder, fileName, text) {
  const mode = { mode: 'readwrite' };
  let file = null;
  try {
    if (await folder.queryPermission(mode) !== 'granted' && await folder.requestPermission(mode) !== 'granted') return false;
    file = await folder.getFileHandle(fileName, { create: true });
    const writer = await file.createWritable();
    await writer.write(text);
    await writer.close();
    if (await (await file.getFile()).text() === text) return true;
  } catch {
    // 폴더가 지워졌거나 허락이 풀렸거나 공간이 모자란다.
  }
  if (file) await folder.removeEntry(fileName).catch(() => {});
  return false;
}
