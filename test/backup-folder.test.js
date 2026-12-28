import test from 'node:test';
import assert from 'node:assert/strict';
import { canPickFolder, pickFolder, saveToFolder } from '../js/ui/backup-folder.js';
import { createFolderStore } from '../js/storage/store.js';

function fakeFolder({ query = 'granted', request = 'granted', change = (text) => text, failAt = null } = {}) {
  const files = new Map([['예전.json', '예전 내용']]);
  const step = (name) => { if (failAt === name) throw new Error(name); };
  return {
    files,
    queryPermission: async () => query,
    requestPermission: async () => request,
    async getFileHandle(name) {
      step('open');
      files.set(name, '');
      return {
        createWritable: async () => ({ async write(text) { step('write'); files.set(name, change(text)); }, close: async () => step('close') }),
        getFile: async () => ({ text: async () => files.get(name) }),
      };
    },
    removeEntry: async (name) => { files.delete(name); },
  };
}

test('고른 폴더에 저장하고 예전 파일은 그대로 둔다', async () => {
  const folder = fakeFolder();
  assert.equal(await saveToFolder(folder, '새.json', '내용'), true);
  assert.deepEqual([...folder.files], [['예전.json', '예전 내용'], ['새.json', '내용']]);
  assert.equal(await saveToFolder(fakeFolder({ query: 'prompt' }), '새.json', '내용'), true);
});

test('허락이 없거나 쓰지 못하거나 내용이 다르면 실패하고 깨진 파일을 남기지 않는다', async () => {
  for (const options of [
    { query: 'prompt', request: 'denied' }, { failAt: 'open' }, { failAt: 'write' }, { failAt: 'close' }, { change: () => '' },
  ]) {
    const folder = fakeFolder(options);
    assert.equal(await saveToFolder(folder, '새.json', '내용'), false);
    assert.deepEqual([...folder.files.keys()], ['예전.json']);
  }
});

test('폴더 고르기를 그만두거나 쓸 수 없을 때', async () => {
  const failing = (name) => ({ async showDirectoryPicker() { throw Object.assign(new Error(name), { name }); } });
  assert.equal(canPickFolder({}), false);
  assert.equal(canPickFolder(failing('AbortError')), true);
  assert.deepEqual(await pickFolder(failing('AbortError')), { ok: true, folder: null });
  assert.equal((await pickFolder(failing('SecurityError'))).ok, false);
});

test('폴더 설정을 읽을 수 없으면 고르지 않은 것으로 본다', async () => {
  const folders = createFolderStore(() => { throw new Error('SecurityError'); });
  assert.equal(await folders.load(), null);
  assert.equal((await folders.save(null)).ok, false);
});
