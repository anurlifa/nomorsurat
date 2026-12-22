// Fungsi bersama untuk halaman pemohon & admin.
const NAMA_BULAN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function tglIndo(t) {
  if (!t) return '-';
  const [y, m, d] = String(t).slice(0, 10).split('-').map(Number);
  return `${d} ${NAMA_BULAN[m]} ${y}`;
}
function hariDari(t) { return NAMA_HARI[new Date(t + 'T00:00:00Z').getUTCDay()]; }
function hariIniLokal() {
  const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 10);
}

// Aksi yang hanya membaca data. Aksi lain (menyimpan/mengubah) menghapus salinan halaman di browser
// agar setelah menyimpan, halaman berikutnya selalu memuat data terbaru.
const AKSI_BACA = ['isianRiwayat', 'templateDaftar', 'info', 'cek', 'saya', 'dasbor', 'daftarSurat', 'detailSurat', 'agenda', 'peta', 'tebakJenis', 'jenisDaftar', 'penggunaDaftar', 'pengaturanAmbil', 'nomorKosong', 'liburDaftar'];

async function api(aksi, data = {}) {
  const url = window.API_URL || '';
  if (!/^https?:\/\/|^\//.test(url)) {
    throw new Error('Alamat API belum diatur. Isi URL Web App Google Apps Script di file assets/config.js.');
  }
  let res;
  try {
    // Tanpa header khusus (text/plain) agar tidak memicu preflight CORS di Apps Script.
    res = await fetch(url, { method: 'POST', body: JSON.stringify(Object.assign({ aksi, token: localStorage.getItem('ns_token') || '' }, data)) });
  } catch (e) {
    throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet / URL di assets/config.js.');
  }
  let j;
  try { j = await res.json(); } catch (e) { throw new Error('Jawaban server tidak valid. Pastikan Web App diterapkan dengan akses "Siapa saja".'); }
  if (!j.ok) {
    const err = new Error(j.galat || 'Terjadi kesalahan.');
    err.kode = j.kode;
    throw err;
  }
  if (AKSI_BACA.indexOf(aksi) < 0) hapusSalinan();
  return j.data;
}

// ---------------------------------------------------------------- SALINAN DI BROWSER
// Server (Google Apps Script) butuh ±1–3 detik per permintaan. Agar terasa cepat:
// - "info" (daftar jenis, prodi, batas tanggal) disimpan di browser per hari;
// - data halaman yang terakhir dibuka ditampilkan seketika, lalu diperbarui di latar belakang.
function infoTersimpan() {
  try {
    const x = JSON.parse(localStorage.getItem('ns_info') || 'null');
    return x && x.hari_ini === hariIniLokal() ? x : null;
  } catch (_) { return null; }
}
function simpanInfo(info) { try { localStorage.setItem('ns_info', JSON.stringify(info)); } catch (_) { /* penuh/diblokir */ } return info; }
function lupakanInfo() { localStorage.removeItem('ns_info'); }
async function ambilInfo() { return simpanInfo(await api('info')); }

function hapusSalinan() {
  try { Object.keys(sessionStorage).filter((k) => k.indexOf('ns_salin_') === 0).forEach((k) => sessionStorage.removeItem(k)); } catch (_) { /* abaikan */ }
}
/**
 * Tampilkan salinan terakhir (bila ada) seketika, lalu minta data terbaru ke server dan
 * gambar ulang hanya bila datanya berubah. gambar(data) dipanggil 1–2 kali.
 */
async function muatCepat(aksi, data, gambar, saatMemperbarui) {
  const kunci = 'ns_salin_' + aksi + '_' + JSON.stringify(data || {});
  let lama = null;
  try { lama = sessionStorage.getItem(kunci); } catch (_) { /* abaikan */ }
  if (!lama) {
    const baru = await api(aksi, data);
    try { sessionStorage.setItem(kunci, JSON.stringify(baru)); } catch (_) { /* abaikan */ }
    return gambar(baru);
  }
  const hash = location.hash;
  gambar(JSON.parse(lama));
  if (saatMemperbarui) saatMemperbarui(true);
  try {
    const baru = await api(aksi, data);
    const teks = JSON.stringify(baru);
    try { sessionStorage.setItem(kunci, teks); } catch (_) { /* abaikan */ }
    if (teks !== lama && location.hash === hash) gambar(baru);
  } finally {
    if (saatMemperbarui) saatMemperbarui(false);
  }
}

/**
 * Tebak jenis surat dari teks keperluan (sama dengan tebakJenis di Code.gs, dijalankan di browser
 * agar saran muncul seketika tanpa menunggu server).
 */
function tebakJenis(teks, jenisList) {
  const normal = (x) => ' ' + String(x || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim() + ' ';
  const t = normal(teks);
  let terbaik = null;
  jenisList.filter((j) => j.aktif === 1).forEach((j) => {
    let skor = 0;
    const cocok = [];
    String(j.kata_kunci || '').split(',').forEach((k) => {
      let kata = k.trim(), bobot = 0;
      const m = kata.match(/^(.*?)\s*\*\s*(\d+)$/);
      if (m) { kata = m[1]; bobot = Number(m[2]); }
      const kn = normal(kata);
      if (!kn.trim() || t.indexOf(kn) < 0) return;
      skor += bobot || (1 + 2 * (kn.trim().split(' ').length - 1));
      cocok.push(kata);
    });
    if (skor > 0 && (!terbaik || skor > terbaik.skor)) terbaik = { jenis: j, skor: skor, cocok: cocok };
  });
  return terbaik;
}

function labelStatus(s) {
  const m = { menunggu: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan' };
  return `<span class="badge badge-${esc(s)}">${esc(m[s] || s)}</span>`;
}

function alertHtml(pesan, jenis = 'galat') { return `<div class="alert alert-${jenis}">${pesan}</div>`; }

/** Kolom formulir surat. info = hasil api('info') */
function formSuratHtml(info, d = {}, opsi = {}) {
  const opt = (list, val) => list.map((x) => `<option ${x === val ? 'selected' : ''}>${esc(x)}</option>`).join('');
  let grup = null, jenisHtml = '';
  (opsi.jenis || info.jenis).forEach((j) => {
    if (j.bidang !== grup) { jenisHtml += (grup !== null ? '</optgroup>' : '') + `<optgroup label="${esc(j.bidang || 'Lainnya')}">`; grup = j.bidang; }
    jenisHtml += `<option value="${j.id}" ${Number(d.jenis_id) === j.id ? 'selected' : ''}>${esc(j.kode + ' — ' + j.uraian + (j.contoh ? ' (mis. ' + j.contoh + ')' : ''))}</option>`;
  });
  if (grup !== null) jenisHtml += '</optgroup>';
  return `
  <div class="grid2">
    <label>Nama pemohon * <input name="nama_pemohon" required maxlength="150" value="${esc(d.nama_pemohon)}"></label>
    <label>Status pemohon * <select name="status_pemohon" required><option value="">— pilih —</option>${opt(info.status_pemohon, d.status_pemohon)}</select></label>
    <label>Program studi * <select name="prodi" required><option value="">— pilih —</option>${opt(info.prodi, d.prodi)}</select></label>
    <label>Kontak (No. HP / email) <input name="kontak" maxlength="150" value="${esc(d.kontak)}" placeholder="opsional"></label>
    <label>Tanggal surat * <input type="date" name="tanggal_surat" required max="${esc(info.batas_tanggal || info.hari_ini)}" value="${esc(d.tanggal_surat || info.hari_ini)}">
      <small>Tanggal yang tertera pada surat. Boleh tanggal yang sudah lewat; paling lambat <b>${(info.batas_tanggal || info.hari_ini) > info.hari_ini ? 'hari kerja berikutnya, ' : 'hari ini, '}${hariDari(info.batas_tanggal || info.hari_ini)} ${tglIndo(info.batas_tanggal || info.hari_ini)}</b>.</small></label>
    ${opsi.tanpaJenis ? '' : `<label>Jenis surat * <select name="jenis_id" required><option value="">— pilih —</option>${jenisHtml}</select>
      <small id="saran-jenis">${opsi.saran ? esc(opsi.saran) : 'Kode ini menjadi bagian nomor, mis. …/' + esc(info.kode_fakultas) + '/<b>KL</b>/2026.'}</small></label>`}
  </div>
  <label>Keperluan / perihal surat * <textarea name="keperluan" required rows="2" maxlength="500" placeholder="mis. Surat tugas sebagai penguji skripsi / Undangan rapat koordinasi kurikulum / Peminjaman aula">${esc(d.keperluan)}</textarea>
    ${opsi.tanpaJenis ? '<small>Tuliskan sejelas mungkin (mis. jenis kegiatan dan peran Anda). Jenis surat akan ditentukan otomatis dan diperiksa admin.</small>' : ''}</label>
  <div class="grid2">
    <label>Ditujukan kepada / untuk <input name="tujuan" maxlength="300" value="${esc(d.tujuan)}" placeholder="opsional, mis. Seluruh dosen Teknik Industri"></label>
    <label>Atas nama (khusus surat tugas) <input name="atas_nama" maxlength="300" value="${esc(d.atas_nama)}" placeholder="nama yang ditugaskan"></label>
  </div>
  ${htmlPilihTemplate(info, d)}`;
}

// ---------------------------------------------------------------- FORMAT SURAT (TEMPLATE)
function isianSurat(d) { try { return d && d.isian ? JSON.parse(d.isian) : null; } catch (e) { return null; } }
/** Pilihan format surat + kolom isiannya (kosong bila belum ada template). */
function htmlPilihTemplate(info, d = {}) {
  const daftar = info.template || [];
  if (!daftar.length) return '';
  const lama = isianSurat(d) || {};
  const tpl = daftar.find((t) => t.id === Number(lama.template_id));
  return `<div class="blok-template">
    <label>Format surat (opsional) <select name="template_id">
      <option value="">— tanpa format, hanya minta nomor —</option>
      ${daftar.map((t) => `<option value="${t.id}" ${tpl && tpl.id === t.id ? 'selected' : ''}>${esc(t.nama)}</option>`).join('')}</select>
      <small>Pilih bila suratnya ingin sekalian dibuatkan, lalu isi data yang diminta. Nomor, tanggal &amp; prodi terisi otomatis.</small></label>
    <div class="isian-template">${tpl ? htmlIsianTemplate(tpl, lama.nilai || {}) : ''}</div></div>`;
}
function htmlIsianTemplate(tpl, nilai = {}) {
  if (!tpl.isian.length) return '<p class="muted">Format ini tidak memerlukan isian tambahan.</p>';
  return `<div class="grid2">${tpl.isian.map((f) => {
    const v = nilai[f.kunci] || '', nama = 'isian__' + f.kunci;
    const kolom = f.tipe === 'pilihan'
      ? `<select name="${esc(nama)}" data-kunci="${esc(f.kunci)}"><option value="">— pilih —</option>${f.pilihan.map((x) => `<option ${x === v ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`
      : f.tipe === 'panjang'
        ? `<textarea name="${esc(nama)}" data-kunci="${esc(f.kunci)}" rows="3" maxlength="3000">${esc(v)}</textarea>`
        : `<input name="${esc(nama)}" data-kunci="${esc(f.kunci)}" maxlength="500" value="${esc(v)}" autocomplete="off">`;
    return `<label class="${f.tipe === 'panjang' ? 'lebar' : ''}">${esc(f.label)} ${kolom}</label>`;
  }).join('')}</div>`;
}
// Ganti format surat → tampilkan kolom isiannya (dipasang sekali untuk semua formulir).
if (typeof document !== 'undefined') document.addEventListener('change', (ev) => {
  const sel = ev.target;
  if (sel.name === 'template_id') {
    const form = sel.form;
    const daftar = (window.INFO_TEMPLATE || (typeof INFO !== 'undefined' && INFO && INFO.template) || (infoTersimpan() || {}).template || []);
    const tpl = daftar.find((t) => t.id === Number(sel.value));
    // Pertahankan isian yang sudah diketik bila kuncinya sama.
    const lama = {};
    form.querySelectorAll('[data-kunci]').forEach((x) => { lama[x.dataset.kunci] = x.value; });
    form.querySelector('.isian-template').innerHTML = tpl ? htmlIsianTemplate(tpl, lama) : '';
    const jenis = form.querySelector('[name=jenis_id]');
    if (tpl && tpl.jenis_id && jenis && [...jenis.options].some((o) => Number(o.value) === tpl.jenis_id)) {
      jenis.value = String(tpl.jenis_id);
      const saran = form.querySelector('#saran-jenis');
      if (saran) saran.textContent = 'Jenis surat mengikuti format "' + tpl.nama + '".';
    }
    const kep = form.querySelector('[name=keperluan]');
    if (tpl && kep && !kep.value.trim()) kep.value = tpl.nama;
  } else if (sel.dataset && sel.dataset.kunci && /^NAMA(?! PRODI)/.test(sel.dataset.kunci)) {
    // Nama yang ditugaskan → kolom "Atas nama" bila masih kosong.
    const an = sel.form && sel.form.querySelector('[name=atas_nama]');
    if (an && !an.value.trim()) an.value = sel.value.trim();
  }
});

function dataForm(form) {
  const d = {};
  new FormData(form).forEach((v, k) => {
    v = typeof v === 'string' ? v.trim() : v;
    if (k.startsWith('isian__')) (d.isian = d.isian || {})[k.slice(7)] = v;
    else d[k] = v;
  });
  if ('template_id' in d && !d.template_id) delete d.isian;
  return d;
}

/** Jalankan fungsi async sambil menonaktifkan tombol. */
async function sibuk(tombol, fn) {
  const teks = tombol ? tombol.innerHTML : '';
  if (tombol) { tombol.disabled = true; tombol.innerHTML = 'Memproses…'; }
  try { return await fn(); } finally { if (tombol) { tombol.disabled = false; tombol.innerHTML = teks; } }
}
