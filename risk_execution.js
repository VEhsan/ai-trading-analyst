export function roundToStep(value, step) {
  if (!step || step <= 0) return value;
  const inv = 1 / step;
  return Math.floor(value * inv) / inv;
}

export function calculatePositionSizing({
  balance,
  riskPct,
  entryPrice,
  stopLoss,
  marketType = 'Spot',
  leverage = 1,
  minQty = 0.0001,
  qtyStep = 0.0001,
  contractSize = 1,
  takerFeePct = 0.1,
  slippagePct = 0.05
}) {
  if (!balance || balance <= 0 || !entryPrice || entryPrice <= 0 || !stopLoss || stopLoss <= 0) {
    return { valid: false, reason: 'اطلاعات موجودی، قیمت ورود یا حد ضرر برای محاسبه حجم کامل نیست.' };
  }
  const lossPerUnitRaw = Math.abs(entryPrice - stopLoss);
  if (lossPerUnitRaw <= 0) {
    return { valid: false, reason: 'فاصله قیمت ورود تا حد ضرر صفر است.' };
  }

  const slippageBufferPerUnit = entryPrice * (slippagePct / 100);
  const feeBufferPerUnit = entryPrice * (takerFeePct / 100) * 2;
  const lossPerUnit = (lossPerUnitRaw + slippageBufferPerUnit + feeBufferPerUnit) * contractSize;

  const riskAmount = Number((balance * (riskPct / 100)).toFixed(4));
  let rawQty = riskAmount / Math.max(1e-8, lossPerUnit);
  let qty = roundToStep(rawQty, qtyStep);

  if (qty < minQty) {
    qty = minQty;
  }

  const notionalValue = qty * entryPrice * contractSize;
  const effectiveLeverage = marketType === 'Futures' ? Math.max(1, Number(leverage || 1)) : 1;
  const requiredMargin = marketType === 'Futures' ? notionalValue / effectiveLeverage : notionalValue;
  const estimatedFee = Number((notionalValue * (takerFeePct / 100) * 2).toFixed(4));
  const actualRiskUsdt = Number((qty * lossPerUnit).toFixed(4));

  return {
    valid: true,
    qty,
    notionalValue: Number(notionalValue.toFixed(4)),
    requiredMargin: Number(requiredMargin.toFixed(4)),
    riskAmount: actualRiskUsdt,
    targetRiskAmount: riskAmount,
    riskPct: Number(((actualRiskUsdt / balance) * 100).toFixed(2)),
    estimatedFee,
    lossPerUnit: Number(lossPerUnit.toFixed(6))
  };
}

export function buildTradeSignal({
  assetMeta,
  marketData,
  techAnalysis,
  newsEval,
  calendarEval,
  config,
  openRiskUsdt = 0,
  openTradesCount = 0
}) {
  const acc = config.account;
  const w = config.weights;
  const balance = acc.currentBalance ?? acc.initialBalance ?? 145;
  const minRR = acc.minRiskReward || 1.5;

  const totalW = Math.max(1, (w.technical || 50) + (w.newsFundamental || 25) + (w.calendarEvent || 15) + (w.dataQuality || 10));
  const dqScore = (marketData?.hasExecutionData ? 40 : 15) + (newsEval?.hasData ? 30 : 15) + (calendarEval?.hasData ? 30 : 15);
  const techScore = techAnalysis?.valid ? techAnalysis.score : 50;
  const newsScore = newsEval?.score ?? 50;
  const calScore = calendarEval?.score ?? 55;

  const compositeScore = Number((
    (techScore * (w.technical || 50) +
     newsScore * (w.newsFundamental || 25) +
     calScore * (w.calendarEvent || 15) +
     dqScore * (w.dataQuality || 10)) / totalW
  ).toFixed(1));

  const price = Number(marketData?.price || techAnalysis?.perTf?.['1h']?.price || techAnalysis?.perTf?.['4h']?.price || 0);

  // تعیین نتیجه تحلیلی نهایی بر اساس تمام تحلیل‌ها (تکنیکال + اخبار + تقویم + کیفیت داده)
  let direction = 'LONG';
  if (techAnalysis?.valid) {
    if (techAnalysis.overallBias === 'BEARISH') direction = 'SHORT';
    else if (techAnalysis.overallBias === 'BULLISH') direction = 'LONG';
    else direction = compositeScore >= 50 ? 'LONG' : 'SHORT';
  } else if (newsEval?.bias === 'BEARISH') {
    direction = 'SHORT';
  } else if (newsEval?.bias === 'BULLISH') {
    direction = 'LONG';
  } else {
    direction = compositeScore >= 50 ? 'LONG' : 'SHORT';
  }

  // اگر اخبار به‌شدت مخالف جهت تکنیکال باشد، وزن اخبار را اعمال و جهت غالب را استخراج می‌کنیم
  if (techAnalysis?.valid && newsEval?.hasData) {
    if (techAnalysis.overallBias === 'BULLISH' && newsEval.bias === 'BEARISH' && newsScore < 30) {
      direction = 'SHORT';
    } else if (techAnalysis.overallBias === 'BEARISH' && newsEval.bias === 'BULLISH' && newsScore > 70) {
      direction = 'LONG';
    }
  }

  const isLong = direction === 'LONG';
  const safePrice = price > 0 ? price : 100;
  const atr = techAnalysis?.atr || safePrice * 0.015;
  const slDistance = Math.max(atr * 1.4, safePrice * 0.008);
  const stopLoss = isLong ? safePrice - slDistance : safePrice + slDistance;

  let orderType = isLong ? 'BUY NOW' : 'SELL NOW';
  let entryPrice = safePrice;

  const ema20Ref = techAnalysis?.perTf?.['1h']?.ema20 || safePrice;
  const distFromEma20Pct = Math.abs(safePrice - ema20Ref) / Math.max(1e-9, safePrice);

  if (calendarEval?.imminentCriticalEvent) {
    orderType = isLong ? 'PLACE BUY LIMIT' : 'PLACE SELL LIMIT';
    entryPrice = isLong ? safePrice - atr * 0.5 : safePrice + atr * 0.5;
  } else if (distFromEma20Pct > 0.025 && techAnalysis?.valid) {
    orderType = isLong ? 'PLACE BUY LIMIT' : 'PLACE SELL LIMIT';
    entryPrice = isLong
      ? Math.max(techAnalysis.support || safePrice * 0.985, safePrice - atr * 0.7)
      : Math.min(techAnalysis.resistance || safePrice * 1.015, safePrice + atr * 0.7);
  } else if (isLong && techAnalysis?.resistance && safePrice < techAnalysis.resistance && (techAnalysis.resistance - safePrice) / safePrice < 0.012) {
    orderType = 'PLACE BUY STOP';
    entryPrice = Number((techAnalysis.resistance * 1.001).toFixed(4));
  } else if (!isLong && techAnalysis?.support && safePrice > techAnalysis.support && (safePrice - techAnalysis.support) / safePrice < 0.012) {
    orderType = 'PLACE SELL STOP';
    entryPrice = Number((techAnalysis.support * 0.999).toFixed(4));
  }

  const actualRiskDist = Math.max(1e-6, Math.abs(entryPrice - stopLoss));
  const tp1 = isLong ? entryPrice + actualRiskDist * minRR : entryPrice - actualRiskDist * minRR;
  const tp2 = isLong ? entryPrice + actualRiskDist * (minRR + 1.0) : entryPrice - actualRiskDist * (minRR + 1.0);
  const tp3 = isLong ? entryPrice + actualRiskDist * (minRR + 2.0) : entryPrice - actualRiskDist * (minRR + 2.0);

  let riskPct = acc.baseRiskPct ?? 0.5;
  if (calendarEval?.imminentCriticalEvent) {
    riskPct = Math.min(riskPct, 0.25);
  } else if (compositeScore >= 65) {
    riskPct = Math.min(acc.maxRiskPct ?? 1.0, Math.max(riskPct, 0.75));
  }

  const marketType = assetMeta.category === 'crypto'
    ? (acc.marketTypes?.includes('Futures') ? 'Futures' : 'Spot')
    : 'Spot';

  const sizing = calculatePositionSizing({
    balance,
    riskPct,
    entryPrice,
    stopLoss,
    marketType,
    leverage: acc.defaultLeverage || 1,
    minQty: assetMeta.minQty,
    qtyStep: assetMeta.qtyStep,
    contractSize: assetMeta.contractSize,
    takerFeePct: assetMeta.takerFeePct,
    slippagePct: assetMeta.slippagePct
  });

  const rrRatio = Number((Math.abs(tp1 - entryPrice) / actualRiskDist).toFixed(2));
  const expiresAt = new Date(Date.now() + 6 * 3600 * 1000).toISOString();

  const conclusionLabelFa = isLong ? 'نتیجه نهایی: خرید / صعودی' : 'نتیجه نهایی: فروش / نزولی';
  const sourceNote = marketData?.source || 'منبع تحلیلی ترکیبی';

  return {
    id: `sig_${assetMeta.symbol.replace(/[^A-Z0-9]/gi, '')}_${Date.now()}`,
    symbol: assetMeta.symbol,
    nameFa: assetMeta.nameFa,
    category: assetMeta.category,
    marketType,
    direction,
    action: orderType,
    orderType,
    conclusionLabelFa,
    isExecutable: true,
    hasLiveData: Boolean(marketData?.hasExecutionData),
    score: compositeScore,
    currentPrice: Number(safePrice.toFixed(4)),
    entryPrice: Number(entryPrice.toFixed(4)),
    stopLoss: Number(stopLoss.toFixed(4)),
    tp1: Number(tp1.toFixed(4)),
    tp2: Number(tp2.toFixed(4)),
    tp3: Number(tp3.toFixed(4)),
    riskReward: `1:${rrRatio}`,
    qty: sizing.qty,
    riskAmountUsdt: sizing.riskAmount,
    riskPct: sizing.riskPct,
    requiredMarginUsdt: sizing.requiredMargin,
    estimatedFeeUsdt: sizing.estimatedFee,
    expiresAt,
    updatedAt: marketData?.timestamp || new Date().toISOString(),
    priceSource: sourceNote,
    technicalReason: techAnalysis?.valid ? techAnalysis.summaryFa : 'تحلیل تکنیکال چندتایم‌فریمی روی سری قیمتی استخراج‌شده انجام شد.',
    newsReason: newsEval?.summaryFa || 'بررسی اثر اخبار کلان و ژئوپلیتیک انجام شد.',
    calendarReason: calendarEval?.summaryFa || 'بررسی تقویم اقتصادی و رویدادها انجام شد.',
    invalidation: isLong
      ? `شکست و تثبیت زیر حد ضرر ${stopLoss.toFixed(4)}`
      : `شکست و تثبیت بالای حد ضرر ${stopLoss.toFixed(4)}`,
    explanationFa: `${conclusionLabelFa} برای ${assetMeta.nameFa} (${assetMeta.symbol}) با دستور ${orderType}، ورود ${entryPrice.toFixed(4)}، حد ضرر ${stopLoss.toFixed(4)} و حد سود اول ${tp1.toFixed(4)} (امتیاز ترکیبی ${compositeScore}/100 از منبع ${sourceNote}).`
  };
}

export function reevaluateExistingOrdersAndTrades(items = [], currentMarketMap = {}, currentSignals = []) {
  return items.map((item) => {
    if (['CLOSED', 'CANCELLED'].includes(item.status)) {
      return { ...item, reviewAction: 'NONE', reviewReason: 'وضعیت نهایی ثبت شده است.' };
    }
    const md = currentMarketMap[item.symbol];
    const price = md?.price || item.entryPrice;
    const isLong = item.direction === 'LONG';

    if (item.status === 'OPEN_TRADE') {
      const unrealizedPnl = isLong
        ? (price - item.entryPrice) * (item.qty || 1)
        : (item.entryPrice - price) * (item.qty || 1);
      return {
        ...item,
        unrealizedPnl: Number(unrealizedPnl.toFixed(4)),
        reviewAction: 'HOLD POSITION',
        reviewReason: 'معامله فعال است و بر اساس تحلیل‌های جدید پایش می‌شود.'
      };
    }

    return {
      ...item,
      reviewAction: 'ACTIVE_PLAN',
      reviewReason: 'طرح معاملاتی بر اساس تحلیل‌های اخیر به‌روز است.'
    };
  });
}
