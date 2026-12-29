// 小怪獸售票機 V7.8.3.3 FIX79｜0 元活動票完成流程保護
// LINE Pay Offline API 掃碼＋本機硬體現金授權共用交易核心
// Android WebView 61 相容（ES5）
var countdownNumber = document.getElementById("countdownNumber");
var successTip = document.getElementById("successTip");
var linePayBtn = document.getElementById("linePayBtn");
var cashBtn = document.getElementById("cashBtn");
var paymentInProgress = false;

function clonePaymentValue(value) {
    return JSON.parse(JSON.stringify(value === undefined ? null : value));
}

function setPaymentButtonsDisabled(disabled) {
    [
        linePayBtn,
        cashBtn,
        document.getElementById("cartLineBtn"),
        document.getElementById("cartCashBtn")
    ].filter(Boolean).forEach(function (button) {
        button.disabled = !!disabled;
    });
}

function resetPaymentLock() {
    if (window.MonsterCashBridge && window.MonsterCashBridge.hasBlockingTransaction()) {
        return;
    }
    if (window.MonsterLinePayScanner && window.MonsterLinePayScanner.hasBlockingTransaction()) {
        return;
    }
    paymentInProgress = false;
    setPaymentButtonsDisabled(false);
    if (typeof applyPaymentSetting === "function") {
        applyPaymentSetting();
    }
}

function paymentTicketSnapshot(id, source) {
    var live = ticketData[id] || source || {};
    // V7.7+ snapshot 會保留 timeMode、playHours、playMinutes、fixedExitTime 等票券規則。
    if (window.MonsterTicketDataSync) {
        return MonsterTicketDataSync.snapshot(id, live);
    }
    return Object.assign({ id: id }, clonePaymentValue(source || live));
}

function currentPaymentItems() {
    if (cart.length > 0) {
        return cart.map(function (item) {
            return paymentTicketSnapshot(item.id, item);
        });
    }
    if (selectedTicket && ticketData[selectedTicket]) {
        return [paymentTicketSnapshot(selectedTicket, ticketData[selectedTicket])];
    }
    return [];
}

function isZeroPriceOrder(context) {
    return !!(
        context &&
        Array.isArray(context.items) &&
        context.items.length > 0 &&
        Number(context.originalAmount) === 0 &&
        Number(context.amount) === 0
    );
}

function isCurrentCheckoutFree() {
    var items = currentPaymentItems();
    if (!items.length) return false;
    return items.every(function (item) {
        var price = Number(item && item.price);
        return isFinite(price) && price === 0;
    });
}

function validatePaymentItems(items) {
    if (!items.length) {
        throw new Error("請先選擇票券");
    }
    items.forEach(function (item) {
        var ticket = ticketData[item.id] || item;
        var sale = window.MonsterSaleRule
            ? MonsterSaleRule.evaluate(item.id, ticket)
            : { available: true };
        if (!sale.available) {
            if (typeof renderTicketCatalog === "function") renderTicketCatalog();
            throw new Error("「" + ((ticket && ticket.title) || "票券") + "」" + (sale.label || "目前無法購買"));
        }
        if (ticket.prepaidBundleEnabled === true) {
            if (!window.currentMember || !currentMember.id) {
                throw new Error("購買預存入場套票前，請先搜尋並選擇會員");
            }
            if (!ticket.prepaidTargetTicketId || !ticketData[ticket.prepaidTargetTicketId]) {
                throw new Error("「" + (ticket.title || "預存套票") + "」尚未設定預存使用票券，請由店長先完成設定");
            }
            if (Number(ticket.prepaidStoredCount || 0) < 1) {
                throw new Error("預存套票的剩餘次數設定不正確");
            }
        }
    });
}

function currentPointUse() {
    var value = window.ConsumePoints
        ? ConsumePoints.current()
        : { points: 0, discount: 0 };
    return {
        points: Math.max(0, Number(value && value.points || 0)),
        discount: Math.max(0, Number(value && value.discount || 0))
    };
}

function validatePointUse(pointUse, originalAmount) {
    var points = Number(pointUse && pointUse.points || 0);
    var discount = Number(pointUse && pointUse.discount || 0);
    if (points === 0 && discount === 0) return;
    if (!isFinite(points) || Math.floor(points) !== points || points < 10 || points % 10 !== 0) {
        throw new Error("消費點數每次須使用 10 點、20 點、30 點…，未滿 10 點不能折抵");
    }
    if (!isFinite(discount) || discount !== points) {
        throw new Error("消費點數折抵資料異常，請清除後重新選擇");
    }
    if (isFinite(Number(originalAmount)) && discount > Math.round(Number(originalAmount))) {
        throw new Error("消費點數折抵不可超過訂單金額");
    }
    if (!window.currentMember || Number(currentMember.points || 0) < pointUse.points) {
        throw new Error("會員點數不足，請重新確認");
    }
}

// 付款前完整凍結訂單內容。現金控制器只收到扣除點數後真正需收取的整數金額。
function buildPaymentContext() {
    var items = currentPaymentItems();
    validatePaymentItems(items);
    var originalAmount = items.reduce(function (sum, item) {
        return sum + Number(item.price || 0);
    }, 0);
    if (!isFinite(originalAmount) || originalAmount < 0) {
        throw new Error("找不到可付款的票券或金額");
    }
    var pointUse = currentPointUse();
    if (window.ConsumePoints && typeof ConsumePoints.calculateRedemption === "function") {
        pointUse = ConsumePoints.calculateRedemption(
            pointUse.points,
            originalAmount,
            window.currentMember || null
        );
    }
    validatePointUse(pointUse, originalAmount);
    pointUse.discount = Math.min(Math.round(originalAmount), Math.round(pointUse.discount));
    var paidAmount = Math.max(0, Math.round(originalAmount) - pointUse.discount);
    var activePage = document.querySelector
        ? document.querySelector(".page.active")
        : null;
    var purchasePage = activePage && activePage.id === "detailPage"
        ? "detailPage"
        : "ticketPage";
    return {
        orderNo: generateOrderNo(),
        amount: paidAmount,
        originalAmount: Math.round(originalAmount),
        pointUse: pointUse,
        items: clonePaymentValue(items),
        memberInfo: typeof getCurrentMemberOrderInfo === "function"
            ? clonePaymentValue(getCurrentMemberOrderInfo())
            : {},
        purchasePage: purchasePage,
        createdAt: Date.now()
    };
}

function restoreFailedCashCheckout(context, requestedPage) {
    var target = requestedPage === "homePage" ||
        requestedPage === "ticketPage" ||
        requestedPage === "detailPage"
        ? requestedPage
        : context && context.purchasePage === "detailPage"
            ? "detailPage"
            : "ticketPage";
    if (typeof updateCartPanel === "function") updateCartPanel();
    if (window.ConsumePoints && typeof window.ConsumePoints.render === "function") {
        window.ConsumePoints.render();
    }
    if (typeof showPage === "function") showPage(target);
}

function findExistingAuthorizedOrder(context, hardware) {
    var authorizationId = hardware && hardware.authorizationId;
    var transactionId = hardware && hardware.transactionId;
    var paymentId = hardware && hardware.paymentId;
    return salesHistory.find(function (order) {
        return order && (
            (authorizationId && order.printAuthorizationId === authorizationId) ||
            (transactionId && order.linePayTransactionId === transactionId) ||
            (paymentId && order.linePayPaymentId === paymentId) ||
            order.orderNo === context.orderNo
        );
    }) || null;
}

function attachContextMember(context) {
    var memberId = context && context.memberInfo && context.memberInfo.memberId;
    if (!memberId || typeof memberData === "undefined" || !Array.isArray(memberData)) return;
    if (window.currentMember && currentMember.id === memberId) return;
    var matched = memberData.find(function (member) { return member && member.id === memberId; });
    if (matched) {
        currentMember = matched;
        window.currentMember = matched;
    }
}

// 必須先保存授權訂單，再執行會員與統計副作用；相同授權重送時不再建立或出票。
function savePaymentSalesRecord(paymentType, context, hardware) {
    var existing = findExistingAuthorizedOrder(context, hardware);
    if (existing) {
        currentPrintOrder = existing;
        window.currentPrintOrder = existing;
        return { order: existing, created: false };
    }
    var orderTimestamp = Number(context.createdAt || Date.now());
    var taipeiNow = new Date(orderTimestamp + 8 * 60 * 60 * 1000);
    var taipeiYear = taipeiNow.getUTCFullYear();
    var taipeiMonth = taipeiNow.getUTCMonth() + 1;
    var taipeiDay = taipeiNow.getUTCDate();
    var taipeiHour = taipeiNow.getUTCHours();
    var taipeiMinute = taipeiNow.getUTCMinutes();
    var businessDate =
        taipeiYear + "-" +
        String(taipeiMonth).padStart(2, "0") + "-" +
        String(taipeiDay).padStart(2, "0");
    var pointUse = context.pointUse || { points: 0, discount: 0 };
    var order = Object.assign({
        orderNo: context.orderNo,
        date: taipeiYear + "/" + taipeiMonth + "/" + taipeiDay,
        businessDate: businessDate,
        time:
            String(taipeiHour).padStart(2, "0") + ":" +
            String(taipeiMinute).padStart(2, "0"),
        payment: paymentType,
        amount: Number(context.amount) || 0,
        originalAmount: Number(context.originalAmount) || Number(context.amount) || 0,
        usedPoints: Number(pointUse.points || 0),
        pointDiscount: Number(pointUse.discount || 0),
        paidAmount: Number(context.amount) || 0
    }, clonePaymentValue(context.memberInfo || {}), {
        items: clonePaymentValue(context.items || []),
        status: "normal",
        createdAt: orderTimestamp,
        updatedAt: Date.now()
    });
    if (hardware && paymentType === "現金") {
        order.paymentId = hardware.paymentId || "";
        order.printAuthorizationId = hardware.authorizationId || "";
        order.hardwarePaidAt = Number(hardware.paidAt || Date.now());
        order.hardwareCashStatus = "authorized";
        order.hardwareBridgeVersion = hardware.bridgeVersion || "1.8-sprint11k-controller110-production-auto-change";
        order.hardwarePaidNtd = Number(hardware.paidNtd || context.amount || 0);
        order.hardwareCoinCount = Number(hardware.coinCount || 0);
        order.hardwareBillCount = Number(hardware.billCount || 0);
        order.hardwareCashBreakdown = clonePaymentValue(hardware.counts || {});
        order.changeAmount = Math.max(
            0,
            order.hardwarePaidNtd - Number(context.amount || 0)
        );
    } else if (hardware && paymentType === "LINE Pay") {
        order.paymentId = hardware.paymentId || "";
        order.linePayPaymentId = hardware.paymentId || "";
        order.linePayTransactionId = String(hardware.transactionId || "");
        order.linePayProviderOrderId = hardware.providerOrderId || "";
        order.linePayPaidAt = Number(hardware.paidAt || Date.now());
        order.linePayStatus = "paid";
        order.linePayEnvironment = hardware.environment || "sandbox";
        order.linePayApiVersion = hardware.apiVersion || "offline-v4";
    }
    if (window.MonsterAuth) {
        order = MonsterAuth.decorateRecord(order, "kiosk");
    }
    if (window.MonsterTicketValidation) {
        order = MonsterTicketValidation.decorateOrder(order);
    }
    currentPrintOrder = order;
    window.currentPrintOrder = order;
    salesHistory.unshift(order);
    window.salesHistory = salesHistory;
    saveSalesHistory();
    if (window.MonsterAuth) {
        try {
            MonsterAuth.audit(
                "order.create",
                "建立訂單：" + order.orderNo + "，金額 NT$" + order.amount,
                { source: order.source || "kiosk", targetType: "order", targetId: order.orderNo }
            );
        } catch (error) { console.warn("[MonsterPayment] order audit failed:", order.orderNo, error); }
    }
    return { order: order, created: true };
}

function applyPaymentSideEffects(context, order) {
    attachContextMember(context);
    if (typeof applyMemberPurchase === "function") {
        applyMemberPurchase(Number(context.amount) || 0, order, context.pointUse || { points: 0, discount: 0 });
    }
    if (window.ConsumePoints) ConsumePoints.reset();
    (context.items || []).forEach(function (item) {
        // 使用付款開始時的快照，避免收款途中雲端票價或贈品設定變更造成統計不一致。
        var ticket = item || ticketData[item.id];
        if (!ticket) return;
        updateStats(todayStats, ticket, item);
        updateStats(monthStats, ticket, item);
        updateStats(totalStats, ticket, item);
    });
    saveTodayStats();
    order.paymentEffectsAppliedAt = Date.now();
    order.updatedAt = Date.now();
    saveSalesHistory();
}

function showCompletedPayment(order, recovered) {
    currentPrintOrder = order;
    window.currentPrintOrder = order;
    isReprint = false;
    showPage("successPage");
    countdownNumber.innerHTML = "";
    if (!recovered) startPrintAnimation();
    try { updateSuccessItems(); }
    catch (error) {
        var itemsBox = document.getElementById("successItems");
        if (itemsBox) itemsBox.textContent = "請至櫃檯核對領取物品。";
        console.warn("[MonsterPayment] receipt display failed:", order.orderNo, error);
    }
    if (recovered) {
        resetPrintDisplay();
        if (order.receiptPrintStatus === "printed") finishPrintAnimation(order, true);
        else showReceiptPrintRecovery(new Error("LINE Pay 原訂單已保留。請先確認是否已出紙，再由員工從原單補印。"));
        return;
    }
}

function finalizePaymentContext(paymentType, context, hardware) {
    var saved = savePaymentSalesRecord(paymentType, context, hardware);
    if (!saved.created) {
        if (paymentType === "LINE Pay") {
            if (saved.order.orderNo !== context.orderNo ||
                saved.order.linePayTransactionId !== String(hardware.transactionId) ||
                Number(saved.order.amount) !== Number(context.amount) ||
                saved.order.status === "cancel") {
                throw new Error("LINE Pay 原訂單資料不一致，請由員工核對");
            }
            showCompletedPayment(saved.order, true);
        }
        return { order: saved.order, created: false };
    }
    showCompletedPayment(saved.order);
    try { applyPaymentSideEffects(context, saved.order); }
    catch (error) { console.error("[MonsterPayment] post-sale update failed:", saved.order.orderNo, error); }
    return { order: saved.order, created: true };
}

function paymentSuccess(paymentType) {
    if (
        paymentType === "LINE Pay" &&
        (!systemData || !systemData.payment || systemData.payment.linepay !== true)
    ) {
        alert("LINE Pay 目前在「管理 → 系統設定 → 付款方式」中關閉，請先勾選 LINE Pay 並儲存。");
        return;
    }
    if (paymentInProgress) {
        if (
            paymentType === "現金" &&
            window.MonsterCashBridge &&
            typeof window.MonsterCashBridge.hasBlockingTransaction === "function" &&
            window.MonsterCashBridge.hasBlockingTransaction() &&
            typeof window.MonsterCashBridge.startCashPayment === "function"
        ) {
            // FIX13：先和 Controller 113 對帳；舊的零元交易失效時可直接建立新付款。
            window.MonsterCashBridge.startCashPayment();
            return;
        }
        if (
            window.MonsterLinePayScanner &&
            typeof window.MonsterLinePayScanner.hasBlockingTransaction === "function" &&
            window.MonsterLinePayScanner.hasBlockingTransaction()
        ) {
            return;
        }
        // 沒有任何付款模組持有交易時，解除上一筆中斷留下的假鎖定。
        resetPaymentLock();
    }
    var context;
    try {
        context = buildPaymentContext();
        // FIX72：純 0 元活動票不啟動現金控制器，也不送 LINE Pay。
        // 仍走共用訂單、雲端同步、QR 驗票、統計與列印流程。
        if (isZeroPriceOrder(context)) {
            paymentInProgress = true;
            setPaymentButtonsDisabled(true);
            finalizePaymentContext("免費活動票", context, null);
            return;
        }
        if (paymentType === "現金") {
            if (window.MonsterCashBridge) {
                window.MonsterCashBridge.startCashPayment();
            } else {
                throw new Error("現金控制器尚未載入，請重新整理售票機");
            }
            return;
        }
        if (paymentType === "LINE Pay") {
            if (Number(context.amount || 0) === 0) {
                finalizePointOnlyPayment(context);
                return;
            }
            if (!window.MonsterLinePayScanner) {
                throw new Error("LINE Pay 掃描器付款模組尚未載入");
            }
            window.MonsterLinePayScanner.start(context);
            return;
        }
        paymentInProgress = true;
        setPaymentButtonsDisabled(true);
        finalizePaymentContext(paymentType, context, null);
    } catch (error) {
        resetPaymentLock();
        alert("付款無法建立：" + (error.message || error));
    }
}

function finalizeAuthorizedCashPayment(transaction, authorization) {
    paymentInProgress = true;
    setPaymentButtonsDisabled(true);
    return finalizePaymentContext("現金", transaction.order, authorization).order;
}

function finalizeAuthorizedLinePayPayment(context, authorization) {
    var transactionId = String(authorization && authorization.transactionId || "");
    if (!transactionId) {
        throw new Error("LINE Pay 缺少交易編號，禁止建立訂單");
    }
    if (Number(authorization.amount) !== Number(context.amount)) {
        throw new Error("LINE Pay 授權金額與訂單不一致，禁止出票");
    }
    paymentInProgress = true;
    setPaymentButtonsDisabled(true);
    return finalizePaymentContext("LINE Pay", context, authorization).order;
}

function finalizePointOnlyPayment(context) {
    paymentInProgress = true;
    setPaymentButtonsDisabled(true);
    return finalizePaymentContext("會員點數", context, null).order;
}

window.MonsterPayment = {
    buildContext: buildPaymentContext,
    finalizeAuthorizedCash: finalizeAuthorizedCashPayment,
    finalizeAuthorizedLinePay: finalizeAuthorizedLinePayPayment,
    finalizePointOnly: finalizePointOnlyPayment,
    isCurrentCheckoutFree: isCurrentCheckoutFree,
    isZeroPriceOrder: isZeroPriceOrder,
    restoreFailedCashCheckout: restoreFailedCashCheckout,
    setLocked: function (locked) {
        paymentInProgress = !!locked;
        setPaymentButtonsDisabled(!!locked);
    },
    resetLock: resetPaymentLock
};

function bindPaymentButton(button, paymentType) {
    if (!button) return;
    button.addEventListener("click", function () {
        playClick();
        paymentSuccess(paymentType);
    });
}

bindPaymentButton(linePayBtn, "LINE Pay");
bindPaymentButton(cashBtn, "現金");

