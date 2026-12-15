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
  return j.data;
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
  </div>`;
}

function dataForm(form) {
  const d = {};
  new FormData(form).forEach((v, k) => { d[k] = typeof v === 'string' ? v.trim() : v; });
  return d;
}

/** Jalankan fungsi async sambil menonaktifkan tombol. */
async function sibuk(tombol, fn) {
  const teks = tombol ? tombol.innerHTML : '';
  if (tombol) { tombol.disabled = true; tombol.innerHTML = 'Memproses…'; }
  try { return await fn(); } finally { if (tombol) { tombol.disabled = false; tombol.innerHTML = teks; } }
}
