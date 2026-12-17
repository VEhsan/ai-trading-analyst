export function calcEMA(values, period) {
  if (!Array.isArray(values) || values.length === 0) return [];
  const k = 2 / (period + 1);
  const ema = [values[0]];
  for (let i = 1; i < values.length; i++) {
    ema.push(values[i] * k + ema[i - 1] * (1 - k));
  }
  return ema;
}

export function calcRSI(closes, period = 14) {
  if (!Array.isArray(closes) || closes.length <= period) {
    return closes.map(() => 50);
  }
  const rsi = new Array(closes.length).fill(50);
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses += Math.abs(diff);
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  rsi[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    rsi[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return rsi;
}

export function calcMACD(closes, fast = 12, slow = 26, signal = 9) {
  const emaFast = calcEMA(closes, fast);
  const emaSlow = calcEMA(closes, slow);
  const macdLine = closes.map((_, i) => (emaFast[i] ?? 0) - (emaSlow[i] ?? 0));
  const signalLine = calcEMA(macdLine, signal);
  const histogram = macdLine.map((m, i) => m - (signalLine[i] ?? 0));
  return { macdLine, signalLine, histogram };
}

export function calcATR(candles, period = 14) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const trs = candles.map((c, i) => {
    if (i === 0) return c.high - c.low;
    const prevClose = candles[i - 1].close;
    return Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
  });
  const atr = [];
  let sum = 0;
  for (let i = 0; i < trs.length; i++) {
    if (i < period) {
      sum += trs[i];
      atr.push(sum / (i + 1));
    } else {
      atr.push((atr[i - 1] * (period - 1) + trs[i]) / period);
    }
  }
  return atr;
}

export function calcBollingerBands(closes, period = 20, mult = 2) {
  return closes.map((_, i) => {
    const start = Math.max(0, i - period + 1);
    const slice = closes.slice(start, i + 1);
    const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
    const variance = slice.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / slice.length;
    const std = Math.sqrt(variance);
    return {
      middle: mean,
      upper: mean + mult * std,
      lower: mean - mult * std
    };
  });
}

export function calcIchimoku(candles) {
  const tenkanPeriod = 9, kijunPeriod = 26, senkouBPeriod = 52;
  const rangeMid = (slice) => {
    if (!slice.length) return 0;
    let hi = -Infinity, lo = Infinity;
    for (const c of slice) {
      if (c.high > hi) hi = c.high;
      if (c.low < lo) lo = c.low;
    }
    return (hi + lo) / 2;
  };
  return candles.map((_, i) => {
    const tenkan = rangeMid(candles.slice(Math.max(0, i - tenkanPeriod + 1), i + 1));
    const kijun = rangeMid(candles.slice(Math.max(0, i - kijunPeriod + 1), i + 1));
    const senkouA = (tenkan + kijun) / 2;
    const senkouB = rangeMid(candles.slice(Math.max(0, i - senkouBPeriod + 1), i + 1));
    return { tenkan, kijun, senkouA, senkouB };
  });
}

export function detectSwingsAndStructure(candles) {
  const highs = [];
  const lows = [];
  for (let i = 1; i < candles.length - 1; i++) {
    if (candles[i].high >= candles[i - 1].high && candles[i].high >= candles[i + 1].high) {
      highs.push({ index: i, price: candles[i].high });
    }
    if (candles[i].low <= candles[i - 1].low && candles[i].low <= candles[i + 1].low) {
      lows.push({ index: i, price: candles[i].low });
    }
  }

  const lastTwoHighs = highs.slice(-2);
  const lastTwoLows = lows.slice(-2);
  const isHH = lastTwoHighs.length === 2 && lastTwoHighs[1].price > lastTwoHighs[0].price;
  const isLH = lastTwoHighs.length === 2 && lastTwoHighs[1].price < lastTwoHighs[0].price;
  const isHL = lastTwoLows.length === 2 && lastTwoLows[1].price > lastTwoLows[0].price;
  const isLL = lastTwoLows.length === 2 && lastTwoLows[1].price < lastTwoLows[0].price;

  let structure = 'RANGING';
  if (isHH && isHL) structure = 'BULLISH_HH_HL';
  else if (isLH && isLL) structure = 'BEARISH_LH_LL';

  const lastClose = candles[candles.length - 1]?.close ?? 0;
  const prevSwingHigh = highs.length ? highs[highs.length - 1].price : lastClose;
  const prevSwingLow = lows.length ? lows[lows.length - 1].price : lastClose;

  let bos = 'NONE';
  let choch = 'NONE';
  if (lastClose > prevSwingHigh) {
    bos = 'BULLISH_BOS';
    if (structure === 'BEARISH_LH_LL') choch = 'BULLISH_CHOCH';
  } else if (lastClose < prevSwingLow) {
    bos = 'BEARISH_BOS';
    if (structure === 'BULLISH_HH_HL') choch = 'BEARISH_CHOCH';
  }

  return {
    structure,
    bos,
    choch,
    support: prevSwingLow,
    resistance: prevSwingHigh,
    lastSwingHigh: prevSwingHigh,
    lastSwingLow: prevSwingLow
  };
}

export function detectDivergenceAndPatterns(candles, rsi) {
  const n = candles.length;
  let divergence = 'NONE';
  if (n >= 6) {
    const p1 = candles[n - 5].close, p2 = candles[n - 1].close;
    const r1 = rsi[n - 5], r2 = rsi[n - 1];
    if (p2 < p1 && r2 > r1 + 4) divergence = 'BULLISH_DIVERGENCE';
    else if (p2 > p1 && r2 < r1 - 4) divergence = 'BEARISH_DIVERGENCE';
  }

  let candlePattern = 'NONE';
  if (n >= 2) {
    const prev = candles[n - 2];
    const curr = candles[n - 1];
    const bodyCurr = Math.abs(curr.close - curr.open);
    const rangeCurr = Math.max(1e-9, curr.high - curr.low);
    const lowerWick = Math.min(curr.open, curr.close) - curr.low;
    const upperWick = curr.high - Math.max(curr.open, curr.close);

    if (prev.close < prev.open && curr.close > curr.open && curr.close >= prev.open && curr.open <= prev.close) {
      candlePattern = 'BULLISH_ENGULFING';
    } else if (prev.close > prev.open && curr.close < curr.open && curr.open >= prev.close && curr.close <= prev.open) {
      candlePattern = 'BEARISH_ENGULFING';
    } else if (lowerWick > bodyCurr * 2 && upperWick < bodyCurr * 0.6 && curr.close > curr.open) {
      candlePattern = 'HAMMER_BULLISH';
    } else if (upperWick > bodyCurr * 2 && lowerWick < bodyCurr * 0.6 && curr.close < curr.open) {
      candlePattern = 'SHOOTING_STAR_BEARISH';
    } else if (bodyCurr / rangeCurr < 0.12) {
      candlePattern = 'DOJI';
    }
  }
  return { divergence, candlePattern };
}

export function analyzeSingleTimeframe(candles) {
  if (!Array.isArray(candles) || candles.length < 25) {
    return { valid: false, reason: 'تعداد کندل‌ها برای تحلیل تکنیکال کافی نیست.' };
  }
  const closes = candles.map((c) => c.close);
  const volumes = candles.map((c) => c.volume || 0);
  const ema20 = calcEMA(closes, 20);
  const ema50 = calcEMA(closes, 50);
  const ema200 = calcEMA(closes, Math.min(200, closes.length));
  const rsi = calcRSI(closes, 14);
  const macd = calcMACD(closes, 12, 26, 9);
  const atr = calcATR(candles, 14);
  const bb = calcBollingerBands(closes, 20, 2);
  const ichimoku = calcIchimoku(candles);
  const struct = detectSwingsAndStructure(candles);
  const divPat = detectDivergenceAndPatterns(candles, rsi);

  const i = closes.length - 1;
  const price = closes[i];
  const e20 = ema20[i], e50 = ema50[i], e200 = ema200[i];
  const currRsi = rsi[i];
  const currHist = macd.histogram[i];
  const prevHist = macd.histogram[i - 1] ?? 0;
  const currAtr = atr[i] || price * 0.015;
  const currBB = bb[i];
  const currIchi = ichimoku[i];
  const avgVol = volumes.slice(-20).reduce((a, b) => a + b, 0) / Math.max(1, volumes.slice(-20).length);
  const volRatio = avgVol > 0 ? (volumes[i] || 0) / avgVol : 1;

  let bullPoints = 0;
  let bearPoints = 0;
  const reasons = [];

  if (price > e20 && e20 >= e50) {
    bullPoints += 20;
    reasons.push('قیمت بالای EMA20 و EMA50 قرار دارد');
  } else if (price < e20 && e20 <= e50) {
    bearPoints += 20;
    reasons.push('قیمت زیر EMA20 و EMA50 قرار دارد');
  }

  if (price >= e200) {
    bullPoints += 10;
    reasons.push('روند کلان بالای EMA200 صعودی است');
  } else {
    bearPoints += 10;
    reasons.push('روند کلان زیر EMA200 نزولی است');
  }

  if (struct.structure === 'BULLISH_HH_HL' || struct.bos === 'BULLISH_BOS' || struct.choch === 'BULLISH_CHOCH') {
    bullPoints += 25;
    reasons.push(`ساختار بازار صعودی (${struct.structure} / ${struct.bos})`);
  } else if (struct.structure === 'BEARISH_LH_LL' || struct.bos === 'BEARISH_BOS' || struct.choch === 'BEARISH_CHOCH') {
    bearPoints += 25;
    reasons.push(`ساختار بازار نزولی (${struct.structure} / ${struct.bos})`);
  }

  if (currRsi >= 52 && currRsi <= 75) {
    bullPoints += 15;
    reasons.push(`مومنتوم RSI صعودی (${currRsi.toFixed(1)})`);
  } else if (currRsi <= 48 && currRsi >= 25) {
    bearPoints += 15;
    reasons.push(`مومنتوم RSI نزولی (${currRsi.toFixed(1)})`);
  }

  if (currHist > 0 && currHist >= prevHist) {
    bullPoints += 15;
    reasons.push('هیستوگرام MACD مثبت و رو به رشد است');
  } else if (currHist < 0 && currHist <= prevHist) {
    bearPoints += 15;
    reasons.push('هیستوگرام MACD منفی و رو به کاهش است');
  }

  const cloudTop = Math.max(currIchi.senkouA, currIchi.senkouB);
  const cloudBot = Math.min(currIchi.senkouA, currIchi.senkouB);
  if (price > cloudTop && currIchi.tenkan >= currIchi.kijun) {
    bullPoints += 10;
    reasons.push('قیمت بالای ابر ایچیموکو و Tenkan >= Kijun');
  } else if (price < cloudBot && currIchi.tenkan <= currIchi.kijun) {
    bearPoints += 10;
    reasons.push('قیمت زیر ابر ایچیموکو و Tenkan <= Kijun');
  }

  if (divPat.divergence === 'BULLISH_DIVERGENCE' || ['BULLISH_ENGULFING', 'HAMMER_BULLISH'].includes(divPat.candlePattern)) {
    bullPoints += 10;
    reasons.push(`تأیید کندلی/واگرایی صعودی (${divPat.divergence !== 'NONE' ? divPat.divergence : divPat.candlePattern})`);
  } else if (divPat.divergence === 'BEARISH_DIVERGENCE' || ['BEARISH_ENGULFING', 'SHOOTING_STAR_BEARISH'].includes(divPat.candlePattern)) {
    bearPoints += 10;
    reasons.push(`تأیید کندلی/واگرایی نزولی (${divPat.divergence !== 'NONE' ? divPat.divergence : divPat.candlePattern})`);
  }

  if (volRatio >= 1.1) {
    reasons.push(`حجم معاملات تأییدکننده (${volRatio.toFixed(2)}x میانگین)`);
  }

  const net = bullPoints - bearPoints;
  let bias = 'NEUTRAL';
  if (net >= 25) bias = 'BULLISH';
  else if (net <= -25) bias = 'BEARISH';

  const score = Math.min(100, Math.max(0, 50 + net * 0.65));

  return {
    valid: true,
    price,
    bias,
    score: Number(score.toFixed(1)),
    bullPoints,
    bearPoints,
    ema20: e20,
    ema50: e50,
    ema200: e200,
    rsi: Number(currRsi.toFixed(2)),
    macdHist: Number(currHist.toFixed(4)),
    atr: currAtr,
    bollinger: currBB,
    ichimoku: currIchi,
    volumeRatio: Number(volRatio.toFixed(2)),
    structure: struct,
    divergence: divPat.divergence,
    candlePattern: divPat.candlePattern,
    reasons
  };
}

export function analyzeMultiTimeframe(tfCandlesMap) {
  const tfs = ['15m', '1h', '4h', '1d'];
  const perTf = {};
  let validCount = 0;

  for (const tf of tfs) {
    const res = analyzeSingleTimeframe(tfCandlesMap[tf] || []);
    perTf[tf] = res;
    if (res.valid) validCount++;
  }

  if (validCount === 0) {
    return { valid: false, reason: 'هیچ تایم‌فریم معتبری برای تحلیل تکنیکال موجود نیست.', perTf };
  }

  const weights = { '15m': 0.15, '1h': 0.30, '4h': 0.35, '1d': 0.20 };
  let weightedScore = 0;
  let totalW = 0;
  let bullVotes = 0;
  let bearVotes = 0;

  for (const tf of tfs) {
    const r = perTf[tf];
    if (r && r.valid) {
      weightedScore += r.score * weights[tf];
      totalW += weights[tf];
      if (r.bias === 'BULLISH') bullVotes++;
      else if (r.bias === 'BEARISH') bearVotes++;
    }
  }

  const finalScore = totalW > 0 ? Number((weightedScore / totalW).toFixed(1)) : 50;
  const h4Bias = perTf['4h']?.valid ? perTf['4h'].bias : 'NEUTRAL';
  const h1Bias = perTf['1h']?.valid ? perTf['1h'].bias : 'NEUTRAL';

  let overallBias = 'NEUTRAL';
  if (bullVotes >= 2 && bullVotes > bearVotes) overallBias = 'BULLISH';
  else if (bearVotes >= 2 && bearVotes > bullVotes) overallBias = 'BEARISH';

  const tfAligned = (overallBias === 'BULLISH' && h4Bias !== 'BEARISH') ||
                    (overallBias === 'BEARISH' && h4Bias !== 'BULLISH');

  const execTf = perTf['1h']?.valid ? perTf['1h'] : (perTf['15m']?.valid ? perTf['15m'] : perTf['4h']);

  return {
    valid: true,
    overallBias,
    h1Bias,
    h4Bias,
    tfAligned,
    score: finalScore,
    atr: execTf.atr,
    support: execTf.structure.support,
    resistance: execTf.structure.resistance,
    summaryFa: `روند ترکیبی: ${overallBias === 'BULLISH' ? 'صعودی' : overallBias === 'BEARISH' ? 'نزولی' : 'خنثی/نوسانی'} | H1: ${h1Bias} | H4: ${h4Bias} | هم‌راستایی چندتایم‌فریمی: ${tfAligned ? 'بله' : 'خیر'}`,
    perTf
  };
}
