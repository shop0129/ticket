// 小怪獸售票機 V7.8.3.3 FIX106 FIX77 Restore and Faster Entry
// Preserved FIX39 cache marker: fix39-linepay-device-identity
// Preserved FIX38 cache marker: fix38-staff-dashboard-date
// Preserved FIX37 cache marker: fix37-taipei-business-day
// Preserved FIX35 cache marker: 7833-fix35-clock-in-required-20261010-1
// Preserved FIX34 cache marker: 7833-fix34-single-order-delete-20261010-1
// Preserved FIX33 cache marker: 7833-fix33-attendance-admin-edit-20261010-1
// Preserved FIX32 cache marker: 7833-fix32-employee-attendance-20261010-1
// Preserved FIX31 cache marker: 7833-fix31-employee-cloud-sync-20261009-1
// Preserved FIX29A Controller115 Coin Reset Manager baseline.
// Preserved FIX27B cache marker: 7833-fix27b-consume-points-10-step-20260804-1-lite1
// Preserved FIX27A cache marker: 7833-fix27a-member-pin-20260803-1-lite1
// Preserved FIX26G Business Mode holiday save repair.
// Preserved FIX26F LINE Pay WebView overlay repair.
// Preserved FIX26F cache marker: 7833-fix26f-linepay-webview-overlay-20260731-1
// Preserved FIX26E cache marker: 7833-fix26e-linepay-button-activation-20260731-1
// Preserved FIX25 cache marker: 7833-fix25-linepay-input-unlock-20260731-1
// Preserved regression cache marker: 7833-fix15-kiosk-home-visible-print-20260729-1
// Preserved FIX20 cache marker: 7833-fix20-native-home-gate-20260730-1
// Preserved FIX19 cache marker: 7833-fix19-webview-clean-start-20260730-1
// Preserved FIX18 cache marker: 7833-fix18-manual-start-only-20260730-1
// Preserved FIX16 cache marker: 7833-fix16-home-first-no-freeze-20260729-1
// Preserved FIX15 cache marker: 7833-fix15-kiosk-home-visible-print-20260729-1
// Preserved base cache: 7833-fix14-startup-home-back-guard-20260729-1
// Regression marker: 7833-fix13-startup-cash-back-recovery-20260729-1
// 離線啟動與同源靜態資源快取；不攔截 Firebase 或其他外部 API。
"use strict";

var CACHE_PREFIX = "monster-ticket-pwa-";
// Preserved regression markers: 7833-fix47b-firebase-region-callable-20261022-1 / 7833-fix47d-direct-prepaid-fallback-20261023-1
// Preserved FIX47E cache marker: 7833-fix47e-receipt-pair-recovery-20261023-1
// Preserved test marker: fix47f-sticky-printer-recovery
var CACHE_NAME = CACHE_PREFIX + "7833-fix106-fix77-restore-and-entry-1";
var OFFLINE_PAGE = "./offline.html";
var CORE_ASSETS = [
    "./index.html",
    "./member.html",
    "./staff.html",
    "./lobby-display.html",
    "./play-display.html",
    "./offline.html",
    "./linepay-scanner-test.html",
    "./manifest.webmanifest",
    "./staff.webmanifest",
    "./display.webmanifest",
    "./css/admin-ui.css",
    "./css/cash-bridge.css",
    "./css/coin-manager.css",
    "./css/linepay-scanner.css",
    "./css/member-portal.css",
    "./css/receipt-printer.css",
    "./css/kiosk-attendance.css",
    "./css/home-theme-manager.css",
    "./css/display.css",
    "./css/pwa.css",
    "./css/staff.css",
    "./css/staff-enterprise.css",
    "./css/style.css",
    "./css/mobile-enterprise.css",
    "./images/btn-buy-default.png",
    "./images/category-early.png",
    "./images/category-activity.png",
    "./images/category-general.png",
    "./images/category-other.png",
    "./images/category-summer.png",
    "./images/home-bg.png",
    "./images/home-bg.webp",
    "./images/pwa/apple-touch-icon.png",
    "./images/pwa/icon-192.png",
    "./images/pwa/icon-512.png",
    "./images/pwa/icon-maskable-512.png",
    "./images/ticket-2h-green.png",
    "./images/ticket-2h-red.png",
    "./images/ticket-3h-green.png",
    "./images/ticket-3h-red.png",
    "./images/ticket-baby.png",
    "./images/ticket-bg.png",
    "./images/ticket-bg.webp",
    "./images/ticket-early.png",
    "./images/ticket-parent.png",
    "./images/ticket-powerbank.png",
    "./images/ticket-summer.png",
    "./images/ticket-token10.png",
    "./images/ticket-token25.png",
    "./js/cloud/auth.js",
    "./js/cloud/cloud-dashboard-sync.js",
    "./js/cloud/cloud-member-sync.js",
    "./js/cloud/cloud-order-lifecycle.js",
    "./js/cloud/cloud-order-sync.js",
    "./js/cloud/cloud-ticket-sync.js",
    "./js/cloud/firebase-config.js",
    "./js/cloud/firebase-connect.js",
    "./js/cloud/firebase-role-config.js",
    "./js/cloud/firebase-role-auth.js",
    "./js/cloud/firebase-employee-service.js",
    "./js/cloud/firebase-attendance-service.js",
    "./js/cloud/home-theme-manager.js",
    "./js/cloud/linepay-scanner.js",
    "./js/cloud/member-portal-admin.js",
    "./js/cloud/prepaid-print-queue.js",
    "./js/cloud/v71-migration.js",
    "./js/config/data.js",
    "./js/config/state.js",
    "./js/core/enterprise-core.js",
    "./js/core/enterprise-bridge.js",
    "./js/core/enterprise-guards.js",
    "./js/core/reward-engine.js",
    "./js/core/void-protection.js",
    "./js/core/ticket-data-sync-engine.js",
    "./js/core/ticket-status-engine.js",
    "./js/core/live-timer-engine.js",
    "./js/core/sale-rule-engine.js",
    "./js/display.js",
    "./js/hardware/cash-bridge.js",
    "./js/hardware/coin-manager.js",
    "./js/hardware/receipt-printer.js",
    "./js/modules/businessMode.js",
    "./js/modules/cart.js",
    "./js/modules/dashboard.js",
    "./js/modules/dataManager.js",
    "./js/modules/detail.js",
    "./js/modules/employeeManager.js",
    "./js/modules/hardwareTest.js",
    "./js/modules/history.js",
    "./js/modules/imageManager.js",
    "./js/modules/kioskAttendance.js",
    "./js/modules/member.js",
    "./js/modules/consumePoints.js",
    "./js/modules/operation.js",
    "./js/modules/page.js",
    "./js/modules/payment.js",
    "./js/modules/print.js",
    "./js/modules/roleManager.js",
    "./js/modules/stats.js",
    "./js/modules/systemSetting.js",
    "./js/modules/ticketCatalog.js",
    "./js/modules/ticketManager.js",
    "./js/pwa/pwa-manager.js",
    "./js/script.js",
    "./js/member-portal.js",
    "./js/staff/order-center.js",
    "./js/staff/order-tools.js",
    "./js/staff/staff-app.js",
    "./js/staff/attendance.js",
    "./js/staff/attendance-gate.js",
    "./js/staff/staff-config.js",
    "./js/staff/enterprise-manager.js",
    "./js/staff/consume-points-manager.js",
    "./js/utils/helper.js",
    "./js/utils/legacy-polyfills.js",
    "./js/utils/sound.js",
    "./js/utils/storage.js",
    "./sounds/click.wav",
    "./sounds/success.wav",
    "./js/vendor-qrcode.js",
    "./js/modules/ticketValidation.js",
    "./js/staff/ticket-validator.js"
];

var INSTALL_BATCH_SIZE = 4;
var CHECKOUT_ASSET_VERSION = "fix106";
var CHECKOUT_ASSETS = [
    "./css/style.css",
    "./js/cloud/cloud-member-sync.js",
    "./js/cloud/cloud-order-lifecycle.js",
    "./js/cloud/cloud-order-sync.js",
    "./js/cloud/cloud-ticket-sync.js",
    "./js/cloud/firebase-connect.js",
    "./js/cloud/linepay-scanner.js",
    "./js/core/enterprise-core.js",
    "./js/core/sale-rule-engine.js",
    "./js/display.js",
    "./js/hardware/cash-bridge.js",
    "./js/hardware/receipt-printer.js",
    "./js/modules/consumePoints.js",
    "./js/modules/dashboard.js",
    "./js/modules/hardwareTest.js",
    "./js/modules/history.js",
    "./js/modules/page.js",
    "./js/modules/payment.js",
    "./js/modules/print.js",
    "./js/modules/ticketCatalog.js",
    "./js/script.js",
    "./js/staff/order-center.js",
    "./js/utils/storage.js"
];

function cacheCoreAsset(cache, asset) {
    var url = CHECKOUT_ASSETS.indexOf(asset) >= 0
        ? asset + "?v=" + CHECKOUT_ASSET_VERSION : asset;
    return cache.add(new Request(url, { cache: "reload" })).catch(function (error) {
        console.warn("[MonsterPWA] 快取失敗", asset, error);
        return null;
    });
}

function cacheCoreAssetsInBatches(cache, offset) {
    var start = offset || 0;
    var batch;

    if (start >= CORE_ASSETS.length) {
        return Promise.resolve();
    }

    batch = CORE_ASSETS.slice(start, start + INSTALL_BATCH_SIZE);
    return Promise.all(batch.map(function (asset) {
        return cacheCoreAsset(cache, asset);
    })).then(function () {
        return cacheCoreAssetsInBatches(cache, start + INSTALL_BATCH_SIZE);
    });
}

self.addEventListener("install", function (event) {
    event.waitUntil(
        caches.open(CACHE_NAME).then(function (cache) {
            // RK3288 / Android 8.1: limit concurrent downloads so the old
            // WebView is not flooded by more than one hundred cache requests.
            return cacheCoreAssetsInBatches(cache, 0);
        }).then(function () {
            return self.skipWaiting();
        })
    );
});

self.addEventListener("activate", function (event) {
    event.waitUntil(
        caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (key) {
                if (key.indexOf(CACHE_PREFIX) === 0 && key !== CACHE_NAME && key !== "monster-ticket-pwa-74-enterprise-7627-ticket-admission-pickup-order-20260719-1") {
                    return caches.delete(key);
                }
                return null;
            }));
        }).then(function () {
            return self.clients.claim();
        })
    );
});

function fetchWithTimeout(request, timeoutMs) {
    return new Promise(function (resolve, reject) {
        var finished = false;
        var timer = setTimeout(function () {
            if (!finished) {
                finished = true;
                reject(new Error("network-timeout"));
            }
        }, timeoutMs);

        fetch(request).then(function (response) {
            if (finished) {
                return;
            }
            finished = true;
            clearTimeout(timer);
            resolve(response);
        }).catch(function (error) {
            if (finished) {
                return;
            }
            finished = true;
            clearTimeout(timer);
            reject(error);
        });
    });
}

function networkFirstNavigation(request) {
    return caches.open(CACHE_NAME).then(function (cache) {
        return fetchWithTimeout(request, 4500).then(function (response) {
            if (response && response.ok) {
                cache.put(request, response.clone()).catch(function () {});
            }
            return response;
        }).catch(function () {
            return cache.match(request, { ignoreSearch: true }).then(function (cached) {
                return cached || cache.match(OFFLINE_PAGE);
            });
        });
    });
}

function networkFirstCodeAsset(request, exactVersion) {
    var networkRequest = exactVersion ? new Request(request, { cache: "reload" }) : request;
    return caches.open(CACHE_NAME).then(function (cache) {
        return fetchWithTimeout(networkRequest, 3500).then(function (response) {
            if (response && response.ok && response.type === "basic") {
                cache.put(request, response.clone()).catch(function () {});
            }
            return response;
        }).catch(function () {
            return cache.match(request, { ignoreSearch: !exactVersion }).then(function (cached) {
                return cached || Response.error();
            });
        });
    });
}

function isNativeKioskCodeRequest(request, url) {
    if (!request.referrer || !url.searchParams.has("v") ||
        !/\.(?:js|css)$/i.test(url.pathname)) return false;

    var kioskPage = new URL(request.referrer);
    return kioskPage.origin === url.origin && kioskPage.searchParams.has("kiosk");
}

function kioskCodeFromCache(request, exactVersion) {
    return caches.open(CACHE_NAME).then(function (cache) {
        // Use the exact revision previously loaded on this kiosk. A cache miss
        // still fetches the requested file and preserves the offline fallback.
        return cache.match(request).then(function (cached) {
            return cached || networkFirstCodeAsset(request, exactVersion);
        });
    });
}

function isCodeAsset(url) {
    return /\.(?:js|css|html|webmanifest)$/i.test(url.pathname);
}

function staleWhileRevalidate(event) {
    var request = event.request;
    var cachePromise = caches.open(CACHE_NAME);
    var network = cachePromise.then(function (cache) {
        return fetch(request).then(function (response) {
                if (response && response.ok && response.type === "basic") {
                    cache.put(request, response.clone()).catch(function () {});
                }
                return response;
            }).catch(function () {
                return null;
            });
    });

    event.waitUntil(network.then(function () {}).catch(function () {}));
    return cachePromise.then(function (cache) {
        return cache.match(request, { ignoreSearch: true });
    }).then(function (cached) {
            if (cached) {
                return cached;
            }
            return network.then(function (response) {
                return response || Response.error();
            });
    });
}

self.addEventListener("fetch", function (event) {
    var request = event.request;
    var url;

    if (request.method !== "GET") {
        return;
    }

    url = new URL(request.url);
    if (url.origin !== self.location.origin) {
        return;
    }

    if (request.mode === "navigate") {
        event.respondWith(networkFirstNavigation(request));
        return;
    }

    // 程式與樣式連線時優先抓最新版，避免部署後仍執行舊同步邏輯。
    if (isCodeAsset(url)) {
        var exactVersion = CHECKOUT_ASSETS.some(function (asset) {
            return new URL(asset, self.registration.scope).pathname === url.pathname;
        });
        event.respondWith(isNativeKioskCodeRequest(request, url)
            ? kioskCodeFromCache(request, exactVersion)
            : networkFirstCodeAsset(request, exactVersion));
        return;
    }

    event.respondWith(staleWhileRevalidate(event));
});

self.addEventListener("message", function (event) {
    var data = event.data || {};
    if (data.type === "SKIP_WAITING") {
        self.skipWaiting();
    }
    if (data.type === "GET_VERSION" && event.source) {
        event.source.postMessage({ type: "PWA_VERSION", version: CACHE_NAME });
    }
});





