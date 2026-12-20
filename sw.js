const APP_CACHE = 'sohbat-quran-app-v5';
const QURAN_CACHE = 'sohbat-quran-pages-v1';

const APP_SHELL = [
    '/',
    '/index.html',
    '/manifest.json',
    '/icon.svg',
    '/quran-604.json'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(APP_CACHE).then((cache) => cache.addAll(APP_SHELL))
    );
    self.skipWaiting();
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(
                keys
                    .filter((key) => key !== APP_CACHE && key !== QURAN_CACHE)
                    .map((key) => caches.delete(key))
            )
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = req.url;

    // 0. استثناء ملفات SEO من الكاش
    if (url.endsWith('/robots.txt') || url.endsWith('/sitemap.xml')) {
        event.respondWith(fetch(req));
        return;
    }

    // 1. نصوص وصور المصحف (Cache First عشان تفتح أوفلاين فوراً)
    if (
        url.includes('api.alquran.cloud/v1/page/') ||
        url.includes('quran.ksu.edu.sa/png_big/') ||
        url.includes('android.quran.com/data/')
    ) {
        event.respondWith(
            caches.open(QURAN_CACHE).then(async (cache) => {
                const cached = await cache.match(req);
                if (cached) return cached;
                try {
                    const res = await fetch(req);
                    if (res.ok) cache.put(req, res.clone());
                    return res;
                } catch (e) {
                    return cached || new Response('', { status: 503 });
                }
            })
        );
        return;
    }

    // 2. التنقل وفتح الصفحة الرئيسية (HTML) - يفتح أوفلاين لو النت مقفول
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    const copy = res.clone();
                    caches.open(APP_CACHE).then((cache) => cache.put('/index.html', copy));
                    return res;
                })
                .catch(async () => {
                    const cache = await caches.open(APP_CACHE);
                    return (await cache.match('/index.html')) || (await cache.match('/'));
                })
        );
        return;
    }

    // 3. باقي ملفات التطبيق الثابتة + خطوط جوجل
    if (req.method === 'GET' && (url.startsWith(self.location.origin) || url.includes('fonts.gstatic.com'))) {
        event.respondWith(
            caches.match(req).then((cached) => {
                if (cached) return cached;
                return fetch(req).then((res) => {
                    if (res.ok) {
                        const copy = res.clone();
                        caches.open(APP_CACHE).then((cache) => cache.put(req, copy));
                    }
                    return res;
                }).catch(() => cached || new Response('', { status: 503 }));
            })
        );
    }
});
