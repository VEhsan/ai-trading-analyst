export function evaluatePerformanceLog(performanceLog = []) {
  const closed = performanceLog.filter((p) => !p.isDemo && ['WIN', 'LOSS', 'BREAKEVEN'].includes(p.outcome));
  const totalTrades = closed.length;
  if (totalTrades === 0) {
    return {
      totalTrades: 0,
      winRatePct: 0,
      profitFactor: 0,
      expectancyUsdt: 0,
      avgRMultiple: 0,
      maxDrawdownUsdt: 0,
      bySymbol: {},
      byTimeframe: {},
      byMarketType: {},
      byNewsDriven: { newsDriven: 0, nonNewsDriven: 0 }
    };
  }

  let wins = 0;
  let grossProfit = 0;
  let grossLoss = 0;
  let totalPnl = 0;
  let totalR = 0;
  let peak = 0;
  let equity = 0;
  let maxDD = 0;

  const bySymbol = {};
  const byTimeframe = {};
  const byMarketType = {};
  const byNewsDriven = { newsDrivenCount: 0, nonNewsDrivenCount: 0, newsDrivenPnl: 0 };

  for (const trade of closed) {
    const pnl = Number(trade.pnlUsdt || 0);
    const rMult = Number(trade.rMultiple || 0);
    totalPnl += pnl;
    totalR += rMult;
    if (pnl > 0) {
      wins++;
      grossProfit += pnl;
    } else if (pnl < 0) {
      grossLoss += Math.abs(pnl);
    }

    equity += pnl;
    if (equity > peak) peak = equity;
    const dd = peak - equity;
    if (dd > maxDD) maxDD = dd;

    const sym = trade.symbol || 'UNKNOWN';
    bySymbol[sym] = bySymbol[sym] || { count: 0, pnl: 0 };
    bySymbol[sym].count++;
    bySymbol[sym].pnl = Number((bySymbol[sym].pnl + pnl).toFixed(4));

    const tf = trade.timeframe || '1h';
    byTimeframe[tf] = byTimeframe[tf] || { count: 0, pnl: 0 };
    byTimeframe[tf].count++;
    byTimeframe[tf].pnl = Number((byTimeframe[tf].pnl + pnl).toFixed(4));

    const mt = trade.marketType || 'Spot';
    byMarketType[mt] = byMarketType[mt] || { count: 0, pnl: 0 };
    byMarketType[mt].count++;
    byMarketType[mt].pnl = Number((byMarketType[mt].pnl + pnl).toFixed(4));

    if (trade.newsDriven) {
      byNewsDriven.newsDrivenCount++;
      byNewsDriven.newsDrivenPnl = Number((byNewsDriven.newsDrivenPnl + pnl).toFixed(4));
    } else {
      byNewsDriven.nonNewsDrivenCount++;
    }
  }

  return {
    totalTrades,
    winRatePct: Number(((wins / totalTrades) * 100).toFixed(1)),
    profitFactor: grossLoss > 0 ? Number((grossProfit / grossLoss).toFixed(2)) : (grossProfit > 0 ? 999 : 0),
    expectancyUsdt: Number((totalPnl / totalTrades).toFixed(4)),
    avgRMultiple: Number((totalR / totalTrades).toFixed(2)),
    maxDrawdownUsdt: Number(maxDD.toFixed(4)),
    bySymbol,
    byTimeframe,
    byMarketType,
    byNewsDriven
  };
}

// بک‌تست بدون Look-ahead bias (فقط تا ایندکس i از گذشته استفاده می‌کند)
export function runCausalBacktest(candles, initialBalance = 145, riskPct = 0.5, minRR = 2.0) {
  if (!Array.isArray(candles) || candles.length < 30) {
    return { valid: false, reason: 'تعداد کندل‌ها برای بک‌تست کافی نیست.' };
  }
  let balance = initialBalance;
  const trades = [];

  for (let i = 20; i < candles.length - 1; i++) {
    const pastSlice = candles.slice(0, i + 1); // strictly no future look-ahead
    const cPrev = pastSlice[pastSlice.length - 2];
    const cCurr = pastSlice[pastSlice.length - 1];
    const prevHigh = Math.max(...pastSlice.slice(-10, -1).map((x) => x.high));
    const prevLow = Math.min(...pastSlice.slice(-10, -1).map((x) => x.low));

    if (cCurr.close > prevHigh && cCurr.close > cCurr.open) {
      const entry = cCurr.close;
      const sl = Math.min(cCurr.low, prevLow);
      const riskDist = entry - sl;
      if (riskDist > 0) {
        const tp = entry + riskDist * minRR;
        const riskAmt = balance * (riskPct / 100);
        const qty = riskAmt / riskDist;
        const nextCandle = candles[i + 1]; // outcome evaluated on next bar
        let pnl = 0;
        let outcome = 'BREAKEVEN';
        if (nextCandle.low <= sl) {
          pnl = -riskAmt;
          outcome = 'LOSS';
        } else if (nextCandle.high >= tp) {
          pnl = riskAmt * minRR;
          outcome = 'WIN';
        } else {
          pnl = (nextCandle.close - entry) * qty;
          outcome = pnl > 0 ? 'WIN' : pnl < 0 ? 'LOSS' : 'BREAKEVEN';
        }
        balance = Number((balance + pnl).toFixed(4));
        trades.push({ index: i, entry, sl, tp, pnl: Number(pnl.toFixed(4)), outcome, rMultiple: Number((pnl / Math.max(1e-6, riskAmt)).toFixed(2)) });
      }
    }
  }

  return {
    valid: true,
    initialBalance,
    finalBalance: balance,
    totalTrades: trades.length,
    trades
  };
}
