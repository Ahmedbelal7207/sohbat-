const APP_CACHE = 'sohbat-quran-app-v6';
const QURAN_CACHE = 'sohbat-quran-pages-v1';

const APP_SHELL = [
    './',
    './index.html',
    './manifest.json',
    './icon.svg',
    './quran-604.json'
];

self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(APP_CACHE).then(async (cache) => {
            await Promise.all(
                APP_SHELL.map(async (asset) => {
                    try {
                        const res = await fetch(asset, { cache: 'no-cache' });
                        if (res.ok) await cache.put(asset, res);
                    } catch (_) {
                        // لا تسقط التثبيت بالكامل بسبب ملف واحد
                    }
                })
            );
        })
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

    // 1. نصوص وصور المصحف (Cache First)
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
                } catch (_) {
                    return cached || new Response('', { status: 503 });
                }
            })
        );
        return;
    }

    // 2. التنقل وفتح الصفحة الرئيسية (HTML)
    if (req.mode === 'navigate') {
        event.respondWith(
            fetch(req)
                .then((res) => {
                    if (res.ok) {
                        const copy = res.clone();
                        caches.open(APP_CACHE).then((cache) => cache.put('./index.html', copy));
                    }
                    return res;
                })
                .catch(async () => {
                    const cache = await caches.open(APP_CACHE);
                    return (
                        (await cache.match(req)) ||
                        (await cache.match('./index.html')) ||
                        (await cache.match('./')) ||
                        new Response('غير متصل بالإنترنت', {
                            status: 503,
                            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
                        })
                    );
                })
        );
        return;
    }

    // 3. باقي ملفات التطبيق الثابتة + خطوط جوجل
    if (
        req.method === 'GET' &&
        (url.startsWith(self.location.origin) ||
            url.includes('fonts.gstatic.com') ||
            url.includes('fonts.googleapis.com'))
    ) {
        event.respondWith(
            caches.match(req).then(async (cached) => {
                if (cached) return cached;
                try {
                    const res = await fetch(req);
                    if (res.ok) {
                        const copy = res.clone();
                        caches.open(APP_CACHE).then((cache) => cache.put(req, copy));
                    }
                    return res;
                } catch (_) {
                    return new Response('', { status: 503 });
                }
            })
        );
    }
});
