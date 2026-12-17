import { DEFAULT_CONFIG } from './config.js';

const DB_NAME = 'AITradingAnalystV5_DB';
const DB_VERSION = 1;
const STORE_NAME = 'state_store';
const LS_KEY = 'ai_trading_analyst_v5_state_v1';

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export function createInitialState() {
  return {
    version: '5.0.0',
    config: structuredClone(DEFAULT_CONFIG),
    marketData: {},
    newsItems: [],
    calendarEvents: [],
    signals: [],
    ordersAndTrades: [],
    alerts: [],
    performanceLog: [],
    testResults: null,
    lastScanAt: null,
    lastUpdatedAt: null,
    sourceStatus: {
      crypto: { connected: false, source: 'LBank Public API', note: 'هنوز اسکن انجام نشده است.', lastSync: null },
      commodities: { connected: false, source: 'Unconfigured', note: 'منبع قیمت زنده جهانی متصل نیست؛ بدون داده اجرایی.', lastSync: null },
      iran: { connected: false, source: 'Unconfigured', note: 'منبع قیمت زنده بازار ایران متصل نیست؛ فاقد داده اجرایی.', lastSync: null },
      news: { connected: false, source: 'News Feed', note: 'در انتظار دریافت اخبار معتبر', lastSync: null },
      calendar: { connected: false, source: 'Economic Calendar', note: 'در انتظار دریافت تقویم اقتصادی معتبر', lastSync: null }
    }
  };
}

export async function loadState() {
  try {
    const db = await openIDB();
    if (db) {
      const record = await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get('main_state');
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
      if (record && record.data) {
        return mergeWithDefaults(record.data);
      }
    }
  } catch (err) {
    console.warn('IndexedDB read fallback to localStorage:', err);
  }

  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      return mergeWithDefaults(JSON.parse(raw));
    }
  } catch (err) {
    console.warn('localStorage read error:', err);
  }
  return createInitialState();
}

function mergeWithDefaults(saved) {
  const base = createInitialState();
  return {
    ...base,
    ...saved,
    config: {
      ...base.config,
      ...(saved.config || {}),
      account: { ...base.config.account, ...((saved.config && saved.config.account) || {}) },
      weights: { ...base.config.weights, ...((saved.config && saved.config.weights) || {}) },
      schedule: { ...base.config.schedule, ...((saved.config && saved.config.schedule) || {}) },
      maxDataAgeSeconds: { ...base.config.maxDataAgeSeconds, ...((saved.config && saved.config.maxDataAgeSeconds) || {}) }
    },
    sourceStatus: {
      ...base.sourceStatus,
      ...(saved.sourceStatus || {})
    }
  };
}

export async function saveState(state) {
  state.lastUpdatedAt = new Date().toISOString();
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('localStorage write warning:', err);
  }
  try {
    const db = await openIDB();
    if (db) {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const req = store.put({ id: 'main_state', data: state });
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });
    }
  } catch (err) {
    console.warn('IndexedDB write warning:', err);
  }
}

export function exportStateJSON(state) {
  return JSON.stringify(state, null, 2);
}

export function importStateJSON(jsonText) {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('ساختار فایل JSON نامعتبر است.');
  }
  return mergeWithDefaults(parsed);
}
