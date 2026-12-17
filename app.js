const $=id=>document.getElementById(id);
const WATCH=[["BTCUSDT","BTC"],["ETHUSDT","ETH"],["SOLUSDT","SOL"],["BNBUSDT","BNB"],["XRPUSDT","XRP"]];
const STORAGE="trading_analyst_orders_v1";
let lastResults=[];
let latestNews=[];
let latestCalendar=[];
let latestNewsAt=0;
let latestCalendarAt=0;
$("markets").innerHTML=["BTC","ETH","SOL","BNB","XRP","XAUUSD","XAGUSD","WTI","USD/IRR","طلای ۱۸ عیار"].map(x=>`<span class="chip">${x}</span>`).join("");
function fmt(n){return Number(n).toLocaleString("en-US",{maximumFractionDigits:5})}
function ema(a,p){let k=2/(p+1),out=[];a.forEach((v,i)=>out.push(i? v*k+out[i-1]*(1-k):v));return out}
function rsi(c,p=14){if(c.length<=p)return null;let g=0,l=0;for(let i=c.length-p;i<c.length;i++){let d=c[i]-c[i-1];if(d>0)g+=d;else l-=d}return l===0?100:100-100/(1+g/l)}
function pivots(c){let highs=[],lows=[];for(let i=2;i<c.length-2;i++){if(c[i].h>c[i-1].h&&c[i].h>c[i-2].h&&c[i].h>c[i+1].h&&c[i].h>c[i+2].h)highs.push({i,v:c[i].h});if(c[i].l<c[i-1].l&&c[i].l<c[i-2].l&&c[i].l<c[i+1].l&&c[i].l<c[i+2].l)lows.push({i,v:c[i].l})}return {highs,lows}}
function candlePatterns(c){let x=c.at(-1),p=c.at(-2),body=Math.abs(x.c-x.o),range=x.h-x.l||1,upper=x.h-Math.max(x.o,x.c),lower=Math.min(x.o,x.c)-x.l,out=[];if(body/range<.1)out.push("دوجی");if(lower>body*2&&upper<body*.8)out.push("چکش/پین‌بار صعودی احتمالی");if(upper>body*2&&lower<body*.8)out.push("شوتینگ‌استار/پین‌بار نزولی احتمالی");if(x.c>x.o&&p.c<p.o&&x.c>=p.o&&x.o<=p.c)out.push("پوشای صعودی");if(x.c<x.o&&p.c>p.o&&x.o>=p.c&&x.c<=p.o)out.push("پوشای نزولی");return out.length?out:["الگوی کلاسیک قوی در آخرین کندل تأیید نشد"]}
function analyze(c,symbol,tf){
 const closes=c.map(x=>x.c),e20=ema(closes,20).at(-1),e50=ema(closes,50).at(-1),r=rsi(closes),last=c.at(-1),pv=pivots(c),h=pv.highs.slice(-2),l=pv.lows.slice(-2);
 let structure="نامشخص";if(h.length===2&&l.length===2){if(h[1].v>h[0].v&&l[1].v>l[0].v)structure="HH/HL؛ ساختار صعودی";else if(h[1].v<h[0].v&&l[1].v<l[0].v)structure="LH/LL؛ ساختار نزولی";else structure="ساختار ترکیبی"}
 let trend=closes.at(-1)>e20&&e20>e50?"صعودی":closes.at(-1)<e20&&e20<e50?"نزولی":"خنثی/ترکیبی";
 let patterns=candlePatterns(c),volAvg=c.slice(-21,-1).reduce((s,x)=>s+x.v,0)/20,volRatio=volAvg?last.v/volAvg:null;
 let support=l.length?Math.min(...l.map(x=>x.v)):Math.min(...c.slice(-20).map(x=>x.l));
 let resistance=h.length?Math.max(...h.map(x=>x.v)):Math.max(...c.slice(-20).map(x=>x.h));
 let score=(trend==="صعودی"?1:trend==="نزولی"?-1:0)+(structure.includes("صعودی")?1:structure.includes("نزولی")?-1:0)+(r!==null&&r>55?1:r!==null&&r<45?-1:0)+(patterns.some(x=>x.includes("پوشای صعودی")||x.includes("چکش"))?1:patterns.some(x=>x.includes("پوشای نزولی")||x.includes("شوتینگ"))?-1:0);
 let decision=score>=3?"BUY":score<=-3?"SELL":"WAIT";
 // Signal remains non-actionable absent exchange-specific executable quote, spread/fees and confirmation.
 return {symbol,tf,price:last.c,trend,structure,patterns,rsi:r,ema20:e20,ema50:e50,volumeRatio:volRatio,support,resistance,decision:"WAIT",bias:decision,score,reason:"این خروجی صرفاً سوگیری تحلیلی است؛ برای صدور سفارش اجرایی، تأیید چندتایم‌فریمی، قیمت همان بازار و هزینه‌ها لازم است."};
}
async function getKlines(sym,interval,limit=150){let u=`https://api.binance.com/api/v3/klines?symbol=${sym}&interval=${interval}&limit=${limit}`;let res=await fetch(u,{cache:"no-store"});if(!res.ok)throw Error("HTTP "+res.status);let a=await res.json();if(!Array.isArray(a)||a.length<60)throw Error("داده کندلی ناکافی");return a.map(x=>({o:+x[1],h:+x[2],l:+x[3],c:+x[4],v:+x[5],t:x[0]}))}
async function getTicker(sym){let r=await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${sym}`,{cache:"no-store"});if(!r.ok)throw Error("ticker unavailable");return r.json()}
async function scan(){let btn=$("scan");btn.disabled=true;$("scanStatus").textContent="در حال تازه‌سازی خبرها و تقویم اقتصادی و سپس تحلیل نمودارها…";try{await Promise.allSettled([loadNews(),loadCalendar()]);}catch(e){}$("net").textContent="در حال بررسی";$("net").className="pill muted";let rows=[],cards=[];
for(let [sym,name] of WATCH){try{let [t,k1,k4]=await Promise.all([getTicker(sym),getKlines(sym,"1h"),getKlines(sym,"4h")]);let a1=integrateMacro(analyze(k1,name,"1h"),name),a4=integrateMacro(analyze(k4,name,"4h"),name);rows.push(`<tr><td>${name}/USDT</td><td>${fmt(+t.lastPrice)}</td><td class="${+t.priceChangePercent>=0?"positive":"negative"}">${fmt(+t.priceChangePercent)}%</td><td><span class="pill positive">دریافت شد</span></td></tr>`);cards.push({name,a1,a4,change:+t.priceChangePercent})}catch(e){rows.push(`<tr><td>${name}/USDT</td><td>—</td><td>—</td><td><span class="pill muted">داده ناموجود</span></td></tr>`)}}
$("prices").innerHTML=rows.join("");lastResults=cards;$("signals").innerHTML=cards.length?cards.map(({name,a1,a4,change})=>`<article class="signal"><div class="orderhead"><h3>${name}/USDT</h3><span class="pill ${change>=0?"positive":"negative"}">${fmt(change)}%</span></div><div class="decision">WAIT <small style="font-size:11px;color:#aab8ca">| سوگیری نهایی: ${a1.bias==="BUY"?"صعودی":a1.bias==="SELL"?"نزولی":a1.bias}</small></div><div class="kv"><span>قیمت آخرین کندل 1h</span><b>${fmt(a1.price)}</b><span>روند 1h / 4h</span><b>${a1.trend} / ${a4.trend}</b><span>ساختار 1h</span><b>${a1.structure}</b><span>RSI 1h</span><b>${a1.rsi?.toFixed(1)??"—"}</b><span>EMA20 / EMA50</span><b>${fmt(a1.ema20)} / ${fmt(a1.ema50)}</b><span>حمایت / مقاومت تقریبی</span><b>${fmt(a1.support)} / ${fmt(a1.resistance)}</b><span>حجم نسبت به میانگین</span><b>${a1.volumeRatio?.toFixed(2)??"—"}x</b><span>کندل آخر</span><b>${a1.patterns.join("، ")}</b><span>وضعیت اخبار و تقویم</span><b>${escapeHTML(a1.macroStatus||"داده کافی نیست")}</b></div><p><b>اثر عوامل بنیادی:</b> ${escapeHTML((a1.macroReasons||[]).join("؛ ")||"خبر یا رویداد مرتبط مؤثری شناسایی نشد؛ این به معنی نبود ریسک نیست.")}</p><p>${a1.reason}</p></article>`).join(""):'<div class="empty">هیچ داده معتبری دریافت نشد؛ WAIT.</div>';
$("analysisTime").textContent=new Date().toLocaleString("fa-IR");$("scanStatus").textContent=`بررسی تمام شد: ${cards.length} نماد دارای داده کندلی. فلزات، نفت و بازار ایران هنوز منبع رایگان متصل ندارند.`;$("net").textContent=cards.length?"داده دریافت شد":"بدون داده";$("net").className="pill "+(cards.length?"positive":"muted");btn.disabled=false;saveSnapshot(cards)}
function saveSnapshot(cards){try{localStorage.setItem("last_scan",JSON.stringify({at:Date.now(),cards}))}catch(e){}}
$("scan").onclick=scan;$("refresh").onclick=scan;
function loadOrders(){try{return JSON.parse(localStorage.getItem(STORAGE)||"[]")}catch(e){return []}}
function renderOrders(){let a=loadOrders();$("orders").innerHTML=a.length?a.map((o,i)=>`<div class="order"><div class="orderhead"><b>${escapeHTML(o.symbol)} • ${escapeHTML(o.market)} • ${escapeHTML(o.side)}</b><span>${escapeHTML(o.status)}</span></div><div>ورود: ${fmt(o.entry)} | حدضرر: ${fmt(o.stop)} | هدف: ${fmt(o.target)} | R هدف: ${o.rr?.toFixed(2)??"—"}</div>${o.status==="بسته شده"?`<div class="resultline">نتیجه: ${escapeHTML(o.outcome||"ثبت نشده")} • سود/زیان: ${o.pnl===undefined?"ثبت نشده":fmt(o.pnl)+" USDT"} • R واقعی: ${Number.isFinite(o.realizedR)?o.realizedR.toFixed(2):"برای محاسبه، حجم معامله را ثبت کن"}</div>`:""}<div style="margin-top:8px;display:flex;gap:7px;flex-wrap:wrap"><button class="secondary" onclick="setOrderStatus(${i},'باز')">علامت‌گذاری باز</button><button class="secondary" onclick="setOrderStatus(${i},'لغو شده')">لغو</button><button class="secondary" onclick="closeTrade(${i})">ثبت نتیجه/بستن</button><button class="secondary" onclick="deleteOrder(${i})">حذف</button></div></div>`).join(""):'<div class="empty">سفارشی ثبت نشده است.</div>';renderPerformance()}
window.setOrderStatus=(i,s)=>{let a=loadOrders();a[i].status=s;a[i].updated=Date.now();localStorage.setItem(STORAGE,JSON.stringify(a));renderOrders()};
window.closeTrade=i=>{let a=loadOrders(),o=a[i];let outcome=prompt("نتیجه معامله را وارد کن: برد / باخت / سربه‌سر");if(!outcome)return;outcome=outcome.trim();if(!["برد","باخت","سربه‌سر"].includes(outcome)){alert("یکی از گزینه‌های برد، باخت یا سربه‌سر را وارد کن.");return}let pnlRaw=prompt("سود یا زیان خالص به USDT (پس از کارمزد). برای ضرر عدد منفی وارد کن:",outcome==="برد"?"1":outcome==="باخت"?"-1":"0");if(pnlRaw===null)return;let pnl=Number(pnlRaw);if(!Number.isFinite(pnl)){alert("مقدار سود/زیان معتبر نیست.");return}o.status="بسته شده";o.outcome=outcome;o.pnl=pnl;o.realizedR=(Number(o.quantity)>0&&Math.abs(o.entry-o.stop)>0)?pnl/(Math.abs(o.entry-o.stop)*Number(o.quantity)):null;o.closed=Date.now();localStorage.setItem(STORAGE,JSON.stringify(a));renderOrders()};
window.deleteOrder=i=>{let a=loadOrders();a.splice(i,1);localStorage.setItem(STORAGE,JSON.stringify(a));renderOrders()};
function renderPerformance(){let closed=loadOrders().filter(o=>o.status==="بسته شده"&&Number.isFinite(o.pnl));let n=closed.length,w=closed.filter(o=>o.pnl>0).length,total=closed.reduce((s,o)=>s+o.pnl,0),rTrades=closed.filter(o=>Number.isFinite(o.realizedR)),avgR=rTrades.length?rTrades.reduce((s,o)=>s+o.realizedR,0)/rTrades.length:null;$("perfCount").textContent=n;$("perfWin").textContent=n?(w/n*100).toFixed(1)+"٪":"—";$("perfPnl").textContent=fmt(total)+" USDT";$("perfR").textContent=avgR===null?"—":avgR.toFixed(2)+"R";let groups={};closed.forEach(o=>{let k=o.symbol+" • "+o.market;(groups[k]??={n:0,w:0,pnl:0}) .n++;groups[k].w+=o.pnl>0?1:0;groups[k].pnl+=o.pnl});$("performanceBreakdown").innerHTML=Object.keys(groups).length?Object.entries(groups).map(([k,v])=>`<div class="order"><b>${escapeHTML(k)}</b><div>تعداد: ${v.n} • برد: ${(v.w/v.n*100).toFixed(1)}٪ • خالص: ${fmt(v.pnl)} USDT</div></div>`).join(""):'<div class="empty">برای محاسبه کارنامه، معاملات را ببند و نتیجه و سود/زیان واقعی را ثبت کن.</div>'}
$("orderForm").onsubmit=e=>{e.preventDefault();let o={symbol:$("symbol").value.toUpperCase(),market:$("marketType").value,side:$("side").value,entry:+$("entry").value,stop:+$("stop").value,target:+$("target").value,quantity:Number($("quantity").value)||null,status:$("orderStatus").value,created:Date.now()};if(![o.entry,o.stop,o.target].every(Number.isFinite)){alert("قیمت‌ها معتبر نیستند");return}let risk=Math.abs(o.entry-o.stop),reward=Math.abs(o.target-o.entry);if(!risk||!reward){alert("فاصله ورود، حد ضرر و هدف باید معتبر باشد.");return}o.rr=reward/risk;let a=loadOrders();a.unshift(o);localStorage.setItem(STORAGE,JSON.stringify(a));renderOrders();e.target.reset()};
$("export").onclick=()=>{let blob=new Blob([JSON.stringify({orders:loadOrders(),lastScan:localStorage.getItem("last_scan")},null,2)],{type:"application/json"}),u=URL.createObjectURL(blob),a=document.createElement("a");a.href=u;a.download="trading-analyst-backup.json";a.click();URL.revokeObjectURL(u)};
renderOrders();renderPerformance();
if("serviceWorker" in navigator && location.protocol.startsWith("http"))navigator.serviceWorker.register("./sw.js").catch(()=>{});

// Free public RSS headlines. Browser CORS is handled through a public proxy;
// proxy availability is not guaranteed, so failures are surfaced explicitly.
const NEWS_FEEDS=[
 {name:"Federal Reserve",url:"https://www.federalreserve.gov/feeds/press_all.xml",tags:["Fed","FOMC","نرخ بهره","فدرال رزرو"]},
 {name:"BLS — Inflation & Jobs",url:"https://www.bls.gov/feed/bls_latest.rss",tags:["CPI","PPI","اشتغال","تورم","NFP"]},
 {name:"EIA — Energy",url:"https://www.eia.gov/rss/press_rss.xml",tags:["نفت","ذخایر نفت","انرژی","EIA"]},
 {name:"ECB",url:"https://www.ecb.europa.eu/rss/press.html",tags:["ECB","یورو","نرخ بهره"]},
 {name:"Google News — Geopolitics",url:"https://news.google.com/rss/search?q=Iran+Israel+US+Middle+East+oil+geopolitics&hl=en-US&gl=US&ceid=US:en",tags:["ایران","اسرائیل","خاورمیانه","ژئوپلیتیک"]},
 {name:"Google News — Markets",url:"https://news.google.com/rss/search?q=Federal+Reserve+inflation+Bitcoin+gold+silver+oil+markets&hl=en-US&gl=US&ceid=US:en",tags:["فدرال رزرو","بیت‌کوین","طلا","نقره","بازار"]}
];
function cleanText(s){let d=document.createElement("div");d.innerHTML=s||"";return (d.textContent||"").trim()}
function parseRSS(xml,feed){
 let doc=new DOMParser().parseFromString(xml,"text/xml");
 if(doc.querySelector("parsererror"))throw Error("RSS XML نامعتبر است");
 return [...doc.querySelectorAll("item, entry")].slice(0,12).map(it=>{
  let title=cleanText(it.querySelector("title")?.textContent);
  let link=it.querySelector("link")?.textContent||it.querySelector("link")?.getAttribute("href")||"";
  let date=it.querySelector("pubDate")?.textContent||it.querySelector("published")?.textContent||it.querySelector("updated")?.textContent||"";
  let source=it.querySelector("source")?.textContent||feed.name;
  return {title,link,date,source,feed:feed.name};
 }).filter(x=>x.title);
}
async function loadNews(){
 const btn=$("newsRefresh");btn.disabled=true;$("newsStatus").textContent="در حال واکشی RSS عمومی؛ ممکن است بعضی منابع به‌دلیل محدودیت شبکه پاسخ ندهند…";
 let all=[],failed=[];
 for(const feed of NEWS_FEEDS){
  try{
   const target="https://api.allorigins.win/raw?url="+encodeURIComponent(feed.url);
   const r=await fetch(target,{cache:"no-store"});
   if(!r.ok)throw Error("HTTP "+r.status);
   const xml=await r.text();
   const items=parseRSS(xml,feed);
   if(!items.length)throw Error("بدون آیتم");
   all.push(...items);
  }catch(e){failed.push(feed.name)}
 }
 all.sort((a,b)=>new Date(b.date||0)-new Date(a.date||0));
 const unique=[...new Map(all.map(x=>[x.title,x])).values()].slice(0,35);
 latestNews=unique;latestNewsAt=Date.now();try{localStorage.setItem("macro_news_cache",JSON.stringify({at:latestNewsAt,items:unique}));}catch(e){}
 $("news").innerHTML=unique.length?unique.map(x=>{let impact=analyzeNewsImpact(x.title+" "+x.source);return `<div class="order"><div class="orderhead"><b>${escapeHTML(x.title)}</b><span class="pill muted">${escapeHTML(x.feed)}</span></div><div style="color:#93a5bd;margin-top:5px">${escapeHTML(x.date?new Date(x.date).toLocaleString("fa-IR"):"زمان انتشار نامشخص")} • ${escapeHTML(x.source)}</div><div class="impact"><b>اثر احتمالی:</b> ${escapeHTML(impact.level)} | <b>دارایی‌ها:</b> ${escapeHTML(impact.assets.join("، ")||"نامشخص")}<br><b>جهت سناریویی:</b> ${escapeHTML(impact.direction)} | <b>اطمینان:</b> ${impact.confidence}%<br><span>${escapeHTML(impact.reason)}</span></div>${x.link&&/^https?:\/\//i.test(x.link)?`<a href="${encodeURI(x.link)}" target="_blank" rel="noopener" style="color:#61d8bf;display:inline-block;margin-top:6px">باز کردن منبع ↗</a>`:""}</div>`}).join(""):'<div class="empty">هیچ خبری دریافت نشد. اتصال شبکه یا واسطه RSS ناموفق بود؛ خبرها بررسی‌شده محسوب نمی‌شوند.</div>';
 $("newsStatus").textContent=`خبرهای دریافت‌شده: ${unique.length} | منابع ناموفق: ${failed.length?failed.join("، "):"هیچ‌کدام"} | ${new Date().toLocaleString("fa-IR")}`;
 btn.disabled=false;
}

// Transparent, heuristic headline classifier. It identifies scenarios, not causal certainty.
function analyzeNewsImpact(text){let t=String(text||"").toLowerCase(),assets=new Set(),signals=[],reasons=[];const has=(...w)=>w.some(x=>t.includes(x));
 if(has("federal reserve","fomc","fed rate","interest rate","نرخ بهره","فدرال رزرو")){assets.add("BTC");assets.add("طلا");assets.add("نقره");assets.add("دلار");signals.push(has("cut","خفض","کاهش نرخ","rate cut","dovish")?"کاهش نرخ/لحن انبساطی می‌تواند به نفع دارایی‌های ریسکی و فلزات باشد":"لحن انقباضی/افزایش نرخ می‌تواند فشار بر دارایی‌های بدون بازده و کریپتو وارد کند");reasons.push("سیاست پولی بر نرخ‌های واقعی، دلار و نقدینگی اثر می‌گذارد.")}
 if(has("cpi","inflation","consumer prices","تورم","شاخص قیمت")){assets.add("دلار");assets.add("طلا");assets.add("BTC");signals.push("تورم بالاتر از انتظار معمولاً احتمال سیاست پولی انقباضی را بالا می‌برد؛ واکنش واقعی به اختلاف با پیش‌بینی وابسته است");reasons.push("عدد واقعی در مقایسه با پیش‌بینی مهم‌تر از خود عدد است.")}
 if(has("payroll","employment","unemployment","nfp","اشتغال","بیکاری")){assets.add("دلار");assets.add("طلا");assets.add("BTC");signals.push("بازار کار قوی می‌تواند انتظارات نرخ بهره را بالا ببرد؛ ضعف بازار کار ممکن است اثر معکوس داشته باشد");reasons.push("واکنش به جزئیات گزارش و بازنگری ماه‌های قبل نیز وابسته است.")}
 if(has("oil","crude","opec","ذخایر نفت","نفت","تولید نفت")){assets.add("WTI");assets.add("Brent");signals.push(has("inventory build","ذخایر افزایش","supply increase","production rise")?"افزایش عرضه/ذخایر می‌تواند فشار نزولی بر نفت ایجاد کند":"اختلال عرضه یا کاهش ذخایر می‌تواند ریسک صعودی نفت را افزایش دهد");reasons.push("برای تأیید باید تغییر واقعی عرضه، تقاضا و داده ذخایر بررسی شود.")}
 if(has("iran","israel","middle east","geopolit","ایران","اسرائیل","خاورمیانه","تحریم","جنگ")){assets.add("WTI");assets.add("Brent");assets.add("طلا");signals.push("افزایش تنش منطقه‌ای می‌تواند صرف ریسک نفت و تقاضای پناهگاه امن طلا را بالا ببرد؛ شدت اثر به اختلال واقعی عرضه بستگی دارد");reasons.push("تیتر ژئوپلیتیک به‌تنهایی جهت قطعی بازار را تعیین نمی‌کند.")}
 if(has("bitcoin","crypto","etf","sec","ethereum","بیت‌کوین","اتریوم","کریپتو")){assets.add("BTC");assets.add("ETH");signals.push("اثر مستقیم بر بازار رمزارز محتمل است؛ جهت به ماهیت خبر (تأیید/ورود سرمایه در برابر محدودیت/خروج سرمایه) وابسته است");reasons.push("برای طبقه‌بندی جهت، متن کامل و واکنش قیمت لازم است.")}
 if(has("gold","silver","bullion","طلا","نقره")){assets.add("طلا");assets.add("نقره");signals.push("خبر مستقیماً به فلزات گران‌بها مربوط است؛ اثر نهایی با دلار و بازده اوراق سنجیده شود");reasons.push("همبستگی‌ها در شرایط مختلف می‌توانند تغییر کنند.")}
 let level=signals.length>=3?"زیاد":signals.length===2?"متوسط":"کم/نامشخص",confidence=signals.length>=3?68:signals.length===2?56:signals.length===1?42:15;return {assets:[...assets],level,direction:signals.length?signals.join("؛ "):"اثر جهت‌دار از تیتر به‌تنهایی قابل تشخیص نیست",reason:reasons.join(" ")||"کلیدواژه کافی برای طبقه‌بندی اثر پیدا نشد؛ متن کامل خبر را بررسی کن.",confidence};}
const CALENDAR_URL="https://nfs.faireconomy.media/ff_calendar_thisweek.json";
function tehranDate(v){let d=new Date(v);return Number.isNaN(d.getTime())?"زمان نامشخص":new Intl.DateTimeFormat("fa-IR",{timeZone:"Asia/Tehran",dateStyle:"short",timeStyle:"short"}).format(d)}
async function loadCalendar(){let b=$("calendarRefresh");b.disabled=true;$("calendarStatus").textContent="در حال دریافت تقویم عمومی هفته…";try{let url="https://api.allorigins.win/raw?url="+encodeURIComponent(CALENDAR_URL),r=await fetch(url,{cache:"no-store"});if(!r.ok)throw Error("HTTP "+r.status);let data=await r.json();if(!Array.isArray(data))throw Error("ساختار داده نامعتبر");let now=Date.now(),items=data.map(x=>({date:x.date,country:x.country||"—",title:x.title||x.event||"—",impact:x.impact||"نامشخص",previous:x.previous??"—",forecast:x.forecast??"—",actual:x.actual??"—"})).filter(x=>x.date&&Number.isFinite(new Date(x.date).getTime())).sort((a,b)=>new Date(a.date)-new Date(b.date));latestCalendar=items;latestCalendarAt=Date.now();try{localStorage.setItem("macro_calendar_cache",JSON.stringify({at:latestCalendarAt,items}));}catch(e){}$("calendarRows").innerHTML=items.length?items.map(x=>`<tr><td>${escapeHTML(tehranDate(x.date))}</td><td>${escapeHTML(x.country)}</td><td>${escapeHTML(x.title)}</td><td><span class="pill ${String(x.impact).toLowerCase()==="high"?"negative":String(x.impact).toLowerCase()==="medium"?"muted":"positive"}">${escapeHTML(x.impact)}</span></td><td>${escapeHTML(x.previous)}</td><td>${escapeHTML(x.forecast)}</td><td>${escapeHTML(x.actual)}</td></tr>`).join(""):'<tr><td colspan="7">رویداد معتبری در پاسخ منبع پیدا نشد.</td></tr>';let upcoming=items.filter(x=>new Date(x.date).getTime()>=now).length;$("calendarStatus").textContent=`رویدادهای دریافت‌شده: ${items.length} | رویدادهای آینده: ${upcoming} | ساعت تهران | آخرین دریافت: ${new Date().toLocaleString("fa-IR")}`;}catch(e){$("calendarRows").innerHTML='<tr><td colspan="7">تقویم دریافت نشد؛ منبع یا واسطه عمومی در دسترس نیست. هیچ رویدادی حدس زده نشده است.</td></tr>';$ ("calendarStatus").textContent="خطا در دریافت تقویم: "+e.message}finally{b.disabled=false}}
if($("calendarRefresh"))$("calendarRefresh").onclick=loadCalendar;
// Load last-known macro data so a temporary RSS outage does not silently erase context.
try{const n=JSON.parse(localStorage.getItem("macro_news_cache")||"null");if(n&&Array.isArray(n.items)){latestNews=n.items;latestNewsAt=Number(n.at)||0;}}catch(e){}
try{const c=JSON.parse(localStorage.getItem("macro_calendar_cache")||"null");if(c&&Array.isArray(c.items)){latestCalendar=c.items;latestCalendarAt=Number(c.at)||0;}}catch(e){}
function newsDirection(item){
 const t=(item.title||"").toLowerCase();
 if(/rate cut|cuts rates|dovish|easing|خفض نرخ|کاهش نرخ|کاهش بهره|سیاست انبساطی/.test(t))return 1;
 if(/rate hike|hikes rates|hawkish|tightening|افزایش نرخ|افزایش بهره|سیاست انقباضی/.test(t))return -1;
 if(/hotter than expected|higher than forecast|inflation rises|تورم بالاتر|افزایش تورم/.test(t))return -1;
 if(/cooler than expected|below forecast|inflation falls|تورم کمتر|کاهش تورم/.test(t))return 1;
 if(/ceasefire|de-escalation|آتش.?بس|کاهش تنش/.test(t))return 1;
 if(/attack|escalation|strike|sanction|حمله|تشدید تنش|تحریم/.test(t))return -1;
 return 0;
}
function relevantNews(item,asset){
 const t=((item.title||"")+" "+(item.source||"")).toLowerCase();
 const common=/federal reserve|fomc|fed |interest rate|cpi|ppi|pce|inflation|payroll|nfp|unemployment|dollar|treasury|yield|iran|israel|middle east|geopolit|sanction|جنگ|تحریم|فدرال رزرو|تورم|اشتغال|نرخ بهره|ایران|اسرائیل/.test(t);
 if(["BTC","ETH","SOL","BNB","XRP"].includes(asset))return common||/bitcoin|ethereum|crypto|sec|etf|بیت.?کوین|اتریوم|رمزارز/.test(t);
 if(asset==="WTI")return /oil|crude|opec|eia|inventory|iran|middle east|نفت|اوپک|ذخایر|ایران|خاورمیانه/.test(t)||common;
 return common||/gold|silver|bullion|طلا|نقره/.test(t);
}
function eventRelevant(ev,asset){
 const t=((ev.title||"")+" "+(ev.country||"")).toLowerCase();
 const usd=/united states|\bus\b|usd|federal|cpi|ppi|pce|payroll|employment|interest rate|fed|امریکا|آمریکا|تورم|اشتغال|فدرال/.test(t);
 const energy=/oil|crude|eia|opec|ذخایر نفت|نفت/.test(t);
 const crypto=/crypto|bitcoin|ethereum|رمزارز|بیت.?کوین|اتریوم/.test(t);
 if(["BTC","ETH","SOL","BNB","XRP"].includes(asset))return usd||crypto;
 if(asset==="WTI")return usd||energy||/iran|middle east|ایران|خاورمیانه/.test(t);
 return usd||/gold|silver|طلا|نقره/.test(t);
}
function numericValue(v){if(v===null||v===undefined||v==="—"||v==="")return null;let m=String(v).replace(/,/g,"").match(/[-+]?[0-9]*\.?[0-9]+/);return m?Number(m[0]):null;}
function eventSurprise(ev,asset){
 const actual=numericValue(ev.actual),forecast=numericValue(ev.forecast);if(actual===null||forecast===null||actual===forecast)return 0;
 const t=((ev.title||"")+" "+(ev.country||"")).toLowerCase(),diff=actual-forecast;
 if(asset==="WTI"&&/crude|oil|petroleum|نفت|ذخایر/.test(t)&&/inventory|stock|ذخایر/.test(t))return diff>0?-1:1;
 if(/cpi|inflation|pce|ppi|تورم|شاخص قیمت/.test(t))return diff>0?-1:1;
 if(/non.?farm|payroll|employment|اشتغال/.test(t))return diff>0?-1:1;
 if(/unemployment|jobless|بیکاری/.test(t))return diff>0?1:-1;
 return 0;
}
function integrateMacro(a,asset){
 const now=Date.now(),reasons=[];let positive=0,negative=0;
 const newsFresh=latestNewsAt>0&&now-latestNewsAt<=24*3600000;
 const calFresh=latestCalendarAt>0&&now-latestCalendarAt<=24*3600000;
 const candidates=newsFresh?latestNews.filter(x=>relevantNews(x,asset)).filter(x=>{let d=new Date(x.date||0).getTime();return !Number.isFinite(d)||!d||(now-d<72*3600000&&now-d>-3600000);}).slice(0,12):[];
 for(const item of candidates){const dir=newsDirection(item);if(dir>0)positive++;if(dir<0)negative++;}
 if(candidates.length){reasons.push(`${candidates.length} تیتر مرتبط و تازه بررسی شد`);if(positive||negative)reasons.push(`سناریوی تیترها: ${positive} مثبت و ${negative} منفی؛ جهت‌گیری تیتر به‌تنهایی قطعی نیست`);else reasons.push("جهت تیترهای مرتبط از متن کوتاه قابل تشخیص نبود");}
 const allEvents=calFresh?latestCalendar:[];
 const upcoming=allEvents.map(ev=>({...ev,ms:new Date(ev.date).getTime()})).filter(ev=>Number.isFinite(ev.ms)&&ev.ms>=now&&ev.ms<=now+24*3600000&&eventRelevant(ev,asset));
 const high=upcoming.filter(ev=>String(ev.impact).toLowerCase()==="high"||/زیاد|بالا/.test(String(ev.impact)));
 const medium=upcoming.filter(ev=>String(ev.impact).toLowerCase()==="medium"||/متوسط/.test(String(ev.impact)));
 const imminent=high.filter(ev=>ev.ms-now<=2*3600000);
 const released=allEvents.map(ev=>({...ev,ms:new Date(ev.date).getTime()})).filter(ev=>Number.isFinite(ev.ms)&&ev.ms<now&&now-ev.ms<=8*3600000&&eventRelevant(ev,asset)&&ev.actual!=="—");
 let surpriseCount=0;for(const ev of released){const dir=eventSurprise(ev,asset);if(dir>0){positive++;surpriseCount++;}if(dir<0){negative++;surpriseCount++;}}
 if(surpriseCount)reasons.push(`${surpriseCount} نتیجه منتشرشده با پیش‌بینی مقایسه شد؛ جهت اثر بر اساس نوع شاخص و اختلاف واقعی/پیش‌بینی برآورد شد`);
 if(high.length)reasons.push(`${high.length} رویداد مهم مرتبط در ۲۴ ساعت آینده`);
 if(medium.length)reasons.push(`${medium.length} رویداد با اهمیت متوسط مرتبط در ۲۴ ساعت آینده`);
 if(imminent.length)reasons.push(`رویداد مهم نزدیک: ${imminent.map(x=>x.title).slice(0,2).join("، ")}`);
 const tech=a.bias;let finalBias=tech;
 if(imminent.length){finalBias="خنثی؛ انتظار تا انتشار خبر";}
 else if(positive>=2&&negative>=2){finalBias="خنثی؛ اخبار متناقض";}
 else if((positive>=2&&tech==="SELL")||(negative>=2&&tech==="BUY")){finalBias="خنثی؛ تعارض تکنیکال و خبر";}
 else if(high.length){finalBias=tech==="BUY"?"صعودی با ریسک خبر مهم":tech==="SELL"?"نزولی با ریسک خبر مهم":"خنثی/ریسک رویداد";}
 else if(medium.length){finalBias=tech==="BUY"?"صعودی با احتیاط":tech==="SELL"?"نزولی با احتیاط":"خنثی/با احتیاط";}
 const macroStatus=imminent.length?"ریسک بسیار بالا؛ WAIT تا عبور رویداد":high.length?"رویداد مهم طی ۲۴ ساعت؛ احتیاط":medium.length?"رویداد متوسط؛ احتیاط":candidates.length||surpriseCount?"خبر و داده اقتصادی مرتبط بررسی شد":"داده بنیادی تازه و کافی در دسترس نیست";
 if(!newsFresh)reasons.push("خبرخوان تازه نیست یا دریافت نشده؛ تحلیل خبر در تصمیم لحاظ نشده است");
 if(!calFresh)reasons.push("تقویم اقتصادی تازه نیست یا دریافت نشده؛ رویدادها در تصمیم لحاظ نشده‌اند");
 a.technicalBias=tech;a.bias=finalBias;a.macroStatus=macroStatus;a.macroReasons=reasons;a.macroRisk=imminent.length?"بسیار بالا":high.length?"بالا":medium.length?"متوسط":(newsFresh||calFresh)?"عادی/بدون رویداد مهم شناسایی‌شده":"نامشخص/داده تازه موجود نیست";
 a.reason="تصمیم اجرایی فعلی WAIT است. سوگیری تکنیکال با خبرها و تقویم تازه تعدیل شده؛ خبرهای متناقض یا رویداد مهم نزدیک می‌تواند از ورود جلوگیری کند. این تحلیل سناریویی است، نه پیش‌بینی قطعی.";
 return a;
}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
if($("newsRefresh"))$("newsRefresh").onclick=loadNews;
