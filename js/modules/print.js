// 小怪獸售票機 V7.8.3.3 FIX80 | receipt dispatch and completion
// =========================================
// 小怪獸售票機 V5.6.3
// 列印模組
// =========================================
// =========================================
// 成功頁 DOM
// =========================================
var successItemsBox = document.getElementById("successItems");
var progressFill = document.getElementById("progressFill");
var progressText = document.getElementById("progressText");
var progressTextValue = document.getElementById("progressTextValue");
var printStatus = document.getElementById("printStatus");
var receiptReturnCountdown = document.getElementById("receiptReturnCountdown");
var receiptPrintAssist = document.getElementById("receiptPrintAssist");
var receiptPrintOrder = document.getElementById("receiptPrintOrder");
var successTitle = document.querySelector(".success-title");
var successItemsArea = document.querySelector(".success-items");
var activeReceiptProgressTimer = null;
var activeReceiptProgressFrame = null;
var activeReceiptPrintToken = 0;
var RECEIPT_PROGRESS_LIMIT = 94;
var RECEIPT_PROGRESS_RAMP_MS = 3600;
var RECEIPT_PRINT_SLOW_MS = 6000;
var RECEIPT_PRINT_WATCHDOG_MS = 30000;
// FIX50: keep an independent completion watchdog. showPage() may clear the
// visible countdown interval, but it must never strand a paid customer here.
var completedReceiptHomeTimer = null;

function setReceiptProgressText(value) {
    var text = String(value);
    if (progressTextValue) progressTextValue.textContent = text;
    else progressText.textContent = text;
    progressText.setAttribute("aria-label", text);
}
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
        receiptPreview = MonsterTicketValidation.receiptHtml(currentPrintOrder);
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
    clearInterval(activeReceiptProgressTimer);
    activeReceiptProgressTimer = null;
    if (activeReceiptProgressFrame !== null) {
        if (window.cancelAnimationFrame) {
            window.cancelAnimationFrame(activeReceiptProgressFrame);
        } else {
            clearTimeout(activeReceiptProgressFrame);
        }
        activeReceiptProgressFrame = null;
    }
    countdownNumber.innerHTML = "";
    if (receiptReturnCountdown) receiptReturnCountdown.hidden = true;
    if (receiptPrintAssist) receiptPrintAssist.hidden = true;
    printStatus.textContent = "正在準備列印收據…";
    printStatus.classList.remove("print-finish");
    printStatus.classList.remove("print-warning");
    progressFill.style.width = "0%";
    progressFill.style.transition = "none";
    progressFill.style.animation = "none";
    progressFill.style.webkitAnimation = "none";
    progressFill.style.transform = "scaleX(1)";
    progressFill.style.webkitTransform = "scaleX(1)";
    progressFill.classList.remove("receipt-progress-running");
    progressText.classList.remove("receipt-progress-text-running");
    progressFill.style.borderRadius = "";
    progressFill.style.background =
        "linear-gradient(90deg,#FFD54F,#FF9800)";
    setReceiptProgressText("0%");
    successTitle.style.display = "none";
    successItemsArea.style.display = "none";
    var recovery = document.getElementById("receiptPrintRecovery");
    if (recovery) recovery.classList.remove("show");
}
// =========================================
// 更新列印提示文字
// =========================================
function updatePrintMessage(percent) {
    if (percent < 30) {
        successTip.innerHTML =
            "👾 小怪獸正在準備您的票券...";
    }
    else if (percent < 90) {
        successTip.innerHTML =
            "🖨️ 正在列印票券...";
    }
    else if (percent < 100) {
        successTip.innerHTML =
            "✨ 即將完成...";
    }
}
// =========================================
// 實體收據進度
// =========================================
function calculateReceiptProgress(elapsedMs) {
    var elapsed = Math.max(0, Number(elapsedMs || 0));
    var ratio = Math.min(1, elapsed / RECEIPT_PROGRESS_RAMP_MS);
    // 收據機通常約 1 秒完成。使用快速漸進曲線先追上實體列印，
    // 但在控制器回覆 PRINTED 前最多只顯示 94%，避免誤報完成。
    var eased = 1 - Math.pow(1 - ratio, 3);
    return Math.min(
        RECEIPT_PROGRESS_LIMIT,
        Math.round(RECEIPT_PROGRESS_LIMIT * eased)
    );
}
function renderReceiptProgress(percent) {
    var value = Math.max(0, Math.min(RECEIPT_PROGRESS_LIMIT, Number(percent || 0)));
    progressFill.style.width = value + "%";
    setReceiptProgressText(value + "%");
    updatePrintMessage(value);
}

function scheduleReceiptProgressFrame(callback) {
    if (window.requestAnimationFrame) {
        return window.requestAnimationFrame(callback);
    }
    return setTimeout(callback, 16);
}

function stopReceiptProgressFrame() {
    if (activeReceiptProgressFrame === null) return;
    if (window.cancelAnimationFrame) {
        window.cancelAnimationFrame(activeReceiptProgressFrame);
    } else {
        clearTimeout(activeReceiptProgressFrame);
    }
    activeReceiptProgressFrame = null;
}

// 進度條用 CSS transition 保證平順移動；百分比文字用 animation frame 更新。
// 即使 Android WebView 將一般計時器降頻，也不會再只看到 0% 直接跳 94%。
function startSmoothReceiptProgress(startedAt, token) {
    var forcedLayout;
    stopReceiptProgressFrame();
    renderReceiptProgress(0);
    clearInterval(activeReceiptProgressTimer);
    activeReceiptProgressTimer = null;
    progressFill.classList.remove("receipt-progress-running");
    progressText.classList.remove("receipt-progress-text-running");
    progressFill.style.animation = "";
    progressFill.style.webkitAnimation = "";
    progressFill.style.transform = "";
    progressFill.style.webkitTransform = "";
    forcedLayout = progressFill.offsetWidth;
    if (forcedLayout < 0) progressFill.style.opacity = "1";
    progressFill.style.transition = "none";
    progressFill.classList.add("receipt-progress-running");
    progressText.classList.add("receipt-progress-text-running");

    // 舊版 Android WebView 偶爾不執行 requestAnimationFrame；
    // interval 與 CSS 合成層動畫並行，任一可用就會有連續可見進度。
    activeReceiptProgressTimer = setInterval(function () {
        if (token !== activeReceiptPrintToken) return;
        var value = calculateReceiptProgress(Date.now() - startedAt);
        setReceiptProgressText(value + "%");
        if (value >= RECEIPT_PROGRESS_LIMIT) {
            clearInterval(activeReceiptProgressTimer);
            activeReceiptProgressTimer = null;
        }
    }, 120);

    function tick() {
        var value;
        if (token !== activeReceiptPrintToken) {
            activeReceiptProgressFrame = null;
            return;
        }
        value = calculateReceiptProgress(Date.now() - startedAt);
        setReceiptProgressText(value + "%");
        updatePrintMessage(value);
        if (value < RECEIPT_PROGRESS_LIMIT) {
            activeReceiptProgressFrame = scheduleReceiptProgressFrame(tick);
        } else {
            activeReceiptProgressFrame = null;
        }
    }
    activeReceiptProgressFrame = scheduleReceiptProgressFrame(tick);
}

// =========================================
// 完成列印
// =========================================
function finishPrintAnimation(order, physicalPrinted) {
    if (receiptPrintAssist) receiptPrintAssist.hidden = true;
    clearInterval(activeReceiptProgressTimer);
    activeReceiptProgressTimer = null;
    stopReceiptProgressFrame();
    progressFill.classList.remove("receipt-progress-running");
    progressText.classList.remove("receipt-progress-text-running");
    progressFill.style.animation = "none";
    progressFill.style.webkitAnimation = "none";
    progressFill.style.transform = "scaleX(1)";
    progressFill.style.webkitTransform = "scaleX(1)";
    progressFill.style.width = "100%";
    progressFill.style.borderRadius = "40px";
    setReceiptProgressText("100%");
    printStatus.innerHTML =
        physicalPrinted ? "✅ 收據已列印完成" : "✅ 訂單已完成";
    successTip.innerHTML =
        "🎉 歡迎來到小怪獸放電所，祝您玩得開心！";
    printStatus.classList.add("print-finish");
    successTitle.style.display = "block";
    successItemsArea.style.display = "block";
    startReturnCountdown();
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
    clearInterval(activeReceiptProgressTimer);
    activeReceiptProgressTimer = null;
    stopReceiptProgressFrame();
    progressFill.classList.remove("receipt-progress-running");
    progressText.classList.remove("receipt-progress-text-running");
    progressFill.style.animation = "none";
    progressFill.style.webkitAnimation = "none";
    progressFill.style.transform = "scaleX(1)";
    progressFill.style.webkitTransform = "scaleX(1)";
    progressFill.style.width = "94%";
    progressFill.style.background = "#ef5350";
    setReceiptProgressText("需要處理");
    printStatus.innerHTML = "⚠️ 收據未確認列印";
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
    if (window.MonsterAuth && MonsterAuth.getCurrentUser && MonsterAuth.getCurrentUser()) {
        if (typeof openSalesHistory === "function") openSalesHistory();
        return;
    }
    showPage("adminLoginPage");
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

function receiptPrintWithWatchdog(order, options, onSlow, onTimeout) {
    var settled = false;
    return new Promise(function (resolve, reject) {
        var slowTimer = setTimeout(onSlow, RECEIPT_PRINT_SLOW_MS);
        var timer = setTimeout(function () {
            var error;
            if (settled) return;
            settled = true;
            clearTimeout(slowTimer);
            error = new Error("等待收據機回覆已逾時。請先核對原訂單與出紙口，再決定是否補印。");
            error.code = "RECEIPT_CONFIRM_TIMEOUT";
            reject(error);
            onTimeout(error);
        }, RECEIPT_PRINT_WATCHDOG_MS);
        Promise.resolve().then(function () {
            return MonsterReceiptPrinter.printOrder(order, options);
        }).then(function (result) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearTimeout(slowTimer);
            resolve(result);
        }, function (error) {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            clearTimeout(slowTimer);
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
// 啟動列印動畫
// =========================================
function startPrintAnimation() {
    resetPrintDisplay();
    var targetOrder = currentPrintOrder;
    var targetIsReprint = !!isReprint;
    var token = ++activeReceiptPrintToken;
    var timedOut = false;
    var hasPhysicalPrinter = window.MonsterReceiptPrinter &&
        typeof MonsterReceiptPrinter.printOrder === "function" &&
        MonsterReceiptPrinter.hasPairing();

    startSmoothReceiptProgress(Date.now(), token);

    if (!hasPhysicalPrinter) {
        if (targetOrder && (targetOrder.printAuthorizationId || targetOrder.linePayTransactionId)) {
            showReceiptPrintRecovery(new Error("實體收據機尚未連線，請通知員工核對原訂單"));
            return Promise.resolve(false);
        }
        return new Promise(function (resolve) {
            setTimeout(function () {
                if (token !== activeReceiptPrintToken) return resolve(false);
                clearInterval(activeReceiptProgressTimer);
                activeReceiptProgressTimer = null;
                finishPrintAnimation(targetOrder, false);
                resolve(false);
            }, 1800);
        });
    }

    if (receiptPrintOrder) receiptPrintOrder.textContent = targetOrder ? "訂單 " + targetOrder.orderNo : "";
    if (receiptPrintAssist) receiptPrintAssist.hidden = false;

    // 讓結帳先寫完交易狀態，送印不依賴 WebView 計時器或繪製影格。
    return Promise.resolve()
        .then(function () {
            if (token !== activeReceiptPrintToken) return false;
            printStatus.textContent = "正在等待收據機確認…";
            return receiptPrintWithWatchdog(targetOrder, { reprint: targetIsReprint }, function () {
                if (token !== activeReceiptPrintToken) return;
                stopReceiptProgressFrame();
                clearInterval(activeReceiptProgressTimer);
                activeReceiptProgressTimer = null;
                progressFill.classList.remove("receipt-progress-running");
                progressText.classList.remove("receipt-progress-text-running");
                progressFill.style.animation = "none";
                progressFill.style.webkitAnimation = "none";
                progressFill.style.width = RECEIPT_PROGRESS_LIMIT + "%";
                setReceiptProgressText("等待回覆");
                printStatus.textContent = "收據確認較慢，若已出紙可先取走";
            }, function (error) {
                timedOut = true;
                if (token === activeReceiptPrintToken) showReceiptPrintRecovery(error);
            });
        })
        .then(function (result) {
            if (token === activeReceiptPrintToken) finishPrintAnimation(targetOrder, true);
            return result;
        })
        .catch(function (error) {
            if (!timedOut && token === activeReceiptPrintToken) showReceiptPrintRecovery(error);
            return { ok: false, error: error };
        });
}

