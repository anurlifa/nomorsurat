// Server uji lokal: menyajikan file statis + meniru Web App Apps Script di /api.
// Jalankan: node tests/server-lokal.js [port] [YYYY-MM-DD hari ini palsu]
const http = require('http');
const fs = require('fs');
const path = require('path');
const { buatKonteks } = require('./gas-mock');

const port = Number(process.argv[2] || 8100);
// Contoh tanggal merah untuk mencoba lokal (di server asli diambil dari Google Calendar).
const k = buatKonteks({ sekarang: process.argv[3] || null, libur: [
  { tanggal: '2026-12-24', nama: 'Christmas Eve', namaId: 'Cuti Bersama Hari Raya Natal', ket: 'Public holiday' },
  { tanggal: '2026-12-25', nama: 'Christmas Day', namaId: 'Hari Raya Natal', ket: 'Public holiday' },
  { tanggal: '2026-12-22', nama: "Mother's Day", namaId: 'Hari Ibu', ket: 'Observance' },
] });
k.api.pasang();
const akar = path.join(__dirname, '..');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png' };

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/api') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const out = k.api.doPost({ postData: { contents: body } });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(out.getContent());
    });
    return;
  }
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/index.html';
  if (p === '/assets/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); return res.end("window.API_URL = '/api';"); }
  const f = path.join(akar, p);
  if (!f.startsWith(akar) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end('404'); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('http://127.0.0.1:' + port));
