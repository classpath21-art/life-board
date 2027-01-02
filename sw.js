// 오프라인 실행. 이 앱의 경로와 이 앱의 캐시만 다루고, 저장된 일정(localStorage)은 건드리지 않는다.
// github.io 주소는 다른 저장소의 앱과 함께 쓰므로 이름이 lifeboard-app-으로 시작하는 캐시만 지운다.

const CACHE_PREFIX = 'lifeboard-app-';
const CACHE = `${CACHE_PREFIX}1`; // 지금 앱이 쓰는 파일
const NEXT = `${CACHE_PREFIX}next`; // 다 받았지만 아직 쓰지 않는 새 버전
const OPEN_LIMIT_MS = 5000;
const REOPEN_LIMIT_MS = 1000; // 받아 둔 새 버전으로 열 때는 더 새것을 오래 기다리지 않는다.

// 앱을 여는 데 필요한 모든 파일. 파일을 더하거나 지우면 함께 고친다(시험이 확인한다).
const FILES = [
  './',
  './manifest.webmanifest',
  './css/style.css',
  './icons/icon.svg',
  './icons/hills-180.png',
  './icons/hills-192.png',
  './icons/hills-512.png',
  './js/app.js',
  './js/data/foods.js',
  './js/data/versions.js',
  './js/rules/backup.js',
  './js/rules/bill.js',
  './js/rules/catalog.js',
  './js/rules/changes.js',
  './js/rules/claims.js',
  './js/rules/find.js',
  './js/rules/labs.js',
  './js/rules/clinics.js',
  './js/rules/completion.js',
  './js/rules/dates.js',
  './js/rules/doses.js',
  './js/rules/flow.js', './js/rules/folds.js', './js/rules/foods.js', './js/rules/forecast.js',
  './js/rules/form.js',
  './js/rules/holidays.js',
  './js/rules/items.js',
  './js/rules/letters.js', './js/rules/lists.js', './js/rules/lock.js',
  './js/rules/medical.js',
  './js/rules/favorites.js', './js/rules/hospital.js', './js/rules/install.js', './js/rules/measures.js', './js/rules/questions.js', './js/rules/meters.js', './js/rules/life.js', './js/rules/notes.js', './js/rules/medicines.js',
  './js/rules/names.js',
  './js/rules/payees.js',
  './js/rules/pastdeposits.js', './js/rules/pastpayments.js', './js/rules/pastvisits.js',
  './js/rules/payments.js', './js/rules/pensions.js', './js/rules/photos.js',
  './js/rules/paystats.js', './js/rules/rays.js', './js/rules/reading.js',
  './js/rules/aliases.js',
  './js/rules/speech-plan.js',
  './js/rules/theme.js',
  './js/rules/words.js',
  './js/storage/store.js',
  './js/ui/bill-paste.js',
  './js/ui/backup-folder.js', './js/ui/backup-lock.js', './js/ui/backup-lock-setting.js', './js/ui/backup-remind.js',
  './js/ui/board.js',
  './js/ui/calories.js', './js/ui/card.js',
  './js/ui/catalog.js',
  './js/ui/clinic-form.js',
  './js/ui/claims.js',
  './js/ui/clinics.js',
  './js/ui/dialogs.js', './js/ui/double-tap.js', './js/ui/deposit.js',
  './js/ui/dom.js',
  './js/ui/dose-times.js',
  './js/ui/doses.js',
  './js/ui/download.js',
  './js/ui/entry-form.js',
  './js/ui/field.js', './js/ui/finish.js',
  './js/ui/flow.js',
  './js/ui/fingerprint.js', './js/ui/fold.js', './js/ui/fold-setting.js', './js/ui/sun.js', './js/ui/sun-setting.js',
  './js/ui/lock.js', './js/ui/lock-keys.js', './js/ui/lock-setting.js', './js/ui/pin-pad.js', './js/ui/secret.js',
  './js/ui/form.js',
  './js/ui/format.js',
  './js/ui/guide.js', './js/ui/heading.js', './js/ui/help.js',
  './js/ui/icon.js',
  './js/ui/kind.js', './js/ui/letters.js',
  './js/ui/list.js',
  './js/ui/read-aloud.js', './js/ui/speak.js',
  './js/ui/look.js', './js/ui/must.js', './js/ui/ray.js',
  './js/ui/medicine-form.js',
  './js/ui/allergies.js', './js/ui/favorites.js', './js/ui/hospital.js', './js/ui/install.js', './js/ui/find.js', './js/ui/labs.js', './js/ui/meters.js', './js/ui/life.js', './js/ui/notes.js', './js/ui/measures.js', './js/ui/medical-year.js', './js/ui/measure-form.js', './js/ui/measure-compare.js', './js/ui/questions.js', './js/ui/medicines.js', './js/ui/more-fields.js',
  './js/ui/payee-form.js',
  './js/ui/payees.js',
  './js/ui/past-payments.js', './js/ui/past-visits.js',
  './js/ui/payments.js', './js/ui/pension-form.js', './js/ui/pensions.js',
  './js/ui/paystats.js',
  './js/ui/pay-category.js',
  './js/ui/pay-compare.js',
  './js/ui/pay-trend.js',
  './js/ui/period.js',
  './js/ui/photo.js', './js/ui/photo-backup.js', './js/ui/outing.js',
  './js/ui/problem.js',
  './js/ui/schedule-tabs.js',
  './js/ui/schedule.js',
  './js/ui/row.js',
  './js/ui/settings-pages.js',
  './js/ui/settings.js',
  './js/ui/story.js',
  './js/ui/theme.js',
  './js/ui/toast.js', './js/ui/unsaved.js',
  './js/ui/update.js', './js/ui/version.js', './js/ui/totals.js',
  './js/ui/visit-log.js', './js/ui/voice-entry.js',
  './js/ui/alias-field.js',
  './js/ui/call.js',
  './js/ui/voice-field.js',
  './js/ui/weekday.js',
  './js/ui/top-bar.js',
  './js/ui/voice-fill.js',
  './js/paste/ask.js',
  './js/paste/box.js',
  './js/paste/records.js',
  './js/paste/words.js',
  './js/voice/field.js',
  './js/voice/fill.js',
  './js/voice/form.js',
  './js/voice/listen.js',
  './js/voice/sentence.js',
  './js/voice/values.js',
  './js/voice/words.js',
  './js/ui/voice-setting.js',
];

// 글꼴은 커서 미리 받지 않는다. 고른 것만 처음 쓸 때 받아 간직한다. 내용을 바꾸면 이름의 번호도 바꾼다.
const FONTS = [
  './fonts/gothic-regular-1.woff2', './fonts/gothic-bold-1.woff2',
  './fonts/round-regular-1.woff2', './fonts/round-bold-1.woff2',
];

const FONT_URLS = new Set(FONTS.map((file) => new URL(file, self.registration.scope).href));
const FILE_URLS = new Set(FILES.map((file) => new URL(file, self.registration.scope).href));

let downloading = null; // 받는 중이면 그 약속. 두 번 받지 않는다.

const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const isReady = async () => Boolean(await (await caches.open(NEXT)).match(self.registration.scope));

// 지금 쓰는 파일 가운데 새 버전과 다른 것이 있는지. 지금 없는 파일은 쓰이지 않으므로 보지 않는다.
async function isDifferent() {
  const [now, next] = await Promise.all([caches.open(CACHE), caches.open(NEXT)]);
  const changed = await Promise.all([...FILE_URLS].map(async (url) => {
    const [before, after] = await Promise.all([now.match(url), next.match(url)]);
    return Boolean(before && after) && await before.text() !== await after.text();
  }));
  return changed.includes(true);
}

// 다 받아 둔 새 버전을 쓰기 시작한다. 앱을 열 때만 부르므로 열려 있는 화면에서 새 파일과 옛 파일이 섞이지 않는다.
// 옮기다 멈추면 NEXT가 남아 있어 다음에 처음부터 다시 옮긴다.
async function useNext() {
  if (!await isReady()) return false;
  const [now, next] = await Promise.all([caches.open(CACHE), caches.open(NEXT)]);
  await Promise.all((await next.keys()).map(async (request) => now.put(request, await next.match(request))));
  await caches.delete(NEXT);
  return true;
}

// addAll은 하나라도 실패하면 아무것도 바꾸지 않는다. 지금 것과 같으면 새 버전이 아니므로 바로 정리한다.
function download() {
  downloading ??= (async () => {
    const next = await caches.open(NEXT);
    await next.addAll([...FILE_URLS].map((url) => new Request(url, { cache: 'no-cache' })));
    if (!await isDifferent()) await useNext();
  })().finally(() => { downloading = null; });
  return downloading;
}

async function tellIfReady() {
  await downloading?.catch(() => {}); // 받은 것이 지금 것과 다른지 견주기 전에는 새 버전인지 알 수 없다.
  if (!await isReady()) return;
  const pages = await self.clients.matchAll({ includeUncontrolled: true });
  for (const page of pages) if (page.url.startsWith(self.registration.scope)) page.postMessage('update-ready');
}

self.addEventListener('install', (event) => {
  event.waitUntil(download().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE && name !== NEXT)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
    await tellIfReady();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data === 'is-update-ready') event.waitUntil(tellIfReady());
  // 물은 화면에는 결과를 답하고, 새 버전이면 열려 있는 모든 화면에 알린다.
  if (event.data === 'check-update') {
    event.waitUntil((async () => {
      // 묻기 전부터 받던 것은 옛것일 수 있어, 끝나기를 기다렸다가 새로 받는다.
      await downloading?.catch(() => {});
      await download();
      event.ports[0]?.postMessage(await isReady() ? 'ready' : 'latest');
      await tellIfReady();
    })().catch(() => event.ports[0]?.postMessage('failed')));
  }
});

async function fromCache(url, request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(url);
  if (!cached) return fetch(request);
  // 서버가 준 유효기간(10분)이 남아 있으면 브라우저가 새 파일 대신 옛 파일을 다시 쓸 수 있어 없앤다.
  const headers = new Headers(cached.headers);
  headers.set('Cache-Control', 'no-cache');
  return new Response(cached.body, { status: cached.status, headers });
}

async function fontFrom(url, request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(url);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(url, response.clone()).catch(() => {}); // 간직하지 못해도 이번에는 쓴다.
  return response;
}

// 앱을 열 때 새 버전을 먼저 받는다. 5초를 넘기면 지난번에 받은 것으로 열고, 뒤에서 마저 받아 알린다.
async function openApp(event) {
  const isRenewed = await useNext().catch(() => false);
  const downloaded = download().then(() => true, () => false);
  event.waitUntil(downloaded);
  if (await Promise.race([downloaded, wait(isRenewed ? REOPEN_LIMIT_MS : OPEN_LIMIT_MS)])) await useNext().catch(() => {});
  else event.waitUntil(downloaded.then(tellIfReady));
  return fromCache(self.registration.scope, event.request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const { scope } = self.registration;
  if (request.method !== 'GET' || !url.href.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    if (url.href === scope || url.href === `${scope}index.html`) event.respondWith(openApp(event));
  } else if (FILE_URLS.has(url.href)) {
    event.respondWith(fromCache(url.href, request));
  } else if (FONT_URLS.has(url.href)) {
    event.respondWith(fontFrom(url.href, request));
  }
});
