// 小怪獸售票機 V7.8.3.3 FIX47G
// 55mm 實體收據列印橋接（/dev/ttyS4 · 9600 · GB18030）
// Android WebView 61 相容（ES5）
(function () {
    "use strict";

    // FIX47G: Some older kiosk WebViews leave cross-origin fetch() pending
    // forever. Use XMLHttpRequest first and try both loopback host names.
    var BASE_URLS = ["http://127.0.0.1:8765/v1", "http://localhost:8765/v1"];
    var PAIRING_KEY = "monsterCashBridgePairingKeyV1";
    var API_TIMEOUT_MS = 7000;
    var RECEIPT_RESPONSE_TIMEOUT_MS = 11000;
    var RECEIPT_LOOKUP_TIMEOUT_MS = 3000;
    var ORIGINAL_CONFIRM_TIMEOUT_MS = 300000;
    var ORIGINAL_LOOKUP_INTERVAL_MS = 4000;
    var ORIGINAL_RECEIPT_ATTEMPT_KEY = "monsterLastOriginalReceiptAttemptV1";
    var preferredBaseUrl = BASE_URLS[0];

    function pairingKey() {
        return String(localStorage.getItem(PAIRING_KEY) || "").trim();
    }

    function parseResponse(status, text) {
        var data;
        try { data = text ? JSON.parse(text) : {}; }
        catch (error) { data = { ok: false, message: "印表機回覆格式錯誤" }; }
        if (status < 200 || status >= 300) {
            var failure = new Error(data.message || ("印表機錯誤 HTTP " + status));
            failure.code = data.code || "HTTP_" + status;
            failure.receipt = data;
            throw failure;
        }
        return data;
    }

    function requestTimeout(path, options) {
        if (path === "/receipts" && options.method === "POST") return RECEIPT_RESPONSE_TIMEOUT_MS;
        if (path.indexOf("/receipts/") === 0) return RECEIPT_LOOKUP_TIMEOUT_MS;
        return API_TIMEOUT_MS;
    }

    function xhrRequest(baseUrl, path, options) {
        return new Promise(function (resolve, reject) {
            var xhr = new XMLHttpRequest();
            var settled = false;
            var timer;
            var timeoutMs = requestTimeout(path, options);

            function finish(error, data) {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                if (error) reject(error);
                else resolve(data);
            }

            try {
                xhr.open(options.method || "GET", baseUrl + path, true);
                xhr.timeout = timeoutMs;
                xhr.setRequestHeader("X-Monster-Bridge-Key", pairingKey());
                xhr.setRequestHeader("Content-Type", "application/json");
            } catch (openError) {
                openError.code = openError.code || "CONTROLLER_CONNECTION_FAILED";
                openError.requestNotSent = true;
                finish(openError);
                return;
            }

            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4 || settled || !xhr.status) return;
                try { finish(null, parseResponse(Number(xhr.status || 0), xhr.responseText || "")); }
                catch (responseError) { finish(responseError); }
            };
            xhr.onerror = function () {
                var error = new Error("無法連接售票機 Controller");
                error.code = "CONTROLLER_CONNECTION_FAILED";
                finish(error);
            };
            xhr.ontimeout = function () {
                var error = new Error("收據機控制器連線逾時，請確認 Controller 正在執行");
                error.code = "CONTROLLER_TIMEOUT";
                finish(error);
            };
            timer = setTimeout(function () {
                var error;
                if (settled) return;
                error = new Error("收據機控制器連線逾時，請確認 Controller 正在執行");
                error.code = "CONTROLLER_TIMEOUT";
                finish(error);
                try { xhr.abort(); } catch (ignore) {}
            }, timeoutMs + 500);
            try {
                xhr.send(options.body !== undefined ? JSON.stringify(options.body) : null);
            } catch (sendError) {
                sendError.code = sendError.code || "CONTROLLER_CONNECTION_FAILED";
                finish(sendError);
            }
        });
    }

    function fetchRequest(baseUrl, path, options) {
        var request = {
            method: options.method || "GET",
            cache: "no-store",
            headers: {
                "X-Monster-Bridge-Key": pairingKey(),
                "Content-Type": "application/json"
            }
        };
        if (options.body !== undefined) request.body = JSON.stringify(options.body);
        return new Promise(function (resolve, reject) {
            var timer = setTimeout(function () {
                var error = new Error("收據機控制器連線逾時");
                error.code = "CONTROLLER_TIMEOUT";
                reject(error);
            }, requestTimeout(path, options));
            Promise.resolve().then(function () {
                return fetch(baseUrl + path, request);
            }).then(function (response) {
                return response.text().then(function (responseText) {
                    return parseResponse(response.status, responseText);
                });
            }).then(function (result) {
                clearTimeout(timer);
                resolve(result);
            }, function (error) {
                clearTimeout(timer);
                if (!error.code) error.code = "CONTROLLER_CONNECTION_FAILED";
                reject(error);
            });
        });
    }

    function requestAt(baseUrl, path, options) {
        if (typeof XMLHttpRequest !== "undefined") return xhrRequest(baseUrl, path, options);
        return fetchRequest(baseUrl, path, options);
    }

    function api(path, options) {
        options = options || {};
        var first = preferredBaseUrl;
        var second = first === BASE_URLS[0] ? BASE_URLS[1] : BASE_URLS[0];
        return requestAt(first, path, options).catch(function (firstError) {
            if (firstError && /^(?:PAIRING_REQUIRED|RECEIPT_NOT_FOUND|HTTP_401|HTTP_403)$/.test(firstError.code || "")) {
                throw firstError;
            }
            // 原始請求可能已出紙。只有查詢或確定尚未送出的列印可換位址。
            if (options.method === "POST" && !firstError.requestNotSent) throw firstError;
            return requestAt(second, path, options).then(function (result) {
                preferredBaseUrl = second;
                return result;
            }).catch(function (secondError) {
                secondError.message = (secondError.message || "無法連接售票機 Controller") + "（已嘗試 127.0.0.1 與 localhost）";
                throw secondError;
            });
        });
    }

    function savePairingKey(value) {
        value = String(value || "").replace(/\s/g, "");
        if (!/^\d{8}$/.test(value)) return false;
        localStorage.setItem(PAIRING_KEY, value);
        return true;
    }

    // FIX47E：可由售票機專用網址重新寫入目前 Controller 配對碼。
    // 寫入後立即清掉網址參數，避免配對碼留在網址列與重新整理紀錄。
    function importPairingKeyFromUrl() {
        var match = String(window.location.search || "").match(/[?&]receiptPair=(\d{8})(?:&|$)/);
        if (!match || !savePairingKey(match[1])) return false;
        try {
            var cleaned = String(window.location.href)
                .replace(/([?&])receiptPair=\d{8}(&?)/, function (_, lead, tail) {
                    return lead === "?" && tail ? "?" : (lead === "?" ? "" : (tail ? "&" : ""));
                })
                .replace(/[?&]$/, "");
            window.history.replaceState(null, document.title, cleaned);
        } catch (ignore) {}
        return true;
    }

    function clearPairingKey() {
        localStorage.removeItem(PAIRING_KEY);
    }

    function promptPairingKey() {
        var entered = prompt(
            "收到待列印的預存入場收據。\n\n請輸入 Controller 畫面上的 8 位數配對碼。",
            ""
        );
        if (entered === null) {
            var cancelled = new Error("尚未輸入 8 位數配對碼");
            cancelled.code = "PAIRING_CANCELLED";
            return Promise.reject(cancelled);
        }
        if (!savePairingKey(entered)) {
            var invalid = new Error("配對碼必須是 8 位數字");
            invalid.code = "PAIRING_REQUIRED";
            return Promise.reject(invalid);
        }
        return api("/printer/status").catch(function (error) {
            if (error && (error.code === "PAIRING_REQUIRED" || error.code === "HTTP_401" || error.code === "HTTP_403")) {
                clearPairingKey();
                error.message = "配對碼不正確，請查看 Controller 畫面後重新輸入";
            }
            throw error;
        });
    }

    function ensureReady(allowPrompt) {
        if (!/^\d{8}$/.test(pairingKey())) {
            if (allowPrompt === false) {
                var missing = new Error("尚未輸入 8 位數配對碼");
                missing.code = "PAIRING_REQUIRED";
                return Promise.reject(missing);
            }
            return promptPairingKey();
        }
        return api("/printer/status").catch(function (error) {
            if (error && (error.code === "PAIRING_REQUIRED" || error.code === "HTTP_401" || error.code === "HTTP_403")) {
                clearPairingKey();
                if (allowPrompt !== false) return promptPairingKey();
            }
            throw error;
        });
    }

    function safeNumber(value) {
        value = Math.round(Number(value || 0));
        return isFinite(value) && value >= 0 ? value : 0;
    }

    function itemQuantity(item) {
        return Math.max(1, Math.round(Number(item && (item.qty || item.quantity) || 1)));
    }

    function groupItems(order) {
        var grouped = {};
        (order.items || []).forEach(function (item) {
            if (!item) return;
            var quantity = itemQuantity(item);
            var price = safeNumber(item.price);
            var key = String(item.id || item.title || "item") + "|" + price;
            if (!grouped[key]) {
                grouped[key] = {
                    title: String(item.title || item.id || "未命名票券"),
                    quantity: 0,
                    unitPriceNtd: price,
                    totalPriceNtd: 0
                };
            }
            grouped[key].quantity += quantity;
            grouped[key].totalPriceNtd += price * quantity;
        });
        return Object.keys(grouped).map(function (key) { return grouped[key]; });
    }

    function rewardQuantity(item) {
        return itemQuantity(item);
    }

    function buildRewards(order) {
        var result = {};
        function add(label, quantity, unit) {
            if (!quantity) return;
            var key = label + "|" + unit;
            if (!result[key]) result[key] = { label: label, quantity: 0, unit: unit };
            result[key].quantity += quantity;
        }
        (order.items || []).forEach(function (item) {
            if (!item) return;
            var quantity = rewardQuantity(item);
            var reward = String(item.reward || "");
            var token = window.MonsterTicketDataSync
                ? Number(MonsterTicketDataSync.tokenOf(item) || 0)
                : Number(item.token || 0);
            if (reward.indexOf("band") >= 0) add("入場手環", quantity, "個");
            if (token > 0) add("遊戲代幣", token * quantity, "枚");
            if (item.toy === "green") add("綠標玩具", quantity, "個");
            if (item.toy === "red") add("紅標玩具", quantity, "個");
            if (item.id === "powerbank") add("行動電源", quantity, "個");
        });
        return Object.keys(result).map(function (key) { return result[key]; });
    }

    function originalJobId(order) {
        var authorizationId = String(order.printAuthorizationId || "").replace(/[^A-Za-z0-9._:-]/g, "");
        if (authorizationId) return "AUTH:" + authorizationId;
        return "ORDER:" + String(order.orderNo || "").replace(/[^A-Za-z0-9._:-]/g, "_");
    }

    function reprintJobId(order) {
        var orderNo = String(order.orderNo || "").replace(/[^A-Za-z0-9._:-]/g, "_");
        return "REPRINT:" + orderNo + ":" + Date.now() + ":" + Math.floor(Math.random() * 1000000);
    }

    function originalJobForOrder(order) {
        var savedId = order.receiptPrintOriginalJobId || order.receiptPrintJobId;
        return savedId && !/^REPRINT:/.test(savedId) ? savedId : originalJobId(order);
    }

    function buildRequest(order, options) {
        options = options || {};
        var reprint = !!options.reprint;
        var amount = safeNumber(order.paidAmount != null ? order.paidAmount : order.amount);
        var paid = safeNumber(order.hardwarePaidNtd != null ? order.hardwarePaidNtd : amount);
        var dateTime = [order.date || "", order.time || ""].join(" ").trim();
        if (!dateTime) dateTime = new Date(Number(order.createdAt || Date.now())).toLocaleString("zh-TW");
        return {
            jobId: reprint ? reprintJobId(order) : originalJobForOrder(order),
            orderNo: String(order.orderNo || order.cloudId || "NO-ORDER"),
            mode: reprint ? "REPRINT" : "ORIGINAL",
            payment: String(order.payment || "未記錄"),
            dateTime: dateTime,
            operatorName: String(order.operatorName || "Kiosk 售票機"),
            originalAmountNtd: safeNumber(order.originalAmount != null ? order.originalAmount : amount),
            pointDiscountNtd: safeNumber(order.pointDiscount),
            amountNtd: amount,
            paidNtd: paid,
            changeNtd: safeNumber(order.changeAmount != null ? order.changeAmount : Math.max(0, paid - amount)),
            items: groupItems(order),
            rewards: buildRewards(order),
            qrPayload: String(order.qrPayload || ""),
            requestedAt: Date.now()
        };
    }

    function persistOrder(order) {
        order.updatedAt = Date.now();
        // 雲端同步可能在等出紙時換掉售票紀錄內的物件。只回寫列印欄位。
        var current = Array.isArray(window.salesHistory) && window.salesHistory.find(function (item) {
            return item && item.orderNo === order.orderNo;
        });
        if (current && current !== order &&
            Number(current.receiptPrintRequestedAt || 0) <= Number(order.receiptPrintRequestedAt)) {
            Object.keys(order).forEach(function (key) {
                if (key.indexOf("receiptPrint") === 0 || key.indexOf("receiptReprint") === 0 ||
                    key === "receiptLastReprintedAt") current[key] = order[key];
            });
            current.updatedAt = Math.max(Number(current.updatedAt || 0), order.updatedAt);
        }
        if (typeof saveSalesHistory === "function") saveSalesHistory();
    }

    function confirmsPrinted(result, request) {
        if (!result || result.ok === false ||
            (result.jobId && result.jobId !== request.jobId) ||
            (result.orderNo && result.orderNo !== request.orderNo) ||
            (result.mode && result.mode !== request.mode)) return false;
        var state = String(result.state || "").trim().toUpperCase();
        var status = String(result.status || "").trim().toUpperCase();
        if (state || status) return (!state || state === "PRINTED") && (!status || status === "PRINTED");
        return result.ok === true && Number(result.bytesWritten) > 0 && Number(result.finishedAt) > 0;
    }

    function lookupReceipt(jobId, orderNo) {
        var path = "/receipts/" + encodeURIComponent(jobId);
        return api(path).catch(function (error) {
            if (typeof XMLHttpRequest === "undefined" || typeof fetch !== "function" ||
                !canRetryDelivery(error)) throw error;
            return fetchRequest(preferredBaseUrl, path, {});
        }).then(function (result) {
            if (!result || result.ok === false || result.jobId !== jobId || result.orderNo !== orderNo) {
                throw new Error("控制器回傳的列印工作或單號不符");
            }
            return result;
        });
    }

    function getPrinterStatus() {
        return api("/printer/status").then(function (result) {
            if (result && result.ok === true) return result;
            throw new Error(result && result.message || "控制器尚未確認能開啟收據機");
        });
    }

    function unconfirmedReceipt(result) {
        var error = new Error(result && result.message || "控制器未確認已出紙，請先核對原訂單與出紙口。");
        error.receipt = result;
        return error;
    }

    function recordOriginalAttempt(request, status, error) {
        if (request.mode !== "ORIGINAL" || /^TEST-/.test(request.orderNo)) return;
        try {
            localStorage.setItem(ORIGINAL_RECEIPT_ATTEMPT_KEY, JSON.stringify({
                orderNo: request.orderNo,
                jobId: request.jobId,
                status: status,
                code: error && error.code || "",
                message: error && error.message || ""
            }));
        } catch (ignore) {}
    }

    function receiptState(error) {
        return String(error && error.receipt && error.receipt.state || "").toUpperCase();
    }

    function canRetryDelivery(error) {
        return !receiptState(error) && (error.requestNotSent ||
            /^(?:CONTROLLER_TIMEOUT|CONTROLLER_CONNECTION_FAILED|HTTP_5\d\d)$/.test(error.code || ""));
    }

    function sendReceipt(request, transport) {
        var options = { method: "POST", body: request };
        var pending = transport
            ? transport(preferredBaseUrl, "/receipts", options)
            : api("/receipts", options);
        return pending.then(function (result) {
            if (!confirmsPrinted(result, request)) throw unconfirmedReceipt(result);
            return result;
        });
    }

    function sendOriginalReceipt(request) {
        return new Promise(function (resolve, reject) {
            var settled = false;
            var retryAllowed = false;
            var sawJob = false;
            var lastError;
            var retryUntil = Date.now() + RECEIPT_RESPONSE_TIMEOUT_MS * 2;
            var lookupTimer;
            var deadlineTimer = setTimeout(function () {
                var error = new Error(lastError && lastError.message ||
                    "控制器尚未確認原單列印結果，請員工查詢原單。");
                error.code = "RECEIPT_CONFIRM_TIMEOUT";
                error.receipt = lastError && lastError.receipt;
                finish(error);
            }, ORIGINAL_CONFIRM_TIMEOUT_MS);

            function finish(error, result) {
                if (settled) return;
                settled = true;
                clearTimeout(lookupTimer);
                clearTimeout(deadlineTimer);
                if (error) reject(error);
                else resolve(result);
            }

            function send(isRetry) {
                var alternative = typeof XMLHttpRequest !== "undefined" && typeof fetch === "function"
                    ? fetchRequest
                    : function (base, path, options) {
                        var alternateBase = base === BASE_URLS[0] ? BASE_URLS[1] : BASE_URLS[0];
                        return requestAt(alternateBase, path, options);
                    };
                recordOriginalAttempt(request, isRetry ? "以同一原單編號重新送印" : "正在向控制器送印");
                sendReceipt(request, isRetry ? alternative : requestAt).then(function (result) {
                    finish(null, result);
                }, function (error) {
                    if (settled) return;
                    lastError = error;
                    if (receiptState(error) === "CLAIMED" || error.code === "RECEIPT_ALREADY_CLAIMED") {
                        sawJob = true;
                    } else if (canRetryDelivery(error)) {
                        retryAllowed = !isRetry;
                    } else {
                        finish(error);
                    }
                });
            }

            function scheduleLookup() {
                if (!settled) lookupTimer = setTimeout(check, ORIGINAL_LOOKUP_INTERVAL_MS);
            }

            function check() {
                if (settled) return;
                lookupReceipt(request.jobId, request.orderNo).then(function (result) {
                    if (settled) return;
                    sawJob = true;
                    if (confirmsPrinted(result, request)) {
                        finish(null, result);
                        return;
                    }
                    lastError = unconfirmedReceipt(result);
                    if (receiptState(lastError) === "CLAIMED") scheduleLookup();
                    else finish(lastError);
                }, function (error) {
                    if (settled) return;
                    // Both transports address the same Controller. Its persisted
                    // job claim prevents a second serial write for this job ID.
                    if (retryAllowed && !sawJob && Date.now() < retryUntil &&
                        (error.code === "RECEIPT_NOT_FOUND" || canRetryDelivery(error))) {
                        retryAllowed = false;
                        send(true);
                    }
                    scheduleLookup();
                });
            }

            send(false);
            scheduleLookup();
        });
    }

    function sendManualReceipt(request) {
        return sendReceipt(request).catch(function (error) {
            if (!canRetryDelivery(error) && receiptState(error) !== "CLAIMED" &&
                error.code !== "RECEIPT_ALREADY_CLAIMED") throw error;
            return lookupReceipt(request.jobId, request.orderNo).then(function (result) {
                if (confirmsPrinted(result, request)) return result;
                throw unconfirmedReceipt(result);
            }, function () { throw error; });
        });
    }

    function printOrder(order, options) {
        options = options || {};
        if (!order || !order.orderNo) {
            return Promise.reject(new Error("沒有可列印的訂單"));
        }
        if (!/^\d{8}$/.test(pairingKey())) {
            var pairingError = new Error("這台裝置尚未連接實體收據機");
            pairingError.code = "PAIRING_REQUIRED";
            return Promise.reject(pairingError);
        }
        var request = buildRequest(order, options);
        if (!request.items.length) {
            return Promise.reject(new Error("訂單沒有可列印的購買項目"));
        }
        if (!options.reprint) {
            order.receiptPrintOriginalJobId = request.jobId;
            order.receiptPrintJobId = request.jobId;
        }
        order.receiptPrintStatus = "printing";
        order.receiptPrintLastError = "";
        order.receiptPrintRequestedAt = Date.now();
        var confirmation = request.mode === "ORIGINAL" && !options.test
            ? sendOriginalReceipt(request)
            : sendManualReceipt(request);
        return confirmation.then(function (result) {
            recordOriginalAttempt(request, "控制器已接收並寫入收據機");
            order.receiptPrintStatus = "printed";
            order.receiptPrintedAt = Number(result.finishedAt || Date.now());
            order.receiptPrintBytes = Number(result.bytesWritten || 0);
            order.receiptPrintLastError = "";
            if (options.reprint) {
                order.receiptReprintJobId = request.jobId;
                order.receiptReprintCount = Number(order.receiptReprintCount || 0) + 1;
                order.receiptLastReprintedAt = Date.now();
            }
            if (options.test) return result;
            try { persistOrder(order); }
            catch (storageError) { console.error("[MonsterReceiptPrinter] 已出紙，列印狀態儲存失敗", storageError); }
            try {
                if (!window.MonsterAuth) return result;
                MonsterAuth.audit(
                    options.reprint ? "order.receipt_reprint" : "order.receipt_print",
                    (options.reprint ? "補印" : "列印") + "實體收據：" + order.orderNo,
                    { source: options.reprint ? "staff" : "kiosk", targetType: "order", targetId: order.orderNo }
                );
            } catch (auditError) { console.warn("[MonsterReceiptPrinter] 列印紀錄寫入失敗", auditError); }
            return result;
        }, function (error) {
            recordOriginalAttempt(request, "送印未確認", error);
            var receipt = error.receipt || {};
            var state = String(receipt.state || "").toLowerCase();
            order.receiptPrintStatus = state && state !== "printed" ? state : "unconfirmed";
            order.receiptPrintLastError = error.message || String(error);
            order.receiptPrintFailedAt = Date.now();
            try { if (!options.test) persistOrder(order); }
            catch (storageError) { console.error("[MonsterReceiptPrinter] 列印錯誤狀態儲存失敗", storageError); }
            throw error;
        });
    }

    window.MonsterReceiptPrinter = {
        version: "1.9-fix103-original-dispatch",
        hasPairing: function () { return /^\d{8}$/.test(pairingKey()); },
        getStatus: getPrinterStatus,
        ensureReady: ensureReady,
        clearPairing: clearPairingKey,
        printOrder: printOrder,
        getOriginalJob: function (order) {
            return lookupReceipt(originalJobForOrder(order), String(order.orderNo));
        },
        getOriginalAttempt: function (orderNo) {
            try {
                var attempt = JSON.parse(localStorage.getItem(ORIGINAL_RECEIPT_ATTEMPT_KEY) || "null");
                return attempt && attempt.orderNo === orderNo ? attempt : null;
            } catch (ignore) { return null; }
        },
        buildRequest: buildRequest
    };

    importPairingKeyFromUrl();
}());
