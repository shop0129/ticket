// 小怪獸售票機 V7.8.1 Sale Rule Engine
(function(g){"use strict";
function pad(n){return String(n).padStart(2,"0");}
function dk(d){return d.getFullYear()+"-"+pad(d.getMonth()+1)+"-"+pad(d.getDate());}
function tv(v){var m=String(v||"").match(/^(\d{1,2}):(\d{2})$/);if(!m)return null;var h=+m[1],n=+m[2];return h<24&&n<60?h*60+n:null;}
function normalize(t){var r=(t&&t.saleRule)||{};return {enabled:r.enabled===true,startTime:String(r.startTime||""),endTime:String(r.endTime||""),unavailableDisplay:["hidden","gray","disabled"].indexOf(r.unavailableDisplay)>=0?r.unavailableDisplay:"gray",weekdays:Array.isArray(r.weekdays)?r.weekdays.map(Number).filter(function(x){return x>=0&&x<=6;}):[],startDate:String(r.startDate||""),endDate:String(r.endDate||""),dailyLimit:Math.max(0,+r.dailyLimit||0),showCountdown:r.showCountdown===true};}
function soldCounts(now) {
    var key = dk(now);
    var counts = Object.create(null);
    (Array.isArray(g.salesHistory) ? g.salesHistory : []).forEach(function (order) {
        if (!order || order.status === "void" || order.status === "cancelled") return;
        var date = String(order.date || "").replace(/\//g, "-");
        if (date !== key && (!order.createdAt || dk(new Date(order.createdAt)) !== key)) return;
        (order.items || []).forEach(function (item) {
            if (!item) return;
            var id = String(item.id);
            counts[id] = (counts[id] || 0) + Math.max(1, +item.qty || +item.quantity || 1);
        });
    });
    return counts;
}
function soldCount(id, now) {
    return soldCounts(now)[String(id)] || 0;
}
function evaluate(id,t,opt){opt=opt||{};var now=opt.now&&typeof opt.now.getTime==="function"?opt.now:new Date(),r=normalize(t);if(!t||t.enable===false)return {available:false,label:"已停用",reason:"disabled",display:"hidden",rule:r};if(!r.enabled)return {available:true,label:"可購買",reason:"available",display:"normal",rule:r};var today=dk(now),mins=now.getHours()*60+now.getMinutes();if(r.startDate&&today<r.startDate)return {available:false,label:"尚未開賣",reason:"before_date",display:r.unavailableDisplay,rule:r};if(r.endDate&&today>r.endDate)return {available:false,label:"活動已結束",reason:"after_date",display:r.unavailableDisplay,rule:r};if(r.weekdays.length&&r.weekdays.indexOf(now.getDay())<0)return {available:false,label:"今日不販售",reason:"weekday",display:r.unavailableDisplay,rule:r};var st=tv(r.startTime),et=tv(r.endTime);if(st!==null&&mins<st)return {available:false,label:"尚未開賣 "+r.startTime,reason:"before_time",display:r.unavailableDisplay,rule:r};if(et!==null&&mins>et)return {available:false,label:"今日已截止",reason:"after_time",display:r.unavailableDisplay,rule:r};var sold=opt.soldCounts?(opt.soldCounts[String(id)]||0):soldCount(id,now);if(r.dailyLimit&&sold>=r.dailyLimit)return {available:false,label:"今日已售完",reason:"sold_out",display:r.unavailableDisplay,rule:r,sold:sold,remaining:0};return {available:true,label:"可購買",reason:"available",display:"normal",rule:r,sold:sold,remaining:r.dailyLimit?Math.max(0,r.dailyLimit-sold):null,remainingMinutes:et===null?null:Math.max(0,et-mins)};}
function fc(m){m=Math.max(0,+m||0);return pad(Math.floor(m/60))+":"+pad(m%60);}
g.MonsterSaleRule={normalize:normalize,evaluate:evaluate,soldCount:soldCount,soldCounts:soldCounts,formatCountdown:fc};setInterval(function(){if(typeof g.renderTicketCatalog==="function")g.renderTicketCatalog();},60000);
})(window);
