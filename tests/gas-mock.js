// Tiruan minimal layanan Google Apps Script (Sheets, Cache, Lock, Utilities)
// untuk menguji apps-script/Code.gs secara lokal dengan Node.js.
const fs = require('fs');
const vm = require('vm');
const crypto = require('crypto');
const path = require('path');

function buatSheet(nama) {
  let data = [];           // array baris, tiap baris array nilai
  let maxRows = 1000;
  let maxCols = 26;
  const sh = {
    nama,
    _data: () => data,
    getName: () => nama,
    getMaxRows: () => maxRows,
    getMaxColumns: () => maxCols,
    insertColumnsAfter: (c, n) => { maxCols += n; },
    insertRowsAfter: (r, n) => { maxRows += n; },
    getLastRow: () => {
      for (let i = data.length - 1; i >= 0; i--) if (data[i] && data[i].some((v) => v !== '' && v !== undefined)) return i + 1;
      return 0;
    },
    setFrozenRows: () => {},
    deleteRow: (r) => { data.splice(r - 1, 1); maxRows--; },
    getRange: (r, c, nr = 1, nc = 1) => {
      if (c + nc - 1 > maxCols) throw new Error(`Kolom di luar ukuran sheet ${nama}`);
      if (r < 1 || r + nr - 1 > maxRows) throw new Error(`Range di luar ukuran sheet ${nama}: baris ${r}+${nr} > ${maxRows}`);
      const range = {
        setNumberFormat: () => range,
        setFontWeight: () => range,
        getValues: () => Array.from({ length: nr }, (_, i) => Array.from({ length: nc }, (_, j) => {
          const row = data[r - 1 + i] || []; const v = row[c - 1 + j]; return v === undefined ? '' : v;
        })),
        setValues: (vals) => {
          if (vals.length !== nr || vals.some((x) => x.length !== nc)) throw new Error('Ukuran setValues tidak cocok');
          vals.forEach((row, i) => {
            const idx = r - 1 + i; while (data.length <= idx) data.push([]);
            row.forEach((v, j) => {
              // Sheets: teks diawali ' disimpan tanpa tanda petik
              data[idx][c - 1 + j] = typeof v === 'string' && v.startsWith("'") ? v.slice(1) : v;
            });
          });
          return range;
        },
        setValue: (v) => range.setValues([[v]]),
        getValue: () => range.getValues()[0][0],
        clearContent: () => { for (let i = 0; i < nr; i++) { const row = data[r - 1 + i]; if (row) for (let j = 0; j < nc; j++) row[c - 1 + j] = ''; } return range; },
      };
      return range;
    },
  };
  return sh;
}

function buatKonteks(opsi = {}) {
  const sheets = [buatSheet('Sheet1')];
  const spreadsheet = {
    getSheetByName: (n) => sheets.find((s) => s.nama === n) || null,
    insertSheet: (n) => { const s = buatSheet(n); sheets.push(s); return s; },
    getSheets: () => sheets.slice(),
    deleteSheet: (s) => sheets.splice(sheets.indexOf(s), 1),
    setSpreadsheetTimeZone: () => {},
  };
  const cache = new Map();
  // Penghitung panggilan layanan Google (untuk mengukur beban tiap aksi).
  const hitung = {};
  const catat = (k) => { hitung[k] = (hitung[k] || 0) + 1; };
  const asli = new WeakMap(); // proxy -> objek asli (agar perbandingan identitas tetap benar)
  const pantau = (obj, awalan) => { const px = new Proxy(obj, {
    get(t, k) {
      const v = t[k];
      if (typeof v !== 'function' || String(k).startsWith('_')) return v;
      return (...a) => {
        catat(awalan + '.' + String(k));
        const h = v.apply(t, a.map((x) => (x && typeof x === 'object' && asli.has(x) ? asli.get(x) : x)));
        return h && typeof h === 'object' && !Array.isArray(h) && h !== t ? pantau(h, k === 'getRange' ? 'Range' : 'Sheet') : h;
      };
    },
  }); asli.set(px, obj); return px; };
  const jam = { sekarang: opsi.sekarang || null }; // 'YYYY-MM-DD' untuk memalsukan hari ini
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor(...a) {
      if (a.length === 0 && jam.sekarang) super(jam.sekarang + 'T10:00:00+07:00');
      else super(...a);
    }
  }
  const fmt = (d, tz, pola) => {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(d).map((x) => [x.type, x.value]));
    return pola.replace('yyyy', p.year).replace('MM', p.month).replace('dd', p.day).replace('HH', p.hour).replace('mm', p.minute).replace('ss', p.second);
  };
  const ctx = {
    console, JSON, Math, Number, String, Object, Array, Error, isNaN, Infinity, Intl,
    Date: FakeDate,
    SpreadsheetApp: { getActiveSpreadsheet: () => { catat('SpreadsheetApp.getActiveSpreadsheet'); return pantau(spreadsheet, 'Spreadsheet'); } },
    LockService: { getScriptLock: () => ({ waitLock() { catat('Lock.waitLock'); }, releaseLock() {} }) },
    CacheService: { getScriptCache: () => ({
      get: (k) => { catat('Cache.get'); return cache.has(k) ? cache.get(k) : null; },
      getAll: (ks) => { catat('Cache.getAll'); const o = {}; ks.forEach((k) => { if (cache.has(k)) o[k] = cache.get(k); }); return o; },
      put: (k, v) => { catat('Cache.put'); cache.set(k, v); },
      putAll: (o) => { catat('Cache.putAll'); Object.keys(o).forEach((k) => cache.set(k, o[k])); },
      remove: (k) => { catat('Cache.remove'); cache.delete(k); },
      removeAll: (ks) => { catat('Cache.removeAll'); ks.forEach((k) => cache.delete(k)); },
    }) },
    Session: { getScriptTimeZone: () => 'Asia/Jakarta' },
    Logger: { log: () => {} },
    // Kalender libur tiruan: opsi.libur = [{ tanggal, nama, ket }] (ket mis. 'Public holiday' / 'Observance')
    CalendarApp: {
      getCalendarById: (id) => (opsi.kalenderGagal ? (() => { throw new Error('Izin kalender belum diberikan'); })() : {
        getEvents: (a, b) => (opsi.libur || []).map((x) => {
          const d = new RealDate(x.tanggal + 'T00:00:00+07:00'), e = new RealDate(d.getTime() + 86400000 * (x.hari || 1));
          return { isAllDayEvent: () => true, getAllDayStartDate: () => d, getAllDayEndDate: () => e, getStartTime: () => d,
            getTitle: () => (/^id\./.test(id) ? (x.namaId || x.nama) : x.nama), getDescription: () => x.ket || 'Public holiday' };
        }).filter((ev) => ev.getAllDayEndDate() > a && ev.getAllDayStartDate() < b),
      }),
      subscribeToCalendar: () => null,
    },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => { catat('Props.get'); return cache.get('prop_' + k) || null; },
      setProperty: (k, v) => { catat('Props.set'); cache.set('prop_' + k, String(v)); } }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: (s) => ({ setMimeType() { return this; }, getContent: () => s }) },
    Utilities: {
      formatDate: fmt,
      getUuid: () => crypto.randomUUID(),
      DigestAlgorithm: { SHA_256: 'sha256' }, Charset: { UTF_8: 'utf8' },
      computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(s, 'utf8').digest()),
      base64Encode: (b) => Buffer.from(b.map((x) => x & 255)).toString('base64'),
    },
  };
  vm.createContext(ctx);
  const kode = fs.readFileSync(path.join(__dirname, '..', 'apps-script', 'Code.gs'), 'utf8');
  vm.runInContext(kode + '\n;globalThis.__api = { pasang, doPost, doGet, proses, hitungAlokasi, formatNomor, tebakJenis, SKEMA, KATA_KUNCI_AWAL };', ctx);
  const api = ctx.__api;
  return {
    api, jam, spreadsheet, hitung,
    nolkanHitung() { Object.keys(hitung).forEach((k) => delete hitung[k]); },
    panggil(body) { // seperti fetch dari browser
      const out = api.doPost({ postData: { contents: JSON.stringify(body) } });
      return JSON.parse(out.getContent());
    },
  };
}

module.exports = { buatKonteks };
