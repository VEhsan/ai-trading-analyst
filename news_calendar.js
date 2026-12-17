const TOPICS = [
  { key: 'fed_fomc', label: 'فدرال رزرو و FOMC / نرخ بهره', assets: ['BTC/USDT', 'ETH/USDT', 'XAU/USD', 'XAG/USD', 'DXY', 'EUR/USD'] },
  { key: 'us_macro', label: 'شاخص‌های کلان آمریکا (CPI, PPI, PCE, NFP, بیکاری)', assets: ['BTC/USDT', 'ETH/USDT', 'XAU/USD', 'DXY'] },
  { key: 'energy_opec', label: 'انرژی، EIA و OPEC+', assets: ['WTI', 'BRENT'] },
  { key: 'geopolitics', label: 'ژئوپلیتیک، تحریم‌ها و تنش‌های منطقه‌ای', assets: ['XAU/USD', 'WTI', 'BRENT', 'BTC/USDT', 'USD_FREE_IR', 'EMAMI_COIN_IR'] },
  { key: 'crypto_flows', label: 'ETF، مقررات و جریان سرمایه رمزارز', assets: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'BNB/USDT', 'XRP/USDT'] }
];

export function categorizeAndDeduplicateNews(rawNewsList, maxAgeSeconds = 86400) {
  const now = Date.now();
  const seenKeys = new Set();
  const validItems = [];

  for (const item of rawNewsList || []) {
    const pubTime = new Date(item.publishedAt || now).getTime();
    const ageSec = Math.max(0, (now - pubTime) / 1000);
    if (ageSec > maxAgeSeconds) {
      continue;
    }

    const normTitle = (item.title || '').trim().toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '');
    const dedupKey = `${normTitle.slice(0, 45)}|${(item.source || '').toLowerCase()}`;
    if (!normTitle || seenKeys.has(dedupKey)) {
      continue;
    }
    seenKeys.add(dedupKey);

    const hasFullSummary = Boolean(item.summary && item.summary.trim().length >= 25);
    const confidence = item.confidence ?? (hasFullSummary ? 0.78 : 0.45);

    validItems.push({
      id: item.id || `news_${seenKeys.size}_${pubTime}`,
      title: item.title.trim(),
      summary: hasFullSummary ? item.summary.trim() : 'فقط تیتر خبر در دسترس است؛ از نتیجه‌گیری قطعی درباره جزئیات تأییدنشده خودداری شده است.',
      isHeadlineOnly: !hasFullSummary,
      source: item.source || 'منبع نامشخص',
      url: item.url || '',
      publishedAt: new Date(pubTime).toISOString(),
      updatedAt: new Date(item.updatedAt || pubTime).toISOString(),
      affectedAssets: Array.isArray(item.affectedAssets) && item.affectedAssets.length ? item.affectedAssets : ['BTC/USDT'],
      importance: item.importance || 'متوسط',
      direction: item.direction || 'خنثی',
      horizon: item.horizon || 'کوتاه‌مدت (۱ تا ۷ روز)',
      confidence: Number(confidence.toFixed(2))
    });
  }

  // شناسایی تضاد در اخبار مرتبط با یک دارایی
  const contradictions = [];
  const byAsset = {};
  for (const n of validItems) {
    for (const a of n.affectedAssets) {
      byAsset[a] = byAsset[a] || [];
      byAsset[a].push(n);
    }
  }
  for (const [asset, list] of Object.entries(byAsset)) {
    const hasPos = list.some((x) => x.direction === 'مثبت');
    const hasNeg = list.some((x) => x.direction === 'منفی');
    if (hasPos && hasNeg) {
      contradictions.push({ asset, count: list.length, note: `تضاد خبری روی ${asset}: هم‌زمان خبر مثبت و منفی ثبت شده است.` });
    }
  }

  return { items: validItems, contradictions, topics: TOPICS };
}

export function evaluateNewsForAsset(symbol, newsItems, contradictions = []) {
  const relevant = (newsItems || []).filter((n) => Array.isArray(n.affectedAssets) && n.affectedAssets.includes(symbol));
  const hasContradiction = contradictions.some((c) => c.asset === symbol);

  if (relevant.length === 0) {
    return {
      hasData: false,
      score: 50,
      bias: 'NEUTRAL',
      highImpactNear: false,
      hasContradiction: false,
      summaryFa: 'خبر معتبر و مستقیمی برای این نماد یافت نشد (عدم وجود خبر به معنی حذف کامل ریسک خبری نیست).'
    };
  }

  const impWeight = { 'کم': 0.5, 'متوسط': 1.0, 'زیاد': 1.6, 'بسیار زیاد': 2.3 };
  let weightedDirSum = 0;
  let totalW = 0;
  let highImpactNear = false;

  for (const item of relevant) {
    const w = (impWeight[item.importance] || 1.0) * (item.confidence || 0.6);
    const dirVal = item.direction === 'مثبت' ? 1 : item.direction === 'منفی' ? -1 : 0;
    weightedDirSum += dirVal * w;
    totalW += w;
    if (item.importance === 'بسیار زیاد' || item.importance === 'زیاد') {
      highImpactNear = true;
    }
  }

  const avgDir = totalW > 0 ? weightedDirSum / totalW : 0;
  let score = 50 + avgDir * 35;
  if (hasContradiction) {
    score = 50 + avgDir * 12; // تعدیل امتیاز به دلیل تعارض خبری
  }
  score = Math.min(95, Math.max(5, Number(score.toFixed(1))));

  let bias = 'NEUTRAL';
  if (!hasContradiction && avgDir >= 0.25) bias = 'BULLISH';
  else if (!hasContradiction && avgDir <= -0.25) bias = 'BEARISH';

  return {
    hasData: true,
    score,
    bias,
    highImpactNear,
    hasContradiction,
    count: relevant.length,
    summaryFa: `${relevant.length} خبر معتبر بررسی شد | جهت خبری: ${bias === 'BULLISH' ? 'مثبت' : bias === 'BEARISH' ? 'منفی' : 'خنثی/مختلط'}${hasContradiction ? ' (دارای تعارض خبری)' : ''}`
  };
}

export function formatTehranTime(isoStr) {
  try {
    return new Intl.DateTimeFormat('fa-IR-u-ca-persian', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).format(new Date(isoStr));
  } catch {
    return new Date(isoStr).toISOString();
  }
}

export function evaluateCalendarForAsset(symbol, events = [], windowHours = 168) {
  const now = Date.now();
  const maxMs = windowHours * 3600 * 1000;

  const upcoming = (events || [])
    .map((ev) => {
      const evTime = new Date(ev.scheduledAt).getTime();
      const diffMs = evTime - now;
      const hoursLeft = Number((diffMs / 3600000).toFixed(1));
      return {
        ...ev,
        hoursLeft,
        tehranTime: formatTehranTime(ev.scheduledAt),
        actual: ev.actual ?? '' // اگر منتشر نشده خالی می‌ماند
      };
    })
    .filter((ev) => ev.hoursLeft >= -2 && ev.hoursLeft <= windowHours)
    .filter((ev) => !ev.affectedAssets || ev.affectedAssets.length === 0 || ev.affectedAssets.includes(symbol));

  if (upcoming.length === 0) {
    return {
      hasData: false,
      score: 55,
      imminentCriticalEvent: false,
      events: [],
      summaryFa: 'رویداد اقتصادی ثبت‌شده‌ای در بازه انتخابی برای این دارایی یافت نشد.'
    };
  }

  let imminentCriticalEvent = false;
  let penalty = 0;

  for (const ev of upcoming) {
    const isHigh = ev.importance === 'بسیار زیاد' || ev.importance === 'زیاد';
    if (isHigh && Math.abs(ev.hoursLeft) <= 24) {
      imminentCriticalEvent = true;
      penalty += 25;
    } else if (isHigh && ev.hoursLeft <= 72) {
      penalty += 12;
    } else if (isHigh) {
      penalty += 5;
    }
  }

  const score = Math.max(15, Math.min(90, 80 - penalty));
  return {
    hasData: true,
    score,
    imminentCriticalEvent,
    events: upcoming,
    summaryFa: imminentCriticalEvent
      ? 'هشدار: رویداد اقتصادی بسیار مهم/مهم در کمتر از ۲۴ ساعت آینده در راه است.'
      : `${upcoming.length} رویداد اقتصادی در بازه بررسی ثبت شده است.`
  };
}
