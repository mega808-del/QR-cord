// 연락처QR 서비스 워커
// - 앱 화면 전체(index/share/qr-core/qrcode/manifest/아이콘)를 캐시해
//   인터넷이 끊겨도 QR 생성·최근 보관한 QR 열람이 그대로 된다.
// - 페이지(이동)는 네트워크 우선 → 실패하면 캐시로 폴백
// - 정적 자산은 캐시를 먼저 주고 뒤에서 최신본으로 갱신(stale-while-revalidate)
// - 캐시 버전을 올리면 설치된 앱이 다음 실행에서 새 자산을 받아온다.
var CACHE = 'contact-qr-static-v6';

var SHELL_FILES = [
  'index.html',
  'share.html',
  'qr-core.js',
  'qrcode.min.js',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'icon-maskable.png'
];

/* 캐시 키는 '파일 경로' 기준으로 통일 (쿼리·해시 무시) */
function shellKey(file) {
  return new URL(file, self.registration.scope).href;
}

/* 이동 요청의 URL → 앱 화면 파일 */
function navFile(url) {
  var file = url.pathname.split('/').pop();
  if (!file) file = 'index.html';
  if (SHELL_FILES.indexOf(file) === -1) file = 'index.html';   // 모르는 경로는 앱 첫 화면
  return file;
}

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      // 한 파일이 실패해도 나머지는 캐시되도록 개별 처리
      return Promise.all(SHELL_FILES.map(function (f) {
        return c.add(new Request(shellKey(f), { cache: 'reload' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function offlinePage() {
  return new Response(
    '<!DOCTYPE html><html lang="ko"><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>오프라인</title>' +
    '<body style="font-family:-apple-system,\'Malgun Gothic\',sans-serif;padding:40px 22px;' +
    'color:#1c2333;background:#f4f6fb;text-align:center;line-height:1.6">' +
    '<h1 style="font-size:19px">📇 연락처QR</h1>' +
    '<p style="color:#66708a;font-size:14px">앱 화면을 아직 저장하지 못했어요.<br>' +
    '인터넷이 연결된 상태에서 한 번 열어 주세요.</p></body></html>',
    { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
  );
}

/* 페이지 이동: 네트워크 우선, 실패하면 캐시 */
function networkFirstNav(req) {
  var file = navFile(new URL(req.url));
  var key = shellKey(file);
  return fetch(req).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(key, copy); });
    }
    return res;
  }).catch(function () {
    return caches.open(CACHE).then(function (c) {
      return c.match(key);
    }).then(function (hit) {
      return hit || caches.match(shellKey('index.html')) || offlinePage();
    });
  });
}

/* 정적 자산: 캐시 우선 + 뒤에서 갱신 */
function staleWhileRevalidate(req) {
  var key = shellKey(req.url.split('?')[0].split('/').pop());
  return caches.open(CACHE).then(function (c) {
    var net = fetch(req).then(function (res) {
      if (res && res.ok) c.put(key, res.clone());
      return res;
    }).catch(function () { return null; });

    return c.match(key).then(function (hit) {
      if (hit) return hit;              // 캐시에 있으면 바로 (갱신은 백그라운드)
      return net.then(function (res) { return res || Response.error(); });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);
  if (url.origin !== location.origin) return;              // 외부는 손대지 않음

  if (req.mode === 'navigate') {
    e.respondWith(networkFirstNav(req));
    return;
  }

  var file = url.pathname.split('/').pop();
  if (SHELL_FILES.indexOf(file) === -1) return;            // 앱 자산만 캐시 처리
  e.respondWith(staleWhileRevalidate(req));
});
