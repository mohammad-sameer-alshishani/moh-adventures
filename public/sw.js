// The site is for looking only now, and adding is done from the Android app. This removes the helper that older visits left behind.
addEventListener('install', () => skipWaiting());
addEventListener('activate', e => e.waitUntil(registration.unregister()));
