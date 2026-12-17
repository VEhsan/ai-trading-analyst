import { MARKET_CATALOG, ORDER_TYPES } from '../core/config.js';
import { loadState, saveState, exportStateJSON, importStateJSON, createInitialState } from '../core/storage.js';
import { runMarketScan } from '../engines/scanner.js';
import { evaluatePerformanceLog } from '../engines/backtest_report.js';
import { formatTehranTime } from '../engines/news_calendar.js';
import { runAllTests } from '../tests/test_suite.js';

let appState = await loadState();
let activeTab = 'DASHBOARD';
let scheduleTimer = null;

function $(id) {
  return document.getElementById(id);
}

function renderAll() {
  saveState(appState);
  renderHeaderAndDashboard();
  renderActiveTab();
  setupScheduler();
}

function renderHeaderAndDashboard() {
  const acc = appState.config.account;
  const bal = Number(acc.currentBalance ?? acc.initialBalance ?? 145);
  const openOrders = (appState.ordersAndTrades || []).filter((o) => o.status === 'OPEN_TRADE');
  const openRiskUsdt = openOrders.reduce((s, o) => s + (Number(o.riskAmountUsdt) || 0), 0);
  const maxRiskUsdt = bal * ((acc.maxTotalOpenRiskPct ?? 2.0) / 100);
  const freeRiskUsdt = Math.max(0, Number((maxRiskUsdt - openRiskUsdt).toFixed(4)));

  const execSignals = (appState.signals || []).filter((s) => s.isExecutable);
  const bestOpp = execSignals[0] || null;

  $('kpi-balance').textContent = `${bal.toFixed(2)} ${acc.currency || 'USDT'}`;
  $('kpi-free-risk').textContent = `${freeRiskUsdt.toFixed(3)} USDT`;
  $('kpi-open-risk').textContent = `${openRiskUsdt.toFixed(3)} / ${maxRiskUsdt.toFixed(2)} USDT`;
  $('kpi-exec-signals').textContent = `${execSignals.length}`;
  $('kpi-best-opp').textContent = bestOpp
    ? `${bestOpp.symbol} — ${bestOpp.action} (امتیاز ${bestOpp.score})`
    : 'وضعیت فعلی: WAIT (بدون فرصت اجرایی معتبر)';

  $('status-last-scan').textContent = appState.lastScanAt ? formatTehranTime(appState.lastScanAt) : 'هنوز اسکن نشده';
  $('status-sources').innerHTML = `
    <span class="badge ${appState.sourceStatus.crypto.connected ? 'ok' : 'warn'}">رمزارز (LBank): ${appState.sourceStatus.crypto.connected ? 'متصل' : 'فاقد داده زنده'}</span>
    <span class="badge warn">جهانی: فاقد داده اجرایی</span>
    <span class="badge warn">ایران: فاقد داده اجرایی</span>
    <span class="badge ${appState.sourceStatus.news.connected ? 'ok' : 'warn'}">اخبار: ${appState.sourceStatus.news.connected ? 'فعال' : 'محدود/آفلاین'}</span>
  `;

  const alertsHtml = (appState.alerts || []).slice(0, 5).map((a) =>
    `<div class="alert-item"><strong>[${formatTehranTime(a.time)}]</strong> ${a.message}</div>`
  ).join('');
  $('alerts-box').innerHTML = alertsHtml || '<div class="muted">هشداری ثبت نشده است.</div>';
}

function renderSignalCard(sig) {
  const execBadge = sig.isExecutable
    ? `<span class="badge ok">${sig.action}</span>`
    : `<span class="badge neutral">WAIT</span>`;

  if (!sig.isExecutable) {
    return `
      <div class="card signal-card">
        <div class="card-head">
          <div><strong>${sig.nameFa} (${sig.symbol})</strong></div>
          ${execBadge}
        </div>
        <p class="reason-text">${sig.reasonFa}</p>
        <div class="meta-grid">
          <div><span>امتیاز ترکیبی:</span> <strong>${sig.score ?? 0}</strong></div>
          <div><span>شرط ابطال/تغییر:</span> <strong>${sig.invalidation || '-'}</strong></div>
        </div>
      </div>
    `;
  }

  return `
    <div class="card signal-card executable">
      <div class="card-head">
        <div>
          <strong>${sig.nameFa} (${sig.symbol})</strong>
          <span class="tag">${sig.marketType} | ${sig.direction}</span>
        </div>
        ${execBadge}
      </div>
      <p class="explain-fa">${sig.explanationFa}</p>
      <div class="meta-grid">
        <div><span>قیمت فعلی:</span> <strong>${sig.currentPrice}</strong></div>
        <div><span>قیمت ورود:</span> <strong>${sig.entryPrice}</strong></div>
        <div><span>حد ضرر (SL):</span> <strong class="danger-txt">${sig.stopLoss}</strong></div>
        <div><span>حد سود ۱ (TP1):</span> <strong class="ok-txt">${sig.tp1}</strong></div>
        <div><span>حد سود ۲ (TP2):</span> <strong>${sig.tp2}</strong></div>
        <div><span>حد سود ۳ (TP3):</span> <strong>${sig.tp3}</strong></div>
        <div><span>نسبت سود به زیان:</span> <strong>${sig.riskReward}</strong></div>
        <div><span>حجم پیشنهادی:</span> <strong>${sig.qty}</strong></div>
        <div><span>مقدار ریسک:</span> <strong>${sig.riskAmountUsdt} USDT (${sig.riskPct}%)</strong></div>
        <div><span>مارجین موردنیاز:</span> <strong>${sig.requiredMarginUsdt} USDT</strong></div>
        <div><span>کارمزد تخمینی:</span> <strong>${sig.estimatedFeeUsdt} USDT</strong></div>
        <div><span>انقضا:</span> <strong>${formatTehranTime(sig.expiresAt)}</strong></div>
      </div>
      <div class="sub-details">
        <div><strong>دلیل تکنیکال:</strong> ${sig.technicalReason}</div>
        <div><strong>اثر اخبار:</strong> ${sig.newsReason}</div>
        <div><strong>اثر تقویم:</strong> ${sig.calendarReason}</div>
        <div><strong>ابطال معامله:</strong> ${sig.invalidation}</div>
        <div><strong>منبع قیمت:</strong> ${sig.priceSource} (${formatTehranTime(sig.updatedAt)})</div>
      </div>
      <div class="card-actions">
        <button class="btn primary" onclick="window.promptUserOrderPlacement('${sig.id}')">ثبت در دفتر سفارش‌ها (LBank دستی)</button>
      </div>
    </div>
  `;
}

function renderActiveTab() {
  const container = $('tab-content');
  if (activeTab === 'DASHBOARD') {
    const cards = (appState.signals || []).map(renderSignalCard).join('');
    container.innerHTML = `
      <section class="section-block">
        <h2>نتیجه اسکن و سیگنال‌های دارایی‌ها</h2>
        <div class="cards-grid">${cards || '<div class="card">برای مشاهده تحلیل دارایی‌ها روی SCAN ALL MARKETS کلیک کنید.</div>'}</div>
      </section>
    `;
  } else if (activeTab === 'NEWS_CALENDAR') {
    const newsHtml = (appState.newsItems || []).map((n) => `
      <div class="card">
        <div class="card-head"><strong>${n.title}</strong><span class="badge">${n.importance} | ${n.direction}</span></div>
        <p>${n.summary}</p>
        <div class="muted">منبع: ${n.source} | زمان تهران: ${formatTehranTime(n.publishedAt)} | دارایی‌ها: ${(n.affectedAssets || []).join(', ')}</div>
      </div>
    `).join('');

    const calHtml = (appState.calendarEvents || []).map((e) => `
      <div class="card">
        <div class="card-head"><strong>${e.eventName} (${e.country})</strong><span class="badge">${e.importance}</span></div>
        <div class="meta-grid">
          <div><span>ساعت تهران:</span> <strong>${formatTehranTime(e.scheduledAt)}</strong></div>
          <div><span>قبلی:</span> <strong>${e.previous ?? '-'}</strong></div>
          <div><span>پیش‌بینی:</span> <strong>${e.forecast ?? '-'}</strong></div>
          <div><span>واقعی:</span> <strong>${e.actual || 'منتشر نشده'}</strong></div>
        </div>
      </div>
    `).join('');

    container.innerHTML = `
      <section class="section-block">
        <h2>اخبار اقتصادی و کلان معتبر</h2>
        ${newsHtml || '<div class="card">خبری ثبت نشده است. می‌توانید خبر آزمایشی/دستی اضافه کنید یا SCAN NEWS بزنید.</div>'}
        <div class="card">
          <h3>افزودن خبر دستی برای آزمایش اثر خبری</h3>
          <div class="form-row">
            <input id="manual-news-title" type="text" placeholder="عنوان خبر..." />
            <select id="manual-news-dir">
              <option value="مثبت">مثبت</option>
              <option value="منفی">منفی</option>
              <option value="خنثی">خنثی</option>
            </select>
            <select id="manual-news-imp">
              <option value="متوسط">متوسط</option>
              <option value="زیاد">زیاد</option>
              <option value="بسیار زیاد">بسیار زیاد</option>
            </select>
            <button class="btn" onclick="window.addManualNews()">ثبت خبر</button>
          </div>
        </div>
      </section>
      <section class="section-block">
        <h2>تقویم اقتصادی (ساعت تهران)</h2>
        ${calHtml || '<div class="card">رویدادی در تقویم اقتصادی ثبت نشده است.</div>'}
      </section>
    `;
  } else if (activeTab === 'ORDERS_TRADES') {
    const rows = (appState.ordersAndTrades || []).map((o) => `
      <div class="card">
        <div class="card-head">
          <strong>${o.symbol} — ${o.action} (${o.marketType})</strong>
          <span class="badge">${o.status}</span>
        </div>
        <div class="meta-grid">
          <div><span>ورود:</span> <strong>${o.entryPrice}</strong></div>
          <div><span>SL / TP1:</span> <strong>${o.stopLoss} / ${o.tp1}</strong></div>
          <div><span>حجم:</span> <strong>${o.qty}</strong></div>
          <div><span>ریسک:</span> <strong>${o.riskAmountUsdt} USDT</strong></div>
          <div><span>بررسی مجدد:</span> <strong>${o.reviewAction || '-'}</strong></div>
          <div><span>توضیح بررسی:</span> <strong>${o.reviewReason || '-'}</strong></div>
        </div>
        <div class="card-actions">
          ${o.status === 'PENDING_USER_CONFIRM' ? `<button class="btn primary" onclick="window.markOrderPlaced('${o.id}')">ثبت شد در LBank</button>` : ''}
          ${o.status === 'ACTIVE_ORDER' ? `<button class="btn" onclick="window.markOrderFilled('${o.id}')">تبدیل به معامله باز</button>` : ''}
          ${o.status !== 'CLOSED' && o.status !== 'CANCELLED' ? `<button class="btn danger" onclick="window.closeOrderOrTrade('${o.id}')">بستن / لغو</button>` : ''}
        </div>
      </div>
    `).join('');

    container.innerHTML = `
      <section class="section-block">
        <h2>دفتر سفارش‌ها و معاملات باز</h2>
        ${rows || '<div class="card">هیچ سفارش یا معامله‌ای در دفتر ثبت نشده است.</div>'}
      </section>
    `;
  } else if (activeTab === 'PERFORMANCE') {
    const perf = evaluatePerformanceLog(appState.performanceLog || []);
    const testRes = appState.testResults;
    const testHtml = testRes
      ? testRes.results.map((t) => `<div class="test-row ${t.passed ? 'pass' : 'fail'}"><span>${t.passed ? '✅' : '❌'} ${t.name}</span><small>${t.detail}</small></div>`).join('')
      : '<div class="muted">تست‌ها هنوز اجرا نشده‌اند.</div>';

    container.innerHTML = `
      <section class="section-block">
        <h2>گزارش عملکرد معاملات واقعی (جدا از سیگنال آزمایشی)</h2>
        <div class="meta-grid card">
          <div><span>تعداد معاملات:</span> <strong>${perf.totalTrades}</strong></div>
          <div><span>درصد موفقیت:</span> <strong>${perf.winRatePct}%</strong></div>
          <div><span>Profit Factor:</span> <strong>${perf.profitFactor}</strong></div>
          <div><span>Expectancy:</span> <strong>${perf.expectancyUsdt} USDT</strong></div>
          <div><span>میانگین R Multiple:</span> <strong>${perf.avgRMultiple}R</strong></div>
          <div><span>بیشترین افت سرمایه:</span> <strong>${perf.maxDrawdownUsdt} USDT</strong></div>
        </div>
      </section>
      <section class="section-block">
        <h2>گزارش تست قابلیت‌ها و سناریوها</h2>
        <div class="card">
          <button class="btn primary" onclick="window.triggerTestSuite()">اجرای تست‌های نسخه ۵</button>
          <div class="test-list">${testHtml}</div>
        </div>
      </section>
    `;
  } else if (activeTab === 'SETTINGS') {
    const acc = appState.config.account;
    const w = appState.config.weights;
    const sch = appState.config.schedule;
    container.innerHTML = `
      <section class="section-block">
        <h2>تنظیمات حساب، مدیریت ریسک و وزن‌دهی</h2>
        <div class="card form-grid">
          <label>موجودی فعلی (USDT): <input id="cfg-bal" type="number" step="0.1" value="${acc.currentBalance ?? acc.initialBalance}" /></label>
          <label>اهرم اولیه (Futures): <input id="cfg-lev" type="number" min="1" max="125" value="${acc.defaultLeverage}" /></label>
          <label>ریسک پایه هر معامله (%): <input id="cfg-base-risk" type="number" step="0.1" value="${acc.baseRiskPct}" /></label>
          <label>حداکثر ریسک هر معامله (%): <input id="cfg-max-risk" type="number" step="0.1" value="${acc.maxRiskPct}" /></label>
          <label>حداکثر مجموع ریسک باز (%): <input id="cfg-total-risk" type="number" step="0.1" value="${acc.maxTotalOpenRiskPct}" /></label>
          <label>حداکثر تعداد معاملات باز: <input id="cfg-max-open" type="number" min="1" max="10" value="${acc.maxOpenTrades}" /></label>
          <label>حداقل نسبت سود به زیان (R:R): <input id="cfg-min-rr" type="number" step="0.1" value="${acc.minRiskReward}" /></label>
          <label>وزن تکنیکال (%): <input id="cfg-w-tech" type="number" value="${w.technical}" /></label>
          <label>وزن اخبار (%): <input id="cfg-w-news" type="number" value="${w.newsFundamental}" /></label>
          <label>وزن تقویم (%): <input id="cfg-w-cal" type="number" value="${w.calendarEvent}" /></label>
          <label>وزن کیفیت داده (%): <input id="cfg-w-dq" type="number" value="${w.dataQuality}" /></label>
          <label>ساعت‌های اسکن تهران (با کاما): <input id="cfg-slots" type="text" value="${(sch.slots || []).join(',')}" /></label>
        </div>
        <div class="card-actions">
          <button class="btn primary" onclick="window.saveSettingsForm()">ذخیره تنظیمات</button>
          <button class="btn" onclick="window.downloadBackupJSON()">خروجی پشتیبان JSON</button>
          <button class="btn danger" onclick="window.resetAllData()">بازنشانی کامل</button>
        </div>
      </section>
    `;
  }
}

window.promptUserOrderPlacement = function (signalId) {
  const sig = (appState.signals || []).find((s) => s.id === signalId);
  if (!sig) return;
  const confirmed = window.confirm(
    `دستور ${sig.action} برای ${sig.symbol} با حجم ${sig.qty} و ورود ${sig.entryPrice} آماده است.\nآیا این سفارش را در LBank ثبت کرده‌اید تا در دفتر سفارش‌ها پیگیری شود؟`
  );
  appState.ordersAndTrades = appState.ordersAndTrades || [];
  appState.ordersAndTrades.unshift({
    ...sig,
    orderId: `ord_${Date.now()}`,
    status: confirmed ? 'ACTIVE_ORDER' : 'PENDING_USER_CONFIRM',
    placedInLbankByUser: confirmed,
    createdAt: new Date().toISOString()
  });
  renderAll();
};

window.markOrderPlaced = function (orderId) {
  const item = (appState.ordersAndTrades || []).find((o) => o.id === orderId || o.orderId === orderId);
  if (item) {
    item.status = 'ACTIVE_ORDER';
    item.placedInLbankByUser = true;
    renderAll();
  }
};

window.markOrderFilled = function (orderId) {
  const item = (appState.ordersAndTrades || []).find((o) => o.id === orderId || o.orderId === orderId);
  if (item) {
    item.status = 'OPEN_TRADE';
    renderAll();
  }
};

window.closeOrderOrTrade = function (orderId) {
  const item = (appState.ordersAndTrades || []).find((o) => o.id === orderId || o.orderId === orderId);
  if (item) {
    item.status = 'CLOSED';
    item.closedAt = new Date().toISOString();
    appState.performanceLog = appState.performanceLog || [];
    appState.performanceLog.push({
      id: `perf_${Date.now()}`,
      symbol: item.symbol,
      marketType: item.marketType,
      timeframe: '1h',
      pnlUsdt: item.unrealizedPnl || 0,
      rMultiple: 0,
      outcome: (item.unrealizedPnl || 0) >= 0 ? 'WIN' : 'LOSS',
      newsDriven: false,
      isDemo: false
    });
    renderAll();
  }
};

window.addManualNews = function () {
  const title = $('manual-news-title')?.value?.trim();
  if (!title) return;
  const dir = $('manual-news-dir')?.value || 'خنثی';
  const imp = $('manual-news-imp')?.value || 'متوسط';
  appState.newsItems = appState.newsItems || [];
  appState.newsItems.unshift({
    id: `man_${Date.now()}`,
    title,
    summary: `خبر ثبت‌شده توسط کاربر با جهت ${dir} و اهمیت ${imp} برای بررسی اثرگذاری روی تصمیم معاملاتی.`,
    source: 'ثبت دستی کاربر',
    url: '',
    publishedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    affectedAssets: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'BNB/USDT', 'XRP/USDT'],
    importance: imp,
    direction: dir,
    horizon: 'کوتاه‌مدت',
    confidence: 0.8
  });
  renderAll();
};

window.saveSettingsForm = function () {
  appState.config.account.currentBalance = Number($('cfg-bal').value) || 145;
  appState.config.account.defaultLeverage = Number($('cfg-lev').value) || 1;
  appState.config.account.baseRiskPct = Number($('cfg-base-risk').value) || 0.5;
  appState.config.account.maxRiskPct = Number($('cfg-max-risk').value) || 1.0;
  appState.config.account.maxTotalOpenRiskPct = Number($('cfg-total-risk').value) || 2.0;
  appState.config.account.maxOpenTrades = Number($('cfg-max-open').value) || 1;
  appState.config.account.minRiskReward = Number($('cfg-min-rr').value) || 2.0;
  appState.config.weights.technical = Number($('cfg-w-tech').value) || 50;
  appState.config.weights.newsFundamental = Number($('cfg-w-news').value) || 25;
  appState.config.weights.calendarEvent = Number($('cfg-w-cal').value) || 15;
  appState.config.weights.dataQuality = Number($('cfg-w-dq').value) || 10;
  appState.config.schedule.slots = $('cfg-slots').value.split(',').map((s) => s.trim()).filter(Boolean);
  renderAll();
};

window.downloadBackupJSON = function () {
  const blob = new Blob([exportStateJSON(appState)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `ai-trading-analyst-v5-backup-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
};

window.resetAllData = function () {
  appState = createInitialState();
  renderAll();
};

window.triggerTestSuite = function () {
  appState.testResults = runAllTests();
  renderAll();
};

function setupScheduler() {
  if (scheduleTimer) clearInterval(scheduleTimer);
  scheduleTimer = setInterval(async () => {
    const slots = appState.config?.schedule?.slots || [];
    const nowTehran = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Tehran',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    }).format(new Date());
    if (slots.includes(nowTehran)) {
      appState = await runMarketScan(appState, 'ALL');
      renderAll();
    }
  }, 60000);
}

function bindButtons() {
  $('btn-scan-all').onclick = async () => { appState = await runMarketScan(appState, 'ALL'); renderAll(); };
  $('btn-scan-crypto').onclick = async () => { appState = await runMarketScan(appState, 'CRYPTO'); renderAll(); };
  $('btn-scan-commodities').onclick = async () => { appState = await runMarketScan(appState, 'COMMODITIES'); renderAll(); };
  $('btn-scan-news').onclick = async () => { appState = await runMarketScan(appState, 'ALL'); activeTab = 'NEWS_CALENDAR'; renderAll(); };
  $('btn-calendar').onclick = () => { activeTab = 'NEWS_CALENDAR'; renderAll(); };
  $('btn-open-positions').onclick = () => { activeTab = 'ORDERS_TRADES'; renderAll(); };
  $('btn-order-tracker').onclick = () => { activeTab = 'ORDERS_TRADES'; renderAll(); };
  $('btn-trade-history').onclick = () => { activeTab = 'PERFORMANCE'; renderAll(); };
  $('btn-risk-mgmt').onclick = () => { activeTab = 'SETTINGS'; renderAll(); };
  $('btn-settings').onclick = () => { activeTab = 'SETTINGS'; renderAll(); };
  $('btn-dashboard').onclick = () => { activeTab = 'DASHBOARD'; renderAll(); };
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW register:', e));
  });
}

bindButtons();
if (!appState.testResults) {
  appState.testResults = runAllTests();
}
renderAll();
