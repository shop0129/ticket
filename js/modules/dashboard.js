// V7.8.3.3 FIX60 | 輕量雲端營運 Dashboard

function getDashboardOrderAmount(order) {
    return Number(order && order.paidAmount != null ? order.paidAmount : (order && order.amount || 0));
}
var dashboardPeriod = "today";
var dashboardCustomFrom = "";
var dashboardCustomTo = "";

function formatDashboardAmount(value) {
    return Number(value || 0).toLocaleString("zh-TW");
}
function dashboardParseDate(value) {
    if (!value) return null;
    var parts = String(value).match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    if (!parts) return null;
    return new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
}
function dashboardPad(value) {
    return Number(value) < 10 ? "0" + Number(value) : String(Number(value));
}
function dashboardDateKeyFromDate(date) {
    var taipei = new Date(date.getTime() + 8 * 60 * 60 * 1000);
    return taipei.getUTCFullYear() + "-" + dashboardPad(taipei.getUTCMonth() + 1) + "-" + dashboardPad(taipei.getUTCDate());
}
function dashboardNormalizeDateKey(value) {
    var parts = String(value || "").match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/);
    return parts ? parts[1] + "-" + dashboardPad(parts[2]) + "-" + dashboardPad(parts[3]) : "";
}
function dashboardRecordDateKey(record) {
    var direct = dashboardNormalizeDateKey(record && (record.businessDate || record.operatingDate || record.saleDate));
    var fields = ["createdAt", "timestamp", "dateTime", "linePayPaidAt"];
    var index;
    var raw;
    var number;
    var parsed;
    if (direct) return direct;
    for (index = 0; index < fields.length; index++) {
        raw = record && record[fields[index]];
        if (raw && raw.seconds) raw = Number(raw.seconds) * 1000;
        number = Number(raw);
        if (isFinite(number) && number > 1000000000) {
            if (number < 100000000000) number *= 1000;
            return dashboardDateKeyFromDate(new Date(number));
        }
        if (typeof raw === "string") {
            parsed = Date.parse(raw);
            if (isFinite(parsed)) return dashboardDateKeyFromDate(new Date(parsed));
        }
    }
    return dashboardNormalizeDateKey(record && (record.date || record.joinDate));
}
function dashboardOrderInPeriod(order, period) {
    if (period === "all") return true;
    var key = dashboardRecordDateKey(order || {});
    var todayKey = dashboardDateKeyFromDate(new Date());
    if (!key) return false;
    if (period === "month") {
        return key.slice(0, 7) === todayKey.slice(0, 7);
    }
    if (period === "custom") {
        return !!dashboardCustomFrom && !!dashboardCustomTo && key >= dashboardCustomFrom && key <= dashboardCustomTo;
    }
    return key === todayKey;
}
function getDashboardPeriodOrders(includeCancelled) {
    return (Array.isArray(salesHistory) ? salesHistory : []).filter(function(order){
        return dashboardOrderInPeriod(order, dashboardPeriod) && (includeCancelled || order.status !== "cancel");
    });
}
function setDashboardPeriod(period) {
    dashboardPeriod = period || "today";
    if (dashboardPeriod === "custom") {
        prepareDashboardCustomRange();
    }
    ["today","month","all","custom"].forEach(function(key){
        var ids = {today:"dashboardPeriodToday",month:"dashboardPeriodMonth",all:"dashboardPeriodAll",custom:"dashboardPeriodCustom"};
        var id = ids[key];
        var button = document.getElementById(id);
        if (button) button.classList.toggle("active", dashboardPeriod === key);
    });
    var range = document.getElementById("dashboardCustomRange");
    if (range) range.classList.toggle("show", dashboardPeriod === "custom");
    renderAdminDashboard();
}
function prepareDashboardCustomRange() {
    var todayKey = dashboardDateKeyFromDate(new Date());
    var fromInput = document.getElementById("dashboardDateFrom");
    var toInput = document.getElementById("dashboardDateTo");
    if (!dashboardCustomFrom) dashboardCustomFrom = todayKey.slice(0, 8) + "01";
    if (!dashboardCustomTo) dashboardCustomTo = todayKey;
    if (fromInput) fromInput.value = dashboardCustomFrom;
    if (toInput) toInput.value = dashboardCustomTo;
}
function applyDashboardDateRange() {
    var fromInput = document.getElementById("dashboardDateFrom");
    var toInput = document.getElementById("dashboardDateTo");
    var from = dashboardNormalizeDateKey(fromInput && fromInput.value);
    var to = dashboardNormalizeDateKey(toInput && toInput.value);
    if (!from || !to) {
        alert("請選擇開始日期與結束日期");
        return;
    }
    if (from > to) {
        alert("開始日期不能晚於結束日期");
        return;
    }
    dashboardCustomFrom = from;
    dashboardCustomTo = to;
    dashboardPeriod = "custom";
    setDashboardPeriod("custom");
}
function dashboardPeriodName() {
    if (dashboardPeriod === "month") return "本月";
    if (dashboardPeriod === "all") return "累積";
    if (dashboardPeriod === "custom") return "指定期間";
    return "今日";
}
function dashboardPeriodLabel() {
    var now = new Date();
    if (dashboardPeriod === "month") return now.getFullYear() + " 年 " + (now.getMonth()+1) + " 月營運概況";
    if (dashboardPeriod === "all") return "累積營運概況";
    if (dashboardPeriod === "custom") return dashboardCustomFrom.replace(/-/g,"/") + " ～ " + dashboardCustomTo.replace(/-/g,"/") + " 營運概況";
    return now.toLocaleDateString("zh-TW") + " 今日營運概況";
}
function dashboardItemQuantity(item) {
    return Math.max(1, Number(item && (item.qty || item.quantity) || 1));
}
function dashboardTicketCount(orders) {
    return orders.reduce(function(total, order){
        return total + (Array.isArray(order.items) ? order.items.reduce(function(sum,item){ return sum + dashboardItemQuantity(item); },0) : 0);
    },0);
}
function dashboardTokenCount(orders) {
    return orders.reduce(function(total, order){
        return total + (Array.isArray(order.items) ? order.items.reduce(function(sum,item){ return sum + Number(item.token || 0) * dashboardItemQuantity(item); },0) : 0);
    },0);
}
function renderDashboardRecentOrders() {
    var box = document.getElementById("dashboardRecentOrders");
    if (!box) return;
    var recent = getDashboardPeriodOrders(true).slice(0,5);
    if (!recent.length) {
        box.innerHTML = '<div class="dashboard-empty">此期間沒有售票紀錄</div>';
        return;
    }
    box.innerHTML = recent.map(function(order){
        var index = salesHistory.indexOf(order);
        var count = Array.isArray(order.items) ? order.items.reduce(function(sum,item){return sum+dashboardItemQuantity(item);},0) : 0;
        var cancelled = order.status === "cancel";
        var operator = order.operatorName || (order.createdBy && order.createdBy.name) || "售票機";
        return '<button type="button" class="dashboard-order-row '+(cancelled?'cancelled':'')+'" onclick="playClick(); openOrderDetail('+index+')">'+
            '<div class="dashboard-order-main"><div class="dashboard-order-number">'+(order.orderNo||'未編號')+'</div>'+
            '<div class="dashboard-order-meta">'+(order.date||'')+' '+(order.time||'')+'・'+(order.payment||'未記錄')+'・'+count+' 張・'+operator+(order.memberId?'・👤 '+(order.memberName||'會員'):'')+'</div></div>'+
            '<div class="dashboard-order-right"><div class="dashboard-order-amount">NT$'+formatDashboardAmount(getDashboardOrderAmount(order))+'</div><div class="dashboard-order-status">'+(cancelled?'已作廢':'正常')+'</div></div></button>';
    }).join('');
}
function renderDashboardRanking(targetId, rows, emptyText) {
    var box = document.getElementById(targetId);
    if (!box) return;
    if (!rows.length) { box.innerHTML='<div class="dashboard-empty compact">'+emptyText+'</div>'; return; }
    var max = Math.max.apply(null, rows.map(function(row){return row.value;})) || 1;
    box.innerHTML = rows.map(function(row,index){
        var width = Math.max(6, Math.round(row.value/max*100));
        return '<div class="dashboard-rank-row"><div class="dashboard-rank-head"><span><b>'+(index+1)+'</b> '+row.label+'</span><strong>'+row.display+'</strong></div><div class="dashboard-rank-track"><i style="width:'+width+'%"></i></div></div>';
    }).join('');
}
function renderDashboardTopTickets(orders) {
    var map={};
    orders.forEach(function(order){(order.items||[]).forEach(function(item){
        var key=item.id||item.title||'unknown'; if(!map[key]) map[key]={label:item.title||key,value:0,income:0};
        var qty=dashboardItemQuantity(item); map[key].value+=qty; map[key].income+=Number(item.price||0)*qty;
    });});
    var rows=Object.keys(map).map(function(key){return map[key];}).sort(function(a,b){return b.value-a.value;}).slice(0,6).map(function(row){row.display=row.value+' 張 / NT$'+formatDashboardAmount(row.income);return row;});
    renderDashboardRanking('dashboardTopTickets',rows,'尚無票券銷售資料');
}
function renderDashboardHourlySales(orders) {
    var buckets={};
    orders.forEach(function(order){var match=String(order.time||'').match(/(\d{1,2})[:：]/);var hour=match?Number(match[1]):-1;if(hour>=0){var key=String(hour).padStart?String(hour).padStart(2,'0'):('0'+hour).slice(-2);key+=':00';buckets[key]=(buckets[key]||0)+getDashboardOrderAmount(order);}});
    var rows=Object.keys(buckets).sort().map(function(key){return {label:key,value:buckets[key],display:'NT$'+formatDashboardAmount(buckets[key])};});
    renderDashboardRanking('dashboardHourlySales',rows,'尚無時段營收資料');
}
function renderDashboardStaffSales(orders) {
    var map={};
    orders.forEach(function(order){var name=order.operatorName||(order.createdBy&&order.createdBy.name)||'售票機';if(!map[name])map[name]={label:name,value:0,count:0};map[name].value+=getDashboardOrderAmount(order);map[name].count+=1;});
    var rows=Object.keys(map).map(function(key){return map[key];}).sort(function(a,b){return b.value-a.value;}).slice(0,6).map(function(row){row.display='NT$'+formatDashboardAmount(row.value)+' / '+row.count+' 筆';return row;});
    renderDashboardRanking('dashboardStaffSales',rows,'尚無員工銷售資料');
}
function dashboardSetText(id,value){var el=document.getElementById(id);if(el)el.textContent=value;}
function dashboardCloudSummary() {
    if (dashboardPeriod === "custom") return null;
    if (!window.MonsterDashboardCloud || typeof MonsterDashboardCloud.getSummary !== "function") return null;
    return MonsterDashboardCloud.getSummary(dashboardPeriod);
}
function renderAdminDashboard() {
    var all = getDashboardPeriodOrders(true);
    var reportable = all.filter(function(order){return order.excludeFromSalesReport!==true&&order.prepaidRedemption!==true;});
    var normal = reportable.filter(function(order){return order.status!=="cancel"&&order.status!=="cancelled"&&order.cancelled!==true&&order.voided!==true;});
    var cancelled = reportable.filter(function(order){return normal.indexOf(order)<0;});
    var income = normal.reduce(function(sum,order){return sum+getDashboardOrderAmount(order);},0);
    var cash = normal.filter(function(order){return String(order.payment||'').indexOf('現金')>=0;}).reduce(function(sum,order){return sum+getDashboardOrderAmount(order);},0);
    var line = normal.filter(function(order){return String(order.payment||'').toLowerCase().indexOf('line')>=0;}).reduce(function(sum,order){return sum+getDashboardOrderAmount(order);},0);
    var members = normal.filter(function(order){return Boolean(order.memberId);});
    var memberIncome=members.reduce(function(sum,order){return sum+getDashboardOrderAmount(order);},0);
    var nonMemberIncome=income-memberIncome;
    var newMembers=(typeof memberData!=="undefined"&&Array.isArray(memberData)?memberData:[]).filter(function(member){return dashboardOrderInPeriod({date:member.joinDate},dashboardPeriod);}).length;
    var normalOrders=normal.length;
    var cancelledOrders=cancelled.length;
    var ticketCount=dashboardTicketCount(normal);
    var memberOrders=members.length;
    var cloud=dashboardCloudSummary();
    if(cloud){
        income=Number(cloud.income||0);
        cash=Number(cloud.cashIncome||0);
        line=Number(cloud.linePayIncome||0);
        normalOrders=Number(cloud.normalOrders||0);
        cancelledOrders=Number(cloud.cancelledOrders||0);
        ticketCount=Number(cloud.ticketCount||0);
        memberOrders=Number(cloud.memberOrders||0);
        memberIncome=Number(cloud.memberIncome||0);
        nonMemberIncome=Number(cloud.nonMemberIncome||0);
        newMembers=Number(cloud.newMembers||0);
    }
    var periodName=dashboardPeriodName();
    dashboardSetText('dashboardDate',dashboardPeriodLabel());
    dashboardSetText('dashboardIncomeLabel',periodName+'總收入');
    dashboardSetText('dashboardTicketsLabel',periodName+'售票');
    dashboardSetText('dashboardNewMembersLabel',periodName+'新會員');
    dashboardSetText('dashboardIncome','NT$'+formatDashboardAmount(income));
    dashboardSetText('dashboardTickets',ticketCount+' 張');
    dashboardSetText('dashboardCash','NT$'+formatDashboardAmount(cash));
    dashboardSetText('dashboardLinePay','NT$'+formatDashboardAmount(line));
    dashboardSetText('dashboardOrders',normalOrders+' 筆');
    dashboardSetText('dashboardCancelled',cancelledOrders+' 筆');
    dashboardSetText('dashboardMemberOrders',memberOrders+' 筆');
    dashboardSetText('dashboardMemberIncome','NT$'+formatDashboardAmount(memberIncome));
    dashboardSetText('dashboardNonMemberIncome','NT$'+formatDashboardAmount(nonMemberIncome));
    dashboardSetText('dashboardNewMembers',newMembers+' 人');
    dashboardSetText('dashboardAverageOrder','NT$'+formatDashboardAmount(normalOrders?Math.round(income/normalOrders):0));
    dashboardSetText('dashboardTokens',dashboardTokenCount(normal)+' 枚');
    renderDashboardTopTickets(normal); renderDashboardHourlySales(normal); renderDashboardStaffSales(normal); renderDashboardRecentOrders();
    var status=document.getElementById('dashboardRealtimeStatus');if(status){status.textContent='● 已更新 '+new Date().toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'});}
}
function renderAdminDashboardIfVisible() {
    var page = document.getElementById("adminHomePage");
    if (page && page.classList.contains("active")) renderAdminDashboard();
}
window.addEventListener("focus",renderAdminDashboardIfVisible);
window.addEventListener("storage",function(event){if(event.key==='salesHistory')renderAdminDashboardIfVisible();});
window.addEventListener('monster:orders-updated',renderAdminDashboardIfVisible);
window.addEventListener('monster:dashboard-cloud-updated',renderAdminDashboardIfVisible);
renderAdminDashboardIfVisible();

