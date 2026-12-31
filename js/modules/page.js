// V7.8.3.3 FIX25 | LINE Pay stale-state and password-input unlock
// FIX25 releases a pre-scan LINE Pay record after reload and reserves the
// scanner key listener for its visible overlay, never a login/input field.
// FIX24 gives browser Start, native Start, Admin, and every Home return one
// explicit route. A late startup/home callback cannot cover a page selected by
// the user, while a zero-cash boot recovery may continue safely in background.
// Preserved FIX21 contract: native ticket-back channel + Android home gate
// Preserved FIX20 contract: Android native home gate + background ticket warm-up
// Preserved FIX19 contract: WebView cache reset + boot recovery stays over home
// Preserved FIX18 contract: manual Start-only ticket entry + stable home routing
// Preserved FIX17 contract: background zero-cash recovery + ticket-image readiness gate
// Preserved FIX16 contract: home-first handshake with controller-startup retry safety
var activeKioskHomeRequest = null;
var activeKioskHomeRequestId = 0;
var activeTicketPageRequest = 0;
var trustedTicketPageRequest = 0;
var ticketEntryPermit = 0;
var homeStableSince = Date.now();
var nativeHomeReadyAt = 0;
var KIOSK_ROUTE_TRACE_KEY = "monsterKioskRouteTraceV1";
var lastTicketBackRequestAt = 0;

function nativeKioskBridge() {
    return window.MonsterNativeKiosk || null;
}

function notifyNativeHome(reason) {
    var bridge = nativeKioskBridge();
    if (!bridge || typeof bridge.showHome !== "function") return;
    try {
        bridge.showHome(String(reason || "web-home"));
    } catch (ignore) {}
}

function notifyNativeHomeRequested(reason) {
    var bridge = nativeKioskBridge();
    if (!bridge || typeof bridge.homeRequested !== "function") return false;
    try {
        bridge.homeRequested(String(reason || "web-home-request"));
        return true;
    } catch (ignore) {
        return false;
    }
}

function notifyNativeTicketBack(reason) {
    var bridge = nativeKioskBridge();
    if (!bridge || typeof bridge.ticketBackRequested !== "function") return false;
    try {
        bridge.ticketBackRequested(String(reason || "ticket-back"));
        return true;
    } catch (ignore) {
        return false;
    }
}

function notifyNativeTicketReady(source) {
    var bridge = nativeKioskBridge();
    if (!bridge || typeof bridge.ticketPageReady !== "function") return;
    try {
        bridge.ticketPageReady(String(source || "web"));
    } catch (ignore) {}
}

function notifyNativeStartBlocked(reason) {
    var bridge = nativeKioskBridge();
    if (!bridge || typeof bridge.startBlocked !== "function") return;
    try {
        bridge.startBlocked(String(reason || "blocked"));
    } catch (ignore) {}
}

function recordKioskRoute(type, detail) {
    var trace;
    try {
        trace = JSON.parse(localStorage.getItem(KIOSK_ROUTE_TRACE_KEY) || "[]");
        if (!Array.isArray(trace)) trace = [];
        trace.push({
            at: Date.now(),
            type: String(type || ""),
            detail: String(detail || "")
        });
        if (trace.length > 40) trace = trace.slice(trace.length - 40);
        localStorage.setItem(KIOSK_ROUTE_TRACE_KEY, JSON.stringify(trace));
    } catch (ignore) {}
}

function activePageId() {
    var pages;
    var activePage;
    var index;
    if (typeof document.querySelector === "function") {
        activePage = document.querySelector(".page.active");
    } else {
        pages = document.querySelectorAll(".page");
        for (index = 0; index < pages.length; index += 1) {
            if (pages[index].classList.contains("active")) {
                activePage = pages[index];
                break;
            }
        }
    }
    return activePage ? activePage.id : "";
}

function isHomePageActive() {
    return activePageId() === "homePage";
}

function markHomeStable(reason) {
    if (!isHomePageActive()) return;
    homeStableSince = Date.now();
    activeTicketPageRequest += 1;
    trustedTicketPageRequest = 0;
    ticketEntryPermit = 0;
    recordKioskRoute("HOME_STABLE", reason || "unknown");
}

function markNativeHomeReady(source) {
    nativeHomeReadyAt = Date.now();
    recordKioskRoute("NATIVE_HOME_READY", source || "kiosk");
    return true;
}

function isTrustedManualStart(event) {
    if (!event || event.isTrusted !== true) {
        recordKioskRoute("START_REJECTED", "untrusted");
        return false;
    }
    if (!isHomePageActive()) {
        recordKioskRoute("START_REJECTED", "home-not-active");
        return false;
    }
    return true;
}

function permitTicketPageForManualStart(requestId) {
    if (
        requestId !== activeTicketPageRequest ||
        requestId !== trustedTicketPageRequest ||
        !isHomePageActive()
    ) {
        return false;
    }
    ticketEntryPermit = requestId;
    return true;
}

function hasCashBridgeTransaction() {
    return !!(
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.hasBlockingTransaction === "function" &&
        window.MonsterCashBridge.hasBlockingTransaction()
    );
}

function hasLinePayBridgeTransaction() {
    return !!(
        window.MonsterLinePayScanner &&
        typeof window.MonsterLinePayScanner.hasBlockingTransaction === "function" &&
        window.MonsterLinePayScanner.hasBlockingTransaction()
    );
}

function hasBlockingCheckoutTransaction() {
    if (hasCashBridgeTransaction()) return true;
    if (hasLinePayBridgeTransaction()) return true;
    return typeof paymentInProgress !== "undefined" && !!paymentInProgress;
}

function isCheckoutStartBlocked() {
    if (hasLinePayBridgeTransaction()) return true;
    if (
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.blocksTicketBrowsing === "function"
    ) {
        return !!window.MonsterCashBridge.blocksTicketBrowsing();
    }
    if (
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.isStartBlocked === "function" &&
        window.MonsterCashBridge.isStartBlocked()
    ) {
        return true;
    }
    return typeof paymentInProgress !== "undefined" && !!paymentInProgress;
}

function shouldKeepHomeDuringBootRecovery() {
    return !!(
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.shouldKeepHomeDuringBootRecovery === "function" &&
        window.MonsterCashBridge.shouldKeepHomeDuringBootRecovery()
    );
}

function waitForTicketCatalogReady() {
    if (
        window.MonsterTicketCatalog &&
        typeof window.MonsterTicketCatalog.whenReady === "function"
    ) {
        return window.MonsterTicketCatalog.whenReady();
    }
    return Promise.resolve(true);
}

function clearStartButtonState() {
    var startButton = document.getElementById("startBtn");
    if (!startButton) return;
    startButton.style.pointerEvents = "";
    startButton.removeAttribute("aria-busy");
    startButton.removeAttribute("data-ticket-request");
}

function showHomeStartStatus(message) {
    var status = document.getElementById("homeStartStatus");
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
}

function notifyCheckoutStartBlocked() {
    showHomeStartStatus("上一筆交易仍在確認中，請由員工先核對原訂單。");
    notifyNativeStartBlocked("checkout");
    var cashBridge = window.MonsterCashBridge;
    if (cashBridge && typeof cashBridge.showPendingCheckout === "function") {
        setTimeout(function () { cashBridge.showPendingCheckout(); }, 0);
    }
}

function refreshCatalogAfterTicketEntry(requestId, source) {
    setTimeout(function () {
        if (requestId !== activeTicketPageRequest || activePageId() !== "ticketPage") return;
        var status = document.getElementById("ticketCatalogEntryStatus");
        if (status) status.hidden = true;
        // FIX78 的票券恢復放在切頁後執行，避免讀寫備份或重繪拖住首頁。
        try {
            if (window.MonsterTicketCloud && typeof window.MonsterTicketCloud.recoverCatalog === "function") {
                window.MonsterTicketCloud.recoverCatalog();
            } else if (typeof renderTicketCatalog === "function") {
                renderTicketCatalog();
            }
            Promise.resolve(waitForTicketCatalogReady()).catch(function () {
                recordKioskRoute("CATALOG_WARM_FAILED", source || "web");
            });
        } catch (error) {
            recordKioskRoute("CATALOG_REFRESH_FAILED", error && error.message || "catalog");
            if (status) status.hidden = false;
        }
    }, 50);
}

function cancelTicketEntryRequest(reason) {
    activeTicketPageRequest += 1;
    trustedTicketPageRequest = 0;
    ticketEntryPermit = 0;
    clearStartButtonState();
    recordKioskRoute("TICKET_REQUEST_CANCELLED", reason || "route-change");
}

function cancelPendingHomeRoute(reason) {
    activeKioskHomeRequestId += 1;
    activeKioskHomeRequest = null;
    recordKioskRoute("HOME_REQUEST_CANCELLED", reason || "new-destination");
}

function openTicketsNow(source) {
    var requestId;
    if (!isHomePageActive()) {
        recordKioskRoute("START_REJECTED", "home-not-active");
        notifyNativeStartBlocked("home-not-active");
        return "BLOCKED";
    }
    if (isCheckoutStartBlocked()) {
        recordKioskRoute("START_REJECTED", "checkout");
        notifyCheckoutStartBlocked();
        return "BLOCKED";
    }

    showHomeStartStatus("");
    cancelPendingHomeRoute("start");
    requestId = ++activeTicketPageRequest;
    trustedTicketPageRequest = requestId;
    if (!permitTicketPageForManualStart(requestId) || !showPage("ticketPage")) {
        cancelTicketEntryRequest("route-blocked");
        showHomeStartStatus("無法開啟票種頁，請通知員工。");
        notifyNativeStartBlocked("route");
        return "BLOCKED";
    }
    clearStartButtonState();
    notifyNativeTicketReady(source || "web");
    recordKioskRoute("TICKET_VISIBLE", source || "web");
    refreshCatalogAfterTicketEntry(requestId, source);
    try { if (typeof playClick === "function") playClick(); }
    catch (error) { recordKioskRoute("START_SOUND_FAILED", source || "web"); }
    return "TICKET_READY";
}

function releaseWebOnlyPaymentLock() {
    if (
        !hasCashBridgeTransaction() &&
        !hasLinePayBridgeTransaction() &&
        typeof paymentInProgress !== "undefined" &&
        paymentInProgress &&
        typeof resetPaymentLock === "function"
    ) {
        resetPaymentLock();
    }
}

function forceHomePageIfSafe() {
    var previousPage = activePageId();
    releaseWebOnlyPaymentLock();
    if (hasBlockingCheckoutTransaction()) return false;
    clearInterval(countdownTimer);
    document.querySelectorAll(".page").forEach(function (page) {
        page.classList.remove("active");
    });
    var homePage = document.getElementById("homePage");
    if (!homePage) return false;
    homePage.classList.add("active");
    if (previousPage !== "homePage") {
        markHomeStable("force-home");
    }
    resetIdleTimer();
    notifyNativeHome("force-home");
    return true;
}

function requestKioskHome(reason) {
    var requestId;
    var request;
    if (hasLinePayBridgeTransaction()) {
        return Promise.resolve(false);
    }
    if (activeKioskHomeRequest) return activeKioskHomeRequest;
    if (
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.requestHomeIfSafe === "function"
    ) {
        requestId = ++activeKioskHomeRequestId;
        request = window.MonsterCashBridge
            .requestHomeIfSafe({ source: reason || "kiosk" })
            .then(function (released) {
                if (requestId !== activeKioskHomeRequestId) return false;
                if (released) forceHomePageIfSafe();
                if (activeKioskHomeRequest === request) activeKioskHomeRequest = null;
                return !!released;
            }, function () {
                if (activeKioskHomeRequest === request) activeKioskHomeRequest = null;
                return false;
            });
        activeKioskHomeRequest = request;
        return activeKioskHomeRequest;
    }
    return Promise.resolve(forceHomePageIfSafe());
}

function returnToKioskHome(reason) {
    var routeReason = reason || "explicit-home";
    var acceptedCash = !!(
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.hasAcceptedPayment === "function" &&
        window.MonsterCashBridge.hasAcceptedPayment()
    );
    if (!acceptedCash && !hasLinePayBridgeTransaction()) {
        // Back/Logout must feel immediate. A zero-cash Controller cancellation
        // may continue safely behind the native Home panel.
        notifyNativeHomeRequested(routeReason);
    }
    cancelPendingHomeRoute("explicit-" + routeReason);
    return requestKioskHome(routeReason);
}

function showPage(pageId) {
    var previousPage = activePageId();
    if (pageId === "homePage" && previousPage === "successPage" &&
        hasBlockingCheckoutTransaction()) return false;
    clearInterval(countdownTimer);
    if (previousPage === "homePage" && pageId !== "homePage") {
        cancelPendingHomeRoute("route-" + pageId);
    }
    if (previousPage === "homePage" && pageId !== "ticketPage" && pageId !== "homePage") {
        cancelTicketEntryRequest("route-" + pageId);
    }
    if (pageId === "homePage") {
        // 上一筆失敗交易只留下網頁鎖定時，返回首頁必須能自動恢復。
        releaseWebOnlyPaymentLock();
    }
    // 收款、找零或列印授權尚未結束時，不允許閒置計時器把畫面送回首頁。
    if (
        pageId === "homePage" &&
        hasBlockingCheckoutTransaction() &&
        !shouldKeepHomeDuringBootRecovery()
    ) {
        if (
            window.MonsterCashBridge &&
            typeof window.MonsterCashBridge.getPurchasePage === "function"
        ) {
            pageId = window.MonsterCashBridge.getPurchasePage();
        } else {
            pageId = "ticketPage";
        }
    }
    var target = document.getElementById(pageId);
    if (!target) return false;
    // FIX18：首頁進入票種頁只能由本頁剛收到的真人「開始購票」點擊授權。
    // Controller 恢復、舊計時器、合成 click 與遮罩穿透事件都不能替客人開始購票。
    if (
        pageId === "ticketPage" &&
        previousPage === "homePage" &&
        !hasBlockingCheckoutTransaction()
    ) {
        if (!ticketEntryPermit || ticketEntryPermit !== trustedTicketPageRequest) {
            recordKioskRoute("TICKET_ENTRY_BLOCKED", "missing-manual-permit");
            resetIdleTimer();
            return false;
        }
        ticketEntryPermit = 0;
        trustedTicketPageRequest = 0;
        recordKioskRoute("TICKET_ENTRY_ALLOWED", "manual-start");
    }
    document.querySelectorAll(".page").forEach(function (page) {
        page.classList.remove("active");
    });
    target.classList.add("active");
    if (pageId === "adminHomePage" && typeof renderAdminDashboardIfVisible === "function") {
        setTimeout(renderAdminDashboardIfVisible, 0);
    }
    if (pageId === "homePage" && previousPage !== "homePage") {
        markHomeStable("show-page");
    }
    resetIdleTimer();
    if (pageId === "homePage") notifyNativeHome("show-page");
    return true;
}

function openTicketsFromNative(source) {
    var home;
    if (!isHomePageActive()) {
        releaseWebOnlyPaymentLock();
        if (hasBlockingCheckoutTransaction()) {
            recordKioskRoute("NATIVE_START_BLOCKED", "checkout");
            notifyCheckoutStartBlocked();
            return "BLOCKED";
        }
        document.querySelectorAll(".page").forEach(function (page) {
            page.classList.remove("active");
        });
        home = document.getElementById("homePage");
        if (!home) {
            recordKioskRoute("NATIVE_START_BLOCKED", "home-unavailable");
            notifyNativeStartBlocked("home-unavailable");
            return "BLOCKED";
        }
        home.classList.add("active");
        markHomeStable("native-entry-reset");
    }
    if (isCheckoutStartBlocked()) {
        recordKioskRoute("NATIVE_START_BLOCKED", "checkout");
        notifyCheckoutStartBlocked();
        return "BLOCKED";
    }
    recordKioskRoute("NATIVE_START_ACCEPTED", source || "kiosk124");
    return openTicketsNow(source || "kiosk124");
}

function openAdminFromNative(source) {
    cancelPendingHomeRoute("native-admin");
    cancelTicketEntryRequest("native-admin");
    recordKioskRoute("NATIVE_ADMIN_ACCEPTED", source || "kiosk124");
    if (!showPage("adminLoginPage")) return "BLOCKED";
    return "ADMIN_READY";
}

function resetIdleTimer() {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () {
        if (hasBlockingCheckoutTransaction()) {
            resetIdleTimer();
            return;
        }
        // 如果不是首頁就回首頁
        if (!document.getElementById("homePage").classList.contains("active")) {
            returnToKioskHome("idle-timeout");
        }
    }, systemData.homeTimeout * 1000);
}
document.addEventListener("click", resetIdleTimer);
document.addEventListener("touchstart", resetIdleTimer);
document
    .getElementById("startBtn")
    .addEventListener("click", function (event) {
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    if (!isTrustedManualStart(event)) return;
    openTicketsNow("browser-start");
});

function openAdminLoginFromHome(event) {
    if (event && typeof event.preventDefault === "function") event.preventDefault();
    cancelTicketEntryRequest("admin");
    var opened = showPage("adminLoginPage");
    try { if (typeof playClick === "function") playClick(); }
    catch (error) { recordKioskRoute("ADMIN_SOUND_FAILED", "web"); }
    return opened;
}
function handleTicketBack(event) {
    var now = Date.now();
    if (event && typeof event.preventDefault === "function") {
        event.preventDefault();
    }
    if (event && typeof event.stopImmediatePropagation === "function") {
        event.stopImmediatePropagation();
    }
    // Android 8.1 WebView can emit touchend and click for one tap. Keep one
    // request while still accepting either event if the other is swallowed.
    if (now - lastTicketBackRequestAt < 450) return;
    lastTicketBackRequestAt = now;
    playClick();
    recordKioskRoute("TICKET_BACK", event && event.type ? event.type : "unknown");
    // Kiosk 124 shows the native Home immediately. The web transaction release
    // continues below, so a zero-cash stale transaction cannot make Back look dead.
    notifyNativeTicketBack("ticket-page");
    requestKioskHome("ticket-back");
}

var ticketBackButton = document.getElementById("backBtn");
ticketBackButton.addEventListener("touchend", handleTicketBack, true);
ticketBackButton.addEventListener("click", handleTicketBack, true);

window.MonsterHomeGuard = {
    version: "fix25",
    forceHomeIfSafe: forceHomePageIfSafe,
    hasBlockingCheckout: hasBlockingCheckoutTransaction
};

window.MonsterKioskRouting = {
    version: "fix25",
    requestHome: requestKioskHome,
    returnHome: returnToKioskHome,
    markNativeHomeReady: markNativeHomeReady,
    openTicketsFromNative: openTicketsFromNative,
    openAdminFromNative: openAdminFromNative,
    isHome: function () {
        var home = document.getElementById("homePage");
        return !!(home && home.classList.contains("active"));
    },
    getTrace: function () {
        try {
            return JSON.parse(localStorage.getItem(KIOSK_ROUTE_TRACE_KEY) || "[]");
        } catch (ignore) {
            return [];
        }
    }
};
