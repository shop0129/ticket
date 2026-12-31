// 小怪獸售票機 V7.8.3.3 FIX88 | receipt status
// =========================================
// 小怪獸售票機 V5.6.3
// 列印模組
// =========================================
// =========================================
// 成功頁 DOM
// =========================================
var successItemsBox = document.getElementById("successItems");
var printStatus = document.getElementById("printStatus");
var receiptReturnCountdown = document.getElementById("receiptReturnCountdown");
var receiptPrintAssist = document.getElementById("receiptPrintAssist");
var receiptPrintOrder = document.getElementById("receiptPrintOrder");
var successTitle = document.querySelector(".success-title");
var successItemsArea = document.querySelector(".success-items");
var activeReceiptPrintToken = 0;
var activeReceiptOrder = null;
var RECEIPT_PRINT_SLOW_MS = 6000;
var RECEIPT_PRINT_WATCHDOG_MS = 30000;
var ORIGINAL_RECEIPT_PRINT_WATCHDOG_MS = 305000;
// FIX50: keep an independent completion watchdog. showPage() may clear the
// visible countdown interval, but it must never strand a paid customer here.
var completedReceiptHomeTimer = null;

// =========================================
// 成功頁領取項目
// =========================================
function updateSuccessItems() {
    if (!successItemsBox)
        return;
    if (!currentPrintOrder) {
        successItemsBox.innerHTML =
            "<div class='success-items-content'>沒有可列印資料</div>";
        return;
    }
    var totalToken = 0;
    var greenToy = 0;
    var redToy = 0;
    var band = 0;
    var powerbank = 0;
    var items = currentPrintOrder.items || [];
    items.forEach(function (item) {
        if (!item)
            return;
        var ticket = item;
        // 一般票附贈代幣
        totalToken += window.MonsterTicketDataSync ? MonsterTicketDataSync.tokenOf(ticket) : Number(ticket.token || 0);
        // 入場手環
        if (ticket.reward &&
            ticket.reward.includes("band")) {
            band++;
        }
        // 玩具
        if (ticket.toy === "green") {
            greenToy++;
        }
        if (ticket.toy === "red") {
            redToy++;
        }
        // 行動電源
        if (item.id === "powerbank") {
            powerbank++;
        }
    });
    var html = "";
    if (band) {
        html +=
            "<div>\uD83C\uDFAB \u5165\u5834\u624B\u74B0 \u00D7 ".concat(band, "</div>");
    }
    if (totalToken) {
        html +=
            "<div>\uD83E\uDE99 \u904A\u6232\u4EE3\u5E63 \u00D7 ".concat(totalToken, " \u679A</div>");
    }
    if (greenToy) {
        html +=
            "<div>\uD83C\uDF81 \u7DA0\u6A19\u73A9\u5177 \u00D7 ".concat(greenToy, "</div>");
    }
    if (redToy) {
        html +=
            "<div>\uD83C\uDF81 \u7D05\u6A19\u73A9\u5177 \u00D7 ".concat(redToy, "</div>");
    }
    if (powerbank) {
        html +=
            "<div>\uD83D\uDD0B \u884C\u52D5\u96FB\u6E90 \u00D7 ".concat(powerbank, "</div>");
    }
    if (window.MonsterRewardEngine) html += MonsterRewardEngine.renderHtml(items);
    if (html === "") {
        html =
            "<div>無需領取物品</div>";
    }
    var receiptPreview = "";
    if (window.MonsterTicketValidation) {
        try { receiptPreview = MonsterTicketValidation.receiptHtml(currentPrintOrder); }
        catch (error) { console.warn("[MonsterPrint] receipt preview failed:", error); }
    }
    successItemsBox.innerHTML =
        "<div class=\"success-items-content\">\n        ".concat(html, "\n    </div>") + receiptPreview;
}
// =========================================
// 重設列印畫面
// =========================================
function resetPrintDisplay() {
    clearInterval(countdownTimer);
    clearTimeout(completedReceiptHomeTimer);
    completedReceiptHomeTimer = null;
    countdownNumber.innerHTML = "";
    if (receiptReturnCountdown) receiptReturnCountdown.hidden = true;
    if (receiptPrintAssist) receiptPrintAssist.hidden = true;
    printStatus.textContent = "單據列印中";
    successTip.textContent = "";
    printStatus.classList.remove("print-finish");
    printStatus.classList.remove("print-warning");
    successTitle.style.display = "none";
    successItemsArea.style.display = "none";
    var recovery = document.getElementById("receiptPrintRecovery");
    if (recovery) recovery.classList.remove("show");
}
function finishPrintAnimation(order, physicalPrinted) {
    try {
        if (receiptPrintAssist) receiptPrintAssist.hidden = true;
        var recovery = document.getElementById("receiptPrintRecovery");
        if (recovery) recovery.classList.remove("show");
        printStatus.classList.remove("print-warning");
        printStatus.textContent =
            physicalPrinted ? "單據列印完成，請領取單據" : "訂單已完成";
        successTip.textContent = "歡迎來到小怪獸放電所，祝您玩得開心！";
        printStatus.classList.add("print-finish");
        successTitle.style.display = "block";
        successItemsArea.style.display = "block";
        startReturnCountdown();
    } catch (error) {
        console.warn("[MonsterPrint] receipt completion display failed:", error);
    }
    if (physicalPrinted &&
        window.MonsterCashBridge &&
        typeof window.MonsterCashBridge.onTicketAnimationFinished === "function") {
        try {
            window.MonsterCashBridge.onTicketAnimationFinished(order || currentPrintOrder);
        } catch (bridgeError) {
            console.error("[MonsterPrint] cash acknowledgement failed:", bridgeError);
        }
    }
    try {
        playSuccess();
    } catch (soundError) {
        console.warn("[MonsterPrint] success sound failed:", soundError);
    }
}

function showReceiptPrintRecovery(error) {
    if (receiptPrintOrder) receiptPrintOrder.textContent =
        currentPrintOrder && currentPrintOrder.orderNo ? "訂單 " + currentPrintOrder.orderNo : "";
    if (receiptPrintAssist) receiptPrintAssist.hidden = false;
    printStatus.textContent = "單據未確認列印，請員工協助";
    printStatus.classList.add("print-warning");
    successTip.innerHTML = "付款與訂單資料已保留，為避免重複出紙，系統不會自行重印。";
    successTitle.style.display = "block";
    successItemsArea.style.display = "block";
    var recovery = document.getElementById("receiptPrintRecovery");
    var message = document.getElementById("receiptPrintRecoveryMessage");
    if (message) {
        message.textContent = (error && error.message)
            ? error.message
            : "請先核對出紙口與原訂單，再決定是否補印。";
    }
    if (recovery) recovery.classList.add("show");
    countdownNumber.innerHTML = "";
}

function openReceiptPrintRecovery() {
    if (currentPrintOrder && window.MonsterCashBridge &&
        typeof MonsterCashBridge.requestManagerRecovery === "function" &&
        MonsterCashBridge.requestManagerRecovery(currentPrintOrder.orderNo)) return;
    if (window.MonsterAuth && MonsterAuth.getCurrentUser && MonsterAuth.getCurrentUser()) {
        if (typeof openSalesHistory === "function") openSalesHistory();
        return;
    }
    showPage("adminLoginPage");
}

function isReceiptPrintInProgress(orderNo, authorizationId) {
    return !!(activeReceiptOrder && activeReceiptOrder.orderNo === orderNo &&
        activeReceiptOrder.printAuthorizationId === authorizationId);
}
// =========================================
// 列印完成倒數
// =========================================
function finishCompletedOrderAndReturn() {
    var successPage = document.getElementById("successPage");
    var homePage = document.getElementById("homePage");
    var index;

    clearInterval(countdownTimer);
    clearTimeout(completedReceiptHomeTimer);
    completedReceiptHomeTimer = null;

    // A different page was deliberately opened; do not pull it back to Home.
    if (!successPage || !successPage.classList.contains("active")) return false;

    if (isReprint) {
        isReprint = false;
        if (typeof paymentInProgress !== "undefined") paymentInProgress = false;
        try {
            if (typeof setPaymentButtonsDisabled === "function") {
                setPaymentButtonsDisabled(false);
            }
            if (typeof resetCurrentMemberSelection === "function") {
                resetCurrentMemberSelection();
            }
        } catch (reprintCleanupError) {}
        cart = [];
        try {
            if (typeof updateCartPanel === "function") updateCartPanel();
        } catch (reprintCartError) {}
        if (paymentArea) paymentArea.style.display = "none";
        if (checkoutBtn) checkoutBtn.style.display = "block";
        index = salesHistory.findIndex(function (order) {
            return order.orderNo === currentPrintOrder.orderNo;
        });
        openOrderDetail(index);
        return true;
    }

    // The order is saved and the receipt completion screen is already visible.
    // Route directly so an ACK retry cannot leave the customer on this screen.
    document.querySelectorAll(".page").forEach(function (page) {
        page.classList.remove("active");
    });
    if (!homePage) return false;
    homePage.classList.add("active");

    // 畫面先回首頁，下方清理某個附加模組失敗時也不會再把
    // 客人卡在 100% 付款成功頁。
    countdownNumber.innerHTML = "";
    if (typeof paymentInProgress !== "undefined") paymentInProgress = false;
    try {
        if (typeof setPaymentButtonsDisabled === "function") {
            setPaymentButtonsDisabled(false);
        } else {
            if (linePayBtn) linePayBtn.disabled = false;
            if (cashBtn) cashBtn.disabled = false;
        }
    } catch (buttonError) {}
    try {
        if (typeof resetCurrentMemberSelection === "function") {
            resetCurrentMemberSelection();
        }
    } catch (memberError) {}
    cart = [];
    try {
        if (typeof updateCartPanel === "function") updateCartPanel();
    } catch (cartError) {}
    if (paymentArea) paymentArea.style.display = "none";
    if (checkoutBtn) checkoutBtn.style.display = "block";
    if (typeof markHomeStable === "function") {
        markHomeStable("receipt-complete-fix50");
    }
    if (typeof resetIdleTimer === "function") resetIdleTimer();
    if (typeof notifyNativeHome === "function") {
        notifyNativeHome("receipt-complete-fix50");
    } else if (
        window.MonsterNativeKiosk &&
        typeof window.MonsterNativeKiosk.showHome === "function"
    ) {
        try { window.MonsterNativeKiosk.showHome("receipt-complete-fix50"); }
        catch (ignore) {}
    }
    return true;
}

function receiptPrintWithWatchdog(order, options, onSlow, onDelayed) {
    var settled = false;
    return new Promise(function (resolve, reject) {
        var slowTimer = setTimeout(onSlow, RECEIPT_PRINT_SLOW_MS);
        var delayedTimer = options.reprint ? null : setTimeout(onDelayed, RECEIPT_PRINT_WATCHDOG_MS);
        var timer = setTimeout(function () {
            var error;
            if (settled) return;
            settled = true;
            clearTimeout(slowTimer);
            clearTimeout(delayedTimer);
            error = new Error("等待收據機回覆已逾時。請先核對原訂單與出紙口，再決定是否補印。");
            error.code = "RECEIPT_CONFIRM_TIMEOUT";
            reject(error);
        }, options.reprint ? RECEIPT_PRINT_WATCHDOG_MS : ORIGINAL_RECEIPT_PRINT_WATCHDOG_MS);
        var request;
        try { request = MonsterReceiptPrinter.printOrder(order, options); }
        catch (error) {
            clearTimeout(timer);
            clearTimeout(slowTimer);
            clearTimeout(delayedTimer);
            reject(error);
            return;
        }
        Promise.resolve(request).then(function (result) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearTimeout(slowTimer);
            clearTimeout(delayedTimer);
            resolve(result);
        }, function (error) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearTimeout(slowTimer);
            clearTimeout(delayedTimer);
            reject(error);
        });
    });
}

function startReturnCountdown() {
    var configured = Number(systemData && systemData.printDelay);
    var sec = isFinite(configured) && configured > 0
        ? Math.max(1, Math.round(configured))
        : 3;
    var deadline = Date.now() + sec * 1000;

    clearInterval(countdownTimer);
    clearTimeout(completedReceiptHomeTimer);
    countdownNumber.innerHTML = sec;
    if (receiptReturnCountdown) receiptReturnCountdown.hidden = false;

    // Independent watchdog: unlike countdownTimer, general page routing does
    // not clear this timer. It is intentionally slightly later than the label.
    completedReceiptHomeTimer = setTimeout(function () {
        finishCompletedOrderAndReturn();
    }, sec * 1000 + 700);

    countdownTimer = setInterval(function () {
        var remaining = Math.max(
            0,
            Math.ceil((deadline - Date.now()) / 1000)
        );
        if (remaining > 0) {
            countdownNumber.innerHTML = remaining;
            return;
        }
        finishCompletedOrderAndReturn();
    }, 250);
}
// =========================================
// 啟動列印
// =========================================
function startPrintAnimation() {
    var targetOrder = currentPrintOrder;
    var targetIsReprint = !!isReprint;
    var token = ++activeReceiptPrintToken;
    activeReceiptOrder = targetOrder;

    var completion;
    var physicalPrinterReady = false;
    try {
        if (!window.MonsterReceiptPrinter ||
            typeof MonsterReceiptPrinter.printOrder !== "function" ||
            !MonsterReceiptPrinter.hasPairing()) {
            if (targetIsReprint || (targetOrder && (targetOrder.printAuthorizationId || targetOrder.linePayTransactionId))) {
                throw new Error("實體收據機尚未連線，請通知員工核對原訂單");
            }
            completion = Promise.resolve(false);
        } else {
            physicalPrinterReady = true;
            completion = receiptPrintWithWatchdog(targetOrder, { reprint: targetIsReprint }, function () {
                if (token !== activeReceiptPrintToken) return;
                printStatus.textContent = "正在確認列印結果。若已出紙，請先領取單據";
            }, function () {
                if (token !== activeReceiptPrintToken) return;
                printStatus.textContent = "收據確認較久，請員工協助";
                successTip.textContent = "付款已保留，系統仍在查詢原單。若已出紙，可先領取。";
            });
        }
    } catch (error) { completion = Promise.reject(error); }

    try {
        resetPrintDisplay();
        if (receiptPrintOrder) receiptPrintOrder.textContent = targetOrder ? "訂單 " + targetOrder.orderNo : "";
        if (receiptPrintAssist && physicalPrinterReady) receiptPrintAssist.hidden = false;
    } catch (error) {
        console.warn("[MonsterPrint] receipt display initialization failed:", error);
    }

    return completion.then(function (result) {
        if (token === activeReceiptPrintToken) finishPrintAnimation(targetOrder, physicalPrinterReady);
        return result;
    }, function (error) {
        try {
            if (token === activeReceiptPrintToken) showReceiptPrintRecovery(error);
        } catch (displayError) {
            console.error("[MonsterPrint] unable to render receipt error:", displayError, error);
        }
        return { ok: false, error: error };
    }).then(function (result) {
        if (token === activeReceiptPrintToken) activeReceiptOrder = null;
        return result;
    });
}
