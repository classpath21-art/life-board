// 오프라인 실행. 이 앱의 경로와 이 앱의 캐시만 다루고, 저장된 일정(localStorage)은 건드리지 않는다.
// github.io 주소는 다른 저장소의 앱과 함께 쓰므로 이름이 lifeboard-app-으로 시작하는 캐시만 지운다.

const CACHE_PREFIX = 'lifeboard-app-';
const CACHE = `${CACHE_PREFIX}1`;
const REFRESH_TIMEOUT_MS = 5000;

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
  './js/rules/backup.js',
  './js/rules/bill.js',
  './js/rules/catalog.js',
  './js/rules/changes.js',
  './js/rules/clinics.js',
  './js/rules/completion.js',
  './js/rules/dates.js',
  './js/rules/doses.js',
  './js/rules/flow.js', './js/rules/foods.js', './js/rules/forecast.js',
  './js/rules/form.js',
  './js/rules/holidays.js',
  './js/rules/items.js',
  './js/rules/lists.js', './js/rules/lock.js',
  './js/rules/medical.js',
  './js/rules/medicines.js',
  './js/rules/names.js',
  './js/rules/payees.js',
  './js/rules/pastdeposits.js', './js/rules/pastpayments.js',
  './js/rules/payments.js', './js/rules/pensions.js',
  './js/rules/paystats.js', './js/rules/reading.js',
  './js/rules/speech.js',
  './js/rules/theme.js',
  './js/rules/words.js',
  './js/storage/store.js',
  './js/ui/bill-paste.js',
  './js/ui/backup-folder.js',
  './js/ui/board.js',
  './js/ui/calories.js', './js/ui/card.js',
  './js/ui/catalog.js',
  './js/ui/clinic-form.js',
  './js/ui/clinics.js',
  './js/ui/dialogs.js', './js/ui/deposit.js',
  './js/ui/dom.js',
  './js/ui/dose-times.js',
  './js/ui/doses.js',
  './js/ui/download.js',
  './js/ui/entry-form.js',
  './js/ui/field.js', './js/ui/finish.js',
  './js/ui/flow.js',
  './js/ui/fingerprint.js', './js/ui/fold.js',
  './js/ui/lock.js', './js/ui/lock-keys.js', './js/ui/lock-setting.js', './js/ui/pin-pad.js', './js/ui/secret.js',
  './js/ui/form.js',
  './js/ui/format.js',
  './js/ui/guide.js', './js/ui/heading.js', './js/ui/help.js',
  './js/ui/icon.js',
  './js/ui/kind.js',
  './js/ui/list.js',
  './js/ui/listen.js', './js/ui/read-aloud.js', './js/ui/speak.js',
  './js/ui/look.js',
  './js/ui/medicine-form.js',
  './js/ui/medicines.js',
  './js/ui/payee-form.js',
  './js/ui/payees.js',
  './js/ui/past-payments.js',
  './js/ui/payments.js', './js/ui/pension-form.js', './js/ui/pensions.js',
  './js/ui/paystats.js',
  './js/ui/pay-category.js',
  './js/ui/pay-compare.js',
  './js/ui/pay-trend.js',
  './js/ui/period.js',
  './js/ui/photo.js',
  './js/ui/problem.js',
  './js/ui/schedule-tabs.js',
  './js/ui/schedule.js',
  './js/ui/row.js',
  './js/ui/settings-pages.js',
  './js/ui/settings.js',
  './js/ui/story.js',
  './js/ui/theme.js',
  './js/ui/toast.js', './js/ui/unsaved.js', './js/ui/totals.js',
  './js/ui/voice-entry.js',
  './js/ui/voice-setting.js',
];

const FILE_URLS = new Set(FILES.map((file) => new URL(file, self.registration.scope).href));

// addAll은 하나라도 실패하면 아무것도 바꾸지 않는다. 새 파일과 옛 파일이 섞이지 않는다.
async function refreshFiles(signal) {
  const cache = await caches.open(CACHE);
  await cache.addAll([...FILE_URLS].map((url) => new Request(url, { cache: 'no-cache', signal })));
}

self.addEventListener('install', (event) => {
  event.waitUntil(refreshFiles().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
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

// 앱을 열 때 새 버전을 먼저 받고, 인터넷이 없거나 느리면 지난번에 받은 것으로 연다.
async function openApp(request) {
  try {
    await refreshFiles(AbortSignal.timeout(REFRESH_TIMEOUT_MS));
  } catch {
    // 지난번에 받은 파일을 그대로 쓴다.
  }
  return fromCache(self.registration.scope, request);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const { scope } = self.registration;
  if (request.method !== 'GET' || !url.href.startsWith(scope)) return;
  if (request.mode === 'navigate') {
    if (url.href === scope || url.href === `${scope}index.html`) event.respondWith(openApp(request));
  } else if (FILE_URLS.has(url.href)) {
    event.respondWith(fromCache(url.href, request));
  }
});
