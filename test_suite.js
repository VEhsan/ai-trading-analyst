import { DEFAULT_CONFIG, MARKET_CATALOG } from '../core/config.js';
import { analyzeMultiTimeframe } from '../engines/technical.js';
import { categorizeAndDeduplicateNews, evaluateNewsForAsset, evaluateCalendarForAsset } from '../engines/news_calendar.js';
import { calculatePositionSizing, buildTradeSignal } from '../engines/risk_execution.js';
import { buildSyntheticSeries } from '../engines/scanner.js';
import { runCausalBacktest } from '../engines/backtest_report.js';

function makeBullishTfMap(base = 95000) {
  return {
    '15m': buildSyntheticSeries(base, 65, 0.0025, 0.005, 2),
    '1h': buildSyntheticSeries(base, 65, 0.003, 0.007, 4),
    '4h': buildSyntheticSeries(base, 65, 0.0035, 0.009, 6),
    '1d': buildSyntheticSeries(base, 65, 0.004, 0.011, 8)
  };
}

function makeBearishTfMap(base = 95000) {
  return {
    '15m': buildSyntheticSeries(base, 65, -0.0025, 0.005, 1),
    '1h': buildSyntheticSeries(base, 65, -0.003, 0.007, 3),
    '4h': buildSyntheticSeries(base, 65, -0.0035, 0.009, 5),
    '1d': buildSyntheticSeries(base, 65, -0.004, 0.011, 7)
  };
}

export function runAllTests() {
  const results = [];
  const cfg = structuredClone(DEFAULT_CONFIG);
  const btcMeta = MARKET_CATALOG.find((m) => m.symbol === 'BTC/USDT');
  const goldIrMeta = MARKET_CATALOG.find((m) => m.symbol === 'GOLD_18K_IR');
  const nowIso = new Date().toISOString();

  const bullTf = makeBullishTfMap(90000);
  const mtfBull = analyzeMultiTimeframe(bullTf);
  results.push({
    name: 'موتور تحلیل تکنیکال چندتایم‌فریمی (روند صعودی)',
    passed: mtfBull.valid && mtfBull.overallBias === 'BULLISH',
    detail: `Bias=${mtfBull.overallBias}, Score=${mtfBull.score}`
  });

  const newsProc = categorizeAndDeduplicateNews([
    { title: 'جریان ورودی جدید به بازار', summary: 'گزارش نهادی نشان از افزایش تقاضا و ورود سرمایه جدید دارد.', source: 'Feed', publishedAt: nowIso, affectedAssets: ['BTC/USDT'], importance: 'زیاد', direction: 'مثبت' },
    { title: 'جریان ورودی جدید به بازار', summary: 'تکراری', source: 'Feed', publishedAt: nowIso, affectedAssets: ['BTC/USDT'], importance: 'زیاد', direction: 'مثبت' }
  ]);
  results.push({
    name: 'اعتبارسنجی و حذف تکرار اخبار',
    passed: newsProc.items.length === 1,
    detail: `باقی‌مانده: ${newsProc.items.length}`
  });

  const calEval = evaluateCalendarForAsset('BTC/USDT', [
    { country: 'US', eventName: 'CPI YoY', scheduledAt: new Date(Date.now() + 6 * 3600 * 1000).toISOString(), importance: 'بسیار زیاد', previous: '2.9%', forecast: '2.8%', actual: null, affectedAssets: ['BTC/USDT'] }
  ]);
  results.push({
    name: 'تقویم اقتصادی و عدم جعل مقدار واقعی منتشرنشده',
    passed: calEval.hasData && calEval.events[0].actual === '',
    detail: `actual="${calEval.events[0].actual}"`
  });

  const sizing = calculatePositionSizing({ balance: 145, riskPct: 0.5, entryPrice: 95000, stopLoss: 93500, marketType: 'Spot', minQty: 0.0001, qtyStep: 0.0001 });
  results.push({
    name: 'محاسبه حجم و ریسک روی موجودی 145 USDT',
    passed: sizing.valid && sizing.qty >= 0.0001,
    detail: `qty=${sizing.qty}, targetRisk=${sizing.targetRiskAmount} USDT`
  });

  const posNews = evaluateNewsForAsset('BTC/USDT', newsProc.items, []);
  const calmCal = { hasData: true, score: 80, imminentCriticalEvent: false, summaryFa: 'عادی' };
  const buySig = buildTradeSignal({
    assetMeta: btcMeta,
    marketData: { hasExecutionData: true, price: bullTf['1h'][bullTf['1h'].length - 1].close, source: 'TradingView', timestamp: nowIso },
    techAnalysis: mtfBull,
    newsEval: posNews,
    calendarEval: calmCal,
    config: cfg
  });
  results.push({
    name: 'نتیجه‌گیری قطعی صعودی/خرید از ترکیب تحلیل‌ها',
    passed: buySig.isExecutable && buySig.direction === 'LONG' && buySig.action !== 'WAIT',
    detail: `Action=${buySig.action}, Direction=${buySig.direction}`
  });

  const bearTf = makeBearishTfMap(95000);
  const mtfBear = analyzeMultiTimeframe(bearTf);
  const negNews = { hasData: true, score: 25, bias: 'BEARISH', highImpactNear: false, hasContradiction: false, summaryFa: 'اخبار منفی' };
  const sellSig = buildTradeSignal({
    assetMeta: btcMeta,
    marketData: { hasExecutionData: true, price: bearTf['1h'][bearTf['1h'].length - 1].close, source: 'TradingView', timestamp: nowIso },
    techAnalysis: mtfBear,
    newsEval: negNews,
    calendarEval: calmCal,
    config: cfg
  });
  results.push({
    name: 'نتیجه‌گیری قطعی نزولی/فروش از ترکیب تحلیل‌ها',
    passed: sellSig.isExecutable && sellSig.direction === 'SHORT' && sellSig.action !== 'WAIT',
    detail: `Action=${sellSig.action}, Direction=${sellSig.direction}`
  });

  const irSig = buildTradeSignal({
    assetMeta: goldIrMeta,
    marketData: { hasExecutionData: true, price: 48500000, source: 'Iran Gold Feed', timestamp: nowIso },
    techAnalysis: mtfBull,
    newsEval: posNews,
    calendarEval: calmCal,
    config: cfg
  });
  results.push({
    name: 'تحلیل و نتیجه‌گیری طلای ۱۸ عیار ایران',
    passed: irSig.isExecutable && Boolean(irSig.conclusionLabelFa) && irSig.action !== 'WAIT',
    detail: `${irSig.conclusionLabelFa} (${irSig.action})`
  });

  const bt = runCausalBacktest(bullTf['1h'], 145, 0.5, 1.5);
  results.push({
    name: 'بک‌تست علیتی بدون Look-ahead Bias',
    passed: bt.valid,
    detail: `Trades=${bt.totalTrades}, FinalBalance=${bt.finalBalance} USDT`
  });

  const passedCount = results.filter((r) => r.passed).length;
  return { executedAt: nowIso, total: results.length, passed: passedCount, failed: results.length - passedCount, results };
}
