export const DEFAULT_CONFIG = {
  account: {
    exchange: 'LBank',
    initialBalance: 145,
    currentBalance: 145,
    currency: 'USDT',
    marketTypes: ['Spot', 'Futures'],
    defaultLeverage: 1,
    riskLevel: 'متوسط',
    baseRiskPct: 0.5,
    maxRiskPct: 1.0,
    maxTotalOpenRiskPct: 2.0,
    maxOpenTrades: 1,
    minRiskReward: 1.5,
    executionMode: 'DECISION_ENGINE_ACTIVE'
  },
  weights: {
    technical: 50,
    newsFundamental: 25,
    calendarEvent: 15,
    dataQuality: 10
  },
  schedule: {
    enabled: false,
    timezone: 'Asia/Tehran',
    slots: ['09:00', '13:30', '18:00']
  },
  apiSources: {
    cryptoPrimary: 'LBank Public API (v2) + TradingView / CoinGecko / Binance Multi-Source Fallback',
    globalMarkets: 'TradingView Scanner / CoinGecko / Frankfurter / Yahoo Public Feed',
    iranMarkets: 'TGJU / Navasan / TabanGohar / Bonbast / TradingView Reference Feed',
    newsProvider: 'CryptoCompare / RSS / Manual & Analytical News Engine',
    calendarProvider: 'Economic Calendar Feed (Asia/Tehran)'
  },
  maxDataAgeSeconds: {
    price: 900,
    news: 86400,
    calendar: 168 * 3600
  }
};

export const MARKET_CATALOG = [
  // رمزارزها (گسترش‌یافته تا هیچ ارزی بدون تحلیل نماند)
  { symbol: 'BTC/USDT', nameFa: 'بیت‌کوین', category: 'crypto', lbankSymbol: 'btc_usdt', binanceSymbol: 'BTCUSDT', tvSymbol: 'BINANCE:BTCUSDT', cgId: 'bitcoin', minQty: 0.0001, qtyStep: 0.0001, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.05 },
  { symbol: 'ETH/USDT', nameFa: 'اتریوم', category: 'crypto', lbankSymbol: 'eth_usdt', binanceSymbol: 'ETHUSDT', tvSymbol: 'BINANCE:ETHUSDT', cgId: 'ethereum', minQty: 0.001, qtyStep: 0.001, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.05 },
  { symbol: 'SOL/USDT', nameFa: 'سولانا', category: 'crypto', lbankSymbol: 'sol_usdt', binanceSymbol: 'SOLUSDT', tvSymbol: 'BINANCE:SOLUSDT', cgId: 'solana', minQty: 0.01, qtyStep: 0.01, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },
  { symbol: 'BNB/USDT', nameFa: 'بایننس کوین', category: 'crypto', lbankSymbol: 'bnb_usdt', binanceSymbol: 'BNBUSDT', tvSymbol: 'BINANCE:BNBUSDT', cgId: 'binancecoin', minQty: 0.001, qtyStep: 0.001, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.05 },
  { symbol: 'XRP/USDT', nameFa: 'ریپل', category: 'crypto', lbankSymbol: 'xrp_usdt', binanceSymbol: 'XRPUSDT', tvSymbol: 'BINANCE:XRPUSDT', cgId: 'ripple', minQty: 1, qtyStep: 1, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },
  { symbol: 'ADA/USDT', nameFa: 'کاردانو', category: 'crypto', lbankSymbol: 'ada_usdt', binanceSymbol: 'ADAUSDT', tvSymbol: 'BINANCE:ADAUSDT', cgId: 'cardano', minQty: 1, qtyStep: 1, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },
  { symbol: 'DOGE/USDT', nameFa: 'دوج‌کوین', category: 'crypto', lbankSymbol: 'doge_usdt', binanceSymbol: 'DOGEUSDT', tvSymbol: 'BINANCE:DOGEUSDT', cgId: 'dogecoin', minQty: 1, qtyStep: 1, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },
  { symbol: 'AVAX/USDT', nameFa: 'آوالانچ', category: 'crypto', lbankSymbol: 'avax_usdt', binanceSymbol: 'AVAXUSDT', tvSymbol: 'BINANCE:AVAXUSDT', cgId: 'avalanche-2', minQty: 0.01, qtyStep: 0.01, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },
  { symbol: 'LINK/USDT', nameFa: 'چین‌لینک', category: 'crypto', lbankSymbol: 'link_usdt', binanceSymbol: 'LINKUSDT', tvSymbol: 'BINANCE:LINKUSDT', cgId: 'chainlink', minQty: 0.01, qtyStep: 0.01, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },
  { symbol: 'TRX/USDT', nameFa: 'ترون', category: 'crypto', lbankSymbol: 'trx_usdt', binanceSymbol: 'TRXUSDT', tvSymbol: 'BINANCE:TRXUSDT', cgId: 'tron', minQty: 1, qtyStep: 1, contractSize: 1, takerFeePct: 0.10, makerFeePct: 0.10, slippagePct: 0.08 },

  // بازارهای جهانی (TradingView و منابع مشابه)
  { symbol: 'XAU/USD', nameFa: 'طلای جهانی', category: 'commodities', tvSymbol: 'OANDA:XAUUSD', minQty: 0.01, qtyStep: 0.01, contractSize: 1, takerFeePct: 0.05, makerFeePct: 0.05, slippagePct: 0.05 },
  { symbol: 'XAG/USD', nameFa: 'نقره جهانی', category: 'commodities', tvSymbol: 'OANDA:XAGUSD', minQty: 0.1, qtyStep: 0.1, contractSize: 1, takerFeePct: 0.08, makerFeePct: 0.08, slippagePct: 0.08 },
  { symbol: 'WTI', nameFa: 'نفت خام WTI', category: 'commodities', tvSymbol: 'TVC:USOIL', minQty: 0.1, qtyStep: 0.1, contractSize: 1, takerFeePct: 0.08, makerFeePct: 0.08, slippagePct: 0.08 },
  { symbol: 'BRENT', nameFa: 'نفت برنت Brent', category: 'commodities', tvSymbol: 'TVC:UKOIL', minQty: 0.1, qtyStep: 0.1, contractSize: 1, takerFeePct: 0.08, makerFeePct: 0.08, slippagePct: 0.08 },
  { symbol: 'DXY', nameFa: 'شاخص دلار DXY', category: 'commodities', tvSymbol: 'CAPITALCOM:DXY', minQty: 0.01, qtyStep: 0.01, contractSize: 1, takerFeePct: 0.02, makerFeePct: 0.02, slippagePct: 0.02 },
  { symbol: 'EUR/USD', nameFa: 'یورو به دلار', category: 'commodities', tvSymbol: 'FX:EURUSD', minQty: 100, qtyStep: 100, contractSize: 1, takerFeePct: 0.02, makerFeePct: 0.02, slippagePct: 0.02 },

  // بازار ایران (TGJU / Navasan / TabanGohar / Bonbast)
  { symbol: 'GOLD_18K_IR', nameFa: 'طلای ۱۸ عیار (ایران)', category: 'iran', iranKeys: ['geram18', 'gold_18k', 'ir_gold_18k'], tvSymbol: 'TGJU:MESGHAL', minQty: 0.1, qtyStep: 0.1, contractSize: 1, takerFeePct: 0.5, makerFeePct: 0.5, slippagePct: 0.5 },
  { symbol: 'EMAMI_COIN_IR', nameFa: 'سکه امامی (ایران)', category: 'iran', iranKeys: ['sekee', 'coin_emami', 'ir_coin_emami'], tvSymbol: 'TGJU:SEKEB', minQty: 1, qtyStep: 1, contractSize: 1, takerFeePct: 0.5, makerFeePct: 0.5, slippagePct: 0.5 },
  { symbol: 'USD_FREE_IR', nameFa: 'دلار آزاد (ایران)', category: 'iran', iranKeys: ['usd_sell', 'price_dollar_rl', 'ir_usd'], tvSymbol: 'FX_IDC:USDIRR', minQty: 10, qtyStep: 10, contractSize: 1, takerFeePct: 0.3, makerFeePct: 0.3, slippagePct: 0.3 },
  { symbol: 'USDT_IR', nameFa: 'تتر (بازار ایران)', category: 'iran', iranKeys: ['usdt_tmn', 'tether_ir', 'ir_usdt'], tvSymbol: 'LBANK:USDTIRR', minQty: 10, qtyStep: 10, contractSize: 1, takerFeePct: 0.2, makerFeePct: 0.2, slippagePct: 0.2 }
];

export const ORDER_TYPES = [
  'BUY NOW',
  'SELL NOW',
  'PLACE BUY LIMIT',
  'PLACE SELL LIMIT',
  'PLACE BUY STOP',
  'PLACE SELL STOP',
  'HOLD POSITION',
  'MODIFY ORDER',
  'CANCEL ORDER',
  'CLOSE POSITION',
  'WAIT'
];

export const TIMEFRAMES = ['15m', '1h', '4h', '1d'];
