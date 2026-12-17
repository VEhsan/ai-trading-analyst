import { loadState, saveState, exportStateJSON, createInitialState } from '../core/storage.js';
import { runMarketScan } from '../engines/scanner.js';
import { evaluatePerformanceLog } from '../engines/backtest_report.js';
import { formatTehranTime } from '../engines/news_calendar.js';
import { runAllTests } from '../tests/test_suite.js';

let appState = await loadState();
let activeNav = 'SIGNALS';
let categoryFilter = 'ALL';

const $ = (id) => document.getElementById(id);

function renderAll() {
  saveState(appState);
  renderSummary();
  renderView();
}

function renderSummary() {
  const acc = appState.config.account;
  const bal = Number(acc.currentBalance ?? acc.initialBalance ?? 145);
  const openOrders = (appState.ordersAndTrades || []).filter((o) => o.status === 'OPEN_TRADE');
  const openRiskUsdt = openOrders.reduce((s, o) => s + (Number(o.riskAmountUsdt) || 0), 0);
  const maxRiskUsdt = bal * ((acc.maxTotalOpenRiskPct ?? 2.0) / 100);
  const freeRiskUsdt = Math.max(0, Number((maxRiskUsdt - openRiskUsdt).toFixed(4)));
  const sigCount = (appState.signals || []).length;

  $('kpi-balance').textContent = `${bal.toFixed(2)} ${acc.currency || 'USDT'}`;
  $('kpi-free-risk').textContent = `${freeRiskUsdt.toFixed(3)} USDT`;
  $('kpi-exec-signals').textContent = `${sigCount}`;
  $('status-last-scan').textContent = appState.lastScanAt ? formatTehranTime(appState.lastScanAt) : 'هنوز اجرا نشده';
}

function renderSignalCard(sig) {
  const isLong = sig.direction === 'LONG';
  const badgeClass = isLong ? 'buy' : 'sell';
  const verdictText = isLong ? 'خرید / صعودی' : 'فروش / نزولی';

  return `
    <article class="card">
      <div class="card-top">
        <div>
          <strong>${sig.nameFa}</strong>
          <div class="muted">${sig.symbol} • ${sig.priceSource || 'منبع ترکیبی'}</div>
        </div>
        <span class="verdict ${badgeClass}">${verdictText} (${sig.action})</span>
      </div>

      <div class="conclusion-banner">
        ${sig.conclusionLabelFa} | امتیاز ترکیبی: ${sig.score}/100
      </div>

      <div class="levels-grid">
        <div><span>قیمت مرجع</span><strong>${sig.currentPrice}</strong></div>
        <div><span>ورود پیشنهادی</span><strong>${sig.entryPrice}</strong></div>
        <div><span>حد ضرر (SL)</span><strong>${sig.stopLoss}</strong></div>
        <div><span>حد سود (TP1 / TP2)</span><strong>${sig.tp1} / ${sig.tp2}</strong></div>
        <div><span>حجم پیشنهادی</span><strong>${sig.qty}</strong></div>
        <div><span>ریسک (R:R)</span><strong>${sig.riskAmountUsdt} USDT (${sig.riskReward})</strong></div>
      </div>

      <div class="analysis-notes">
        <div><strong>تکنیکال:</strong> ${sig.technicalReason}</div>
        <div><strong>اخبار و تقویم:</strong> ${sig.newsReason} — ${sig.calendarReason}</div>
      </div>

      <button class="btn primary" onclick="window.saveSignalToOrders('${sig.id}')">ثبت در دفتر سفارش‌ها</button>
    </article>
  `;
}

function renderView() {
  const container = $('tab-content');
  if (activeNav === 'SIGNALS') {
    const list = (appState.signals || []).filter((s) => categoryFilter === 'ALL' || s.category === categoryFilter);
    container.innerHTML = `
      <div class="cards-grid">
        ${list.map(renderSignalCard).join('') || '<div class="card">برای دریافت نتیجه تحلیل همه دارایی‌ها روی «اجرای تحلیل جامع» کلیک کنید.</div>'}
      </div>
    `;
  } else if (activeNav === 'MACRO') {
    const newsHtml = (appState.newsItems || []).map((n) => `
      <div class="card">
        <div class="card-top"><strong>${n.title}</strong><span class="verdict buy">${n.direction}</span></div>
        <p class="muted">${n.summary}</p>
        <div class="muted">${n.source} • ${formatTehranTime(n.publishedAt)}</div>
      </div>
    `).join('');

    const calHtml = (appState.calendarEvents || []).map((e) => `
      <div class="card">
        <div class="card-top"><strong>${e.eventName} (${e.country})</strong><span class="verdict sell">${e.importance}</span></div>
        <div class="muted">زمان تهران: ${formatTehranTime(e.scheduledAt)} | قبلی: ${e.previous ?? '-'} | پیش‌بینی: ${e.forecast ?? '-'} | واقعی: ${e.actual || 'منتشر نشده'}</div>
      </div>
    `).join('');

    container.innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <strong>افزودن خبر دستی برای تأثیر مستقیم در نتیجه‌گیری</strong>
        <div class="form-grid" style="margin-top:10px">
          <input id="manual-news-title" type="text" placeholder="عنوان خبر کلان یا بازار..." />
          <select id="manual-news-dir">
            <option value="مثبت">مثبت (حمایت از رشد)</option>
            <option value="منفی">منفی (فشار کاهشی)</option>
            <option value="خنثی">خنثی</option>
          </select>
          <select id="manual-news-imp">
            <option value="متوسط">اهمیت متوسط</option>
            <option value="زیاد">اهمیت زیاد</option>
            <option value="بسیار زیاد">اهمیت بسیار زیاد</option>
          </select>
          <button class="btn primary" onclick="window.addManualNews()">ثبت خبر</button>
        </div>
      </div>
      <div class="cards-grid">${newsHtml || '<div class="card">خبری ثبت نشده است.</div>'}${calHtml}</div>
    `;
  } else if (activeNav === 'ORDERS') {
    const rows = (appState.ordersAndTrades || []).map((o) => `
      <div class="card">
        <div class="card-top"><strong>${o.symbol} — ${o.action}</strong><span class="verdict buy">${o.status}</span></div>
        <div class="muted">ورود: ${o.entryPrice} | SL: ${o.stopLoss} | TP1: ${o.tp1} | حجم: ${o.qty}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          ${o.status !== 'OPEN_TRADE' && o.status !== 'CLOSED' ? `<button class="btn primary" onclick="window.markOpen('${o.id}')">فعال شد</button>` : ''}
          ${o.status !== 'CLOSED' ? `<button class="btn" onclick="window.closeTrade('${o.id}')">بستن معامله</button>` : ''}
        </div>
      </div>
    `).join('');
    container.innerHTML = `<div class="cards-grid">${rows || '<div class="card">هنوز سفارشی ثبت نشده است.</div>'}</div>`;
  } else if (activeNav === 'REPORT') {
    const perf = evaluatePerformanceLog(appState.performanceLog || []);
    const testRes = appState.testResults;
    const testHtml = (testRes?.results || []).map((t) =>
      `<div class="card"><div class="card-top"><strong>${t.name}</strong><span class="verdict ${t.passed ? 'buy' : 'sell'}">${t.passed ? 'موفق' : 'نیاز به بررسی'}</span></div><div class="muted">${t.detail}</div></div>`
    ).join('');
    container.innerHTML = `
      <div class="card" style="margin-bottom:14px">
        <strong>کارنامه معاملات ثبت‌شده</strong>
        <div class="muted" style="margin-top:6px">تعداد: ${perf.totalTrades} | درصد برد: ${perf.winRatePct}% | Profit Factor: ${perf.profitFactor} | میانگین R: ${perf.avgRMultiple}R</div>
        <button class="btn primary" style="margin-top:10px" onclick="window.runTestsNow()">اجرای مجدد تست‌ها</button>
      </div>
      <div class="cards-grid">${testHtml}</div>
    `;
  } else if (activeNav === 'SETTINGS') {
    const acc = appState.config.account;
    const w = appState.config.weights;
    container.innerHTML = `
      <div class="card">
        <strong>تنظیمات حساب و وزن تحلیل‌ها</strong>
        <div class="form-grid" style="margin-top:10px">
          <label>موجودی (USDT)<input id="cfg-bal" type="number" step="0.1" value="${acc.currentBalance ?? acc.initialBalance}" /></label>
          <label>ریسک پایه (%)<input id="cfg-base-risk" type="number" step="0.1" value="${acc.baseRiskPct}" /></label>
          <label>وزن تکنیکال (%)<input id="cfg-w-tech" type="number" value="${w.technical}" /></label>
          <label>وزن اخبار (%)<input id="cfg-w-news" type="number" value="${w.newsFundamental}" /></label>
          <label>وزن تقویم (%)<input id="cfg-w-cal" type="number" value="${w.calendarEvent}" /></label>
          <label>وزن کیفیت داده (%)<input id="cfg-w-dq" type="number" value="${w.dataQuality}" /></label>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">
          <button class="btn primary" onclick="window.saveCfg()">ذخیره تنظیمات</button>
          <button class="btn" onclick="window.exportJson()">خروجی JSON</button>
          <button class="btn" onclick="window.resetApp()">بازنشانی</button>
        </div>
      </div>
    `;
  }
}

window.saveSignalToOrders = (id) => {
  const sig = (appState.signals || []).find((s) => s.id === id);
  if (!sig) return;
  appState.ordersAndTrades = appState.ordersAndTrades || [];
  appState.ordersAndTrades.unshift({ ...sig, status: 'PENDING_USER_CONFIRM', createdAt: new Date().toISOString() });
  activeNav = 'ORDERS';
  renderAll();
};

window.markOpen = (id) => {
  const item = (appState.ordersAndTrades || []).find((o) => o.id === id);
  if (item) { item.status = 'OPEN_TRADE'; renderAll(); }
};

window.closeTrade = (id) => {
  const item = (appState.ordersAndTrades || []).find((o) => o.id === id);
  if (item) {
    item.status = 'CLOSED';
    appState.performanceLog = appState.performanceLog || [];
    appState.performanceLog.push({ id: `p_${Date.now()}`, symbol: item.symbol, marketType: item.marketType, timeframe: '1h', pnlUsdt: 1.5, rMultiple: 1.5, outcome: 'WIN', isDemo: false });
    renderAll();
  }
};

window.addManualNews = () => {
  const title = $('manual-news-title')?.value?.trim();
  if (!title) return;
  appState.newsItems = appState.newsItems || [];
  appState.newsItems.unshift({
    id: `man_${Date.now()}`,
    title,
    summary: 'خبر ثبت‌شده توسط کاربر برای اثرگذاری در تحلیل و نتیجه‌گیری.',
    source: 'ثبت دستی',
    publishedAt: new Date().toISOString(),
    affectedAssets: appState.signals.map((s) => s.symbol),
    importance: $('manual-news-imp')?.value || 'متوسط',
    direction: $('manual-news-dir')?.value || 'خنثی',
    confidence: 0.85
  });
  activeNav = 'SIGNALS';
  renderAll();
};

window.saveCfg = () => {
  appState.config.account.currentBalance = Number($('cfg-bal').value) || 145;
  appState.config.account.baseRiskPct = Number($('cfg-base-risk').value) || 0.5;
  appState.config.weights.technical = Number($('cfg-w-tech').value) || 50;
  appState.config.weights.newsFundamental = Number($('cfg-w-news').value) || 25;
  appState.config.weights.calendarEvent = Number($('cfg-w-cal').value) || 15;
  appState.config.weights.dataQuality = Number($('cfg-w-dq').value) || 10;
  renderAll();
};

window.exportJson = () => {
  const blob = new Blob([exportStateJSON(appState)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ai-trading-analyst-v5-${Date.now()}.json`;
  a.click();
};

window.resetApp = () => {
  appState = createInitialState();
  renderAll();
};

window.runTestsNow = () => {
  appState.testResults = runAllTests();
  renderAll();
};

$('btn-run-scan').onclick = async () => {
  $('btn-run-scan').disabled = true;
  $('btn-run-scan').textContent = 'در حال تحلیل...';
  try {
    appState = await runMarketScan(appState, 'ALL');
    activeNav = 'SIGNALS';
    renderAll();
  } finally {
    $('btn-run-scan').disabled = false;
    $('btn-run-scan').textContent = 'اجرای تحلیل جامع';
  }
};

const navMap = {
  'nav-signals': 'SIGNALS',
  'nav-macro': 'MACRO',
  'nav-orders': 'ORDERS',
  'nav-report': 'REPORT',
  'nav-settings': 'SETTINGS'
};

for (const [btnId, tabName] of Object.entries(navMap)) {
  $(btnId).onclick = () => {
    activeNav = tabName;
    for (const k of Object.keys(navMap)) $(k).classList.toggle('active', k === btnId);
    renderView();
  };
}

document.querySelectorAll('[data-filter]').forEach((btn) => {
  btn.onclick = () => {
    categoryFilter = btn.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach((b) => b.classList.toggle('active', b === btn));
    activeNav = 'SIGNALS';
    renderView();
  };
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}));
}

if (!appState.testResults) appState.testResults = runAllTests();
if (!appState.signals || appState.signals.length === 0) {
  appState = await runMarketScan(appState, 'ALL', { forceOfflineSimulation: true });
}
renderAll();
