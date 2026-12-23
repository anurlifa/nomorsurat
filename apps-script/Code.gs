/**
 * ============================================================================
 *  API PENOMORAN SURAT KELUAR FAKULTAS TEKNIK  —  Google Apps Script
 * ============================================================================
 *  Data disimpan di Google Sheets (spreadsheet tempat skrip ini dipasang).
 *  Tampilan (github.io) memanggil API ini lewat URL Web App.
 *
 *  Cara pasang singkat (lihat README untuk detail):
 *   1. Buat Google Sheet baru → Ekstensi → Apps Script → tempel seluruh file ini.
 *   2. Pilih fungsi `pasang` → Jalankan (beri izin).
 *   3. Terapkan → Deployment baru → Aplikasi web
 *        Jalankan sebagai: Saya,  Yang memiliki akses: Siapa saja.
 *   4. Salin URL Web App ke assets/config.js di repo github.io.
 *
 *  Format nomor : {nomorUrut}/{kodeUniversitas}/{kodeFakultas}/{kodeJenis}/{tahun}
 *  contoh       : 5979/071073/FT/KL/2026
 * ============================================================================
 */

const TZ = 'Asia/Jakarta';
const PRODI = ['Teknik Informatika', 'Teknik Industri'];
const STATUS_PEMOHON = ['Mahasiswa', 'Dosen', 'Tendik'];
const SESI_DETIK = 6 * 60 * 60; // sesi login admin: 6 jam sejak aktivitas terakhir

const SKEMA = {
  Pengaturan: ['kunci', 'nilai'],
  JenisSurat: ['id', 'kode', 'uraian', 'contoh', 'bidang', 'urutan', 'aktif', 'kata_kunci'],
  Surat: ['id', 'kode_lacak', 'sumber', 'nama_pemohon', 'status_pemohon', 'kontak', 'prodi', 'tanggal_surat',
    'jenis_id', 'keperluan', 'tujuan', 'atas_nama', 'status', 'catatan_admin', 'nomor_surat', 'slot_id',
    'diproses_oleh', 'diproses_at', 'dibuat_at', 'jenis_saran', 'isian', 'dokumen'],
  SlotNomor: ['id', 'tahun', 'nomor_urut', 'sisipan', 'tanggal', 'status', 'surat_id', 'catatan'],
  Pengguna: ['id', 'username', 'nama', 'peran', 'salt', 'hash'],
  Log: ['waktu', 'pengguna', 'surat_id', 'aksi', 'detail'],
  TanggalMerah: ['tanggal', 'nama', 'sumber', 'aktif'],
  Template: ['id', 'nama', 'jenis_id', 'file_id', 'isian', 'aktif', 'diubah_at'],
};
// Kalender publik Google "Hari libur di Indonesia" (dipakai untuk mengisi tab TanggalMerah).
const KALENDER_LIBUR = 'en.indonesian#holiday@group.v.calendar.google.com';
const KALENDER_LIBUR_ID = 'id.indonesian#holiday@group.v.calendar.google.com';
const KOLOM_ANGKA = ['id', 'tahun', 'nomor_urut', 'surat_id', 'jenis_id', 'slot_id', 'urutan', 'aktif'];

// Kode jenis surat resmi Fakultas Teknik: [kode, uraian, contoh penggunaan, bidang]
const KODE_SURAT = [
  ["AK.Ia","Pendidikan formal","","Akademik"],
  ["AK.Ib","Diklat prajabatan","","Akademik"],
  ["AK.IIa","Perkuliahan, tutorial di lab, microteaching, kebun percobaan & praktek lapangan","","Akademik"],
  ["AK.IIb","Membimbing seminar","","Akademik"],
  ["AK.IIc","Membimbing KKN, PKL","PPL","Akademik"],
  ["AK.IId","Membimbing disertasi, tesis, skripsi & laporan akhir studi","Sempro, ST pembimbing skripsi, ST pembimbing PKM","Akademik"],
  ["AK.IIe","Penguji ujian akhir","","Akademik"],
  ["AK.IIf","Membina kegiatan mahasiswa","Perwalian","Akademik"],
  ["AK.IIg","Mengembangkan program kuliah","","Akademik"],
  ["AK.IIh","Mengembangkan bahan kuliah","Menyusun buku UMKM, buku ajar","Akademik"],
  ["AK.IIi","Menyampaikan orasi ilmiah","","Akademik"],
  ["AK.IIj","Menduduki jabatan pimpinan perguruan tinggi","","Akademik"],
  ["AK.IIk","Membimbing akademik dosen yang lebih rendah jabatannya","","Akademik"],
  ["AK.IIl","Melaksanakan kegiatan detasering dan pencangkokan akademik dosen","","Akademik"],
  ["AK.IIm","Melakukan kegiatan pengembangan diri untuk meningkatkan kompetensi","Pekerti","Akademik"],
  ["AK.IIIa","Menghasilkan karya ilmiah","Prosiding, artikel ilmiah, book chapter","Akademik"],
  ["AK.IIIb","Menerjemahkan/menyadur buku ilmiah","","Akademik"],
  ["AK.IIIc","Mengedit/menyunting karya ilmiah","Editor jurnal, mengelola jurnal","Akademik"],
  ["AK.IIId","Membuat rencana dan karya teknologi yang dipatenkan","HAKI","Akademik"],
  ["AK.IIIe","Membuat rancangan dan karya teknologi, rancangan dan karya seni monumental/seni pe…","","Akademik"],
  ["AK.IVa","Menduduki jabatan pimpinan","","Akademik"],
  ["AK.IVb","Melaksanakan pengembangan hasil pendidikan dan penelitian","","Akademik"],
  ["AK.IVc","Memberi latihan/penyuluhan/penataran/ceramah pada masyarakat","","Akademik"],
  ["AK.IVd","Memberi pelayanan kepada masyarakat atau kegiatan lain yang menunjang pelaksanaan t…","","Akademik"],
  ["AK.IVe","Membuat/menulis karya pengabdian","","Akademik"],
  ["AK.Va","Menjadi anggota dalam suatu panitia/badan pada perguruan tinggi","","Akademik"],
  ["AK.Vb","Menjadi anggota panitia/badan pada lembaga pemerintahan","","Akademik"],
  ["AK.Vc","Menjadi anggota organisasi profesi dosen","Anggota profesi","Akademik"],
  ["AK.Vd","Mewakili perguruan tinggi/lembaga pemerintah","","Akademik"],
  ["AK.Ve","Menjadi anggota delegasi nasional ke pertemuan internasional","","Akademik"],
  ["AK.Vf","Berperan secara aktif dalam pertemuan ilmiah","Narasumber, kepanitiaan dosen, kegiatan penunjang tri dharma lainnya","Akademik"],
  ["AK.Vg","Mendapatkan penghargaan/tanda jasa","","Akademik"],
  ["AK.Vh","Menulis buku SLTA ke bawah yang diterbitkan dan diedarkan secara nasional","","Akademik"],
  ["AK.Vi","Mempunyai potensi di bidang olahraga/humaniora","","Akademik"],
  ["AK.Vj","Keanggotaan dalam tim penilai","Review","Akademik"],
  ["KL","Kelembagaan","","Kelembagaan"],
  ["KM","Kemahasiswaan","","Kemahasiswaan"],
  ["KP","Kepegawaian","","Kepegawaian"],
  ["KU","Keuangan","","Keuangan"],
  ["SP","Sarana prasarana","","Sarana prasarana"],
  ["UD","Undangan","","Undangan"],
  ["UM","Lain-lain","","Lain-lain"],
];

// Kata kunci untuk menebak jenis surat dari isian "keperluan" (dapat diubah di menu Jenis Surat).
// Pisahkan dengan koma. Frasa beberapa kata otomatis berbobot lebih besar;
// tambahkan *angka untuk mengatur bobot sendiri, mis. "undangan*3".
const KATA_KUNCI_AWAL = {
  'AK.Ia': 'studi lanjut, tugas belajar, izin belajar, pendidikan formal, kuliah s2, kuliah s3',
  'AK.Ib': 'prajabatan, diklat prajabatan, latsar, orientasi pegawai baru',
  'AK.IIa': 'perkuliahan, mengajar, pengampu, dosen pengampu, mata kuliah, praktikum, asisten praktikum, tutorial, microteaching, kuliah lapangan, team teaching, beban mengajar, jadwal kuliah',
  'AK.IIb': 'pembimbing seminar, membimbing seminar, bimbingan seminar',
  'AK.IIc': 'kkn, pkl, ppl, magang, praktik kerja lapangan, praktek kerja lapangan, kerja praktek, kerja praktik, pembimbing lapangan, pembimbing pkl, pembimbing magang, pembimbing kkn',
  'AK.IId': 'skripsi, tesis, disertasi, tugas akhir, sempro, seminar proposal, pembimbing skripsi, pembimbing tugas akhir, pembimbing pkm, pkm, bimbingan skripsi, laporan akhir studi, penguji sempro, penguji seminar proposal',
  'AK.IIe': 'penguji, menguji, penguji skripsi, sidang skripsi, ujian skripsi, ujian akhir, sidang tugas akhir, ujian tugas akhir, ujian komprehensif, penguji tugas akhir',
  'AK.IIf': 'perwalian, dosen wali, pembina, membina, pembina ukm, pembina himpunan, pendamping lomba, dosen pendamping, pendamping mahasiswa, pembimbing lomba, pembimbing ukm',
  'AK.IIg': 'kurikulum, pengembangan kurikulum, program kuliah, rps, penyusunan rps, silabus',
  'AK.IIh': 'bahan ajar, buku ajar, modul, modul praktikum, diktat, bahan kuliah, buku umkm, menyusun buku',
  'AK.IIi': 'orasi ilmiah, orasi',
  'AK.IIj': 'pimpinan perguruan tinggi, rektor, wakil rektor',
  'AK.IIk': 'membimbing dosen, pembimbing dosen, mentor dosen, dosen junior',
  'AK.IIl': 'detasering, pencangkokan',
  'AK.IIm': 'pekerti, applied approach, pelatihan, workshop, bimtek, bimbingan teknis, diklat, kursus, pengembangan diri, peserta pelatihan, peserta workshop, mengikuti pelatihan, mengikuti workshop',
  'AK.IIIa': 'karya ilmiah, artikel, jurnal, prosiding, publikasi, book chapter, pemakalah, presentasi makalah, konferensi, conference, penelitian, hibah penelitian, laporan penelitian',
  'AK.IIIb': 'terjemahan, menerjemahkan, penerjemah, menyadur',
  'AK.IIIc': 'editor, penyunting, menyunting, editor jurnal, pengelola jurnal, mengelola jurnal, dewan redaksi, redaksi',
  'AK.IIId': 'haki, hki, paten, hak cipta, kekayaan intelektual',
  'AK.IIIe': 'karya teknologi, rancangan teknologi, karya seni, prototipe, purwarupa',
  'AK.IVa': 'jabatan, kaprodi, ketua program studi, sekretaris program studi, kepala laboratorium, kepala lab',
  'AK.IVb': 'pengembangan hasil penelitian, hilirisasi, penerapan hasil penelitian',
  'AK.IVc': 'pengabdian, pengabdian kepada masyarakat, pengabdian masyarakat, abdimas, penyuluhan, ceramah, penataran, sosialisasi, pelatihan masyarakat',
  'AK.IVd': 'pelayanan masyarakat, pelayanan kepada masyarakat, bakti sosial, baksos',
  'AK.IVe': 'karya pengabdian, artikel pengabdian, jurnal pengabdian, laporan pengabdian',
  'AK.Va': 'senat, anggota senat, badan perguruan tinggi',
  'AK.Vb': 'lembaga pemerintahan, kementerian, pemerintah daerah, pemda',
  'AK.Vc': 'organisasi profesi, anggota profesi, asosiasi, aptikom',
  'AK.Vd': 'mewakili, perwakilan, mewakili universitas, mewakili fakultas, mewakili perguruan tinggi',
  'AK.Ve': 'delegasi, delegasi nasional, pertemuan internasional',
  'AK.Vf': 'narasumber, pemateri, pembicara, moderator, keynote, juri, panitia, kepanitiaan, anggota panitia, ketua panitia, sekretaris panitia, penunjang tri dharma, seminar, webinar, peserta seminar, mengikuti seminar, narasumber pelatihan, narasumber workshop, narasumber seminar, pemateri pelatihan, pemateri workshop, pemateri seminar',
  'AK.Vg': 'penghargaan, tanda jasa, award, satyalancana',
  'AK.Vh': 'buku slta, buku sma, buku sekolah',
  'AK.Vi': 'olahraga, humaniora, atlet, pertandingan',
  'AK.Vj': 'review, reviewer, mereview, penilai, tim penilai, asesor, penelaah, reviewer jurnal, review jurnal, reviewer artikel, reviewer hibah',
  'KL': 'kelembagaan, akreditasi, kerjasama, kerja sama, mou, moa, borang, visitasi, ban pt, lam, audit mutu, ami, renstra, laporan kinerja',
  'KM': 'kemahasiswaan, mahasiswa, beasiswa, aktif kuliah, keterangan aktif, dispensasi, cuti akademik, lomba, kompetisi, bem, himpunan, ukm, ormawa, kegiatan mahasiswa, rekomendasi, izin kegiatan',
  'KP': 'kepegawaian, pegawai, cuti pegawai, cuti tahunan, kenaikan pangkat, jabatan fungsional, jafung, serdos, sertifikasi dosen, homebase, pensiun, mutasi, pengangkatan, kontrak kerja, rekrutmen, lamaran kerja',
  'KU': 'keuangan, honor, honorarium, pembayaran, pembayaran honor, ukt, spp, anggaran, dana, biaya, pencairan, pencairan dana, kwitansi, rab, tagihan, uang transport',
  'SP': 'sarana, prasarana, sarana prasarana, peminjaman, pinjam, ruang, ruangan, gedung, aula, kendaraan, mobil, inventaris, perbaikan, pengadaan, fasilitas, proyektor, peminjaman ruang, peminjaman aula',
  'UD': 'undangan*3, mengundang*3, undangan rapat, rapat, pertemuan',
  'UM': '',
};

// ============================================================================
//  PEMASANGAN (jalankan sekali dari editor Apps Script)
// ============================================================================
function pasang() {
  mulaiPermintaan();
  hapusCacheData();
  const s = ss();
  s.setSpreadsheetTimeZone(TZ);
  Object.keys(SKEMA).forEach((nama) => {
    let sh = s.getSheetByName(nama);
    if (!sh) sh = s.insertSheet(nama);
    sh.getRange(1, 1, sh.getMaxRows(), SKEMA[nama].length).setNumberFormat('@'); // semua sel teks
    sh.getRange(1, 1, 1, SKEMA[nama].length).setValues([SKEMA[nama]]).setFontWeight('bold');
    sh.setFrozenRows(1);
  });
  const def = s.getSheetByName('Sheet1') || s.getSheetByName('Lembar1');
  if (def && def.getLastRow() === 0 && s.getSheets().length > 1) s.deleteSheet(def);

  const p = muatPengaturan();
  const awal = {
    kode_universitas: '071073',
    kode_fakultas: 'FT',
    cadangan_hari_kerja: '3',
    cadangan_sabtu: '3',
    cadangan_minggu: '0',
    izinkan_sisipan: '1',
    izinkan_besok: '1',
  };
  awal['mulai_' + hariIni().slice(0, 4)] = hariIni();
  Object.keys(awal).forEach((k) => { if (p[k] === undefined) setPengaturan(k, awal[k]); });

  const J = new Tabel('JenisSurat');
  if (J.semua().length === 0) {
    J.tambahBanyak(KODE_SURAT.map((k, i) => ({ kode: k[0], uraian: k[1], contoh: k[2], bidang: k[3], urutan: i + 1, aktif: 1, kata_kunci: KATA_KUNCI_AWAL[k[0]] || '' })));
  }
  const U = new Tabel('Pengguna');
  if (U.semua().length === 0) {
    const salt = Utilities.getUuid();
    U.tambah({ username: 'admin', nama: 'Admin Fakultas', peran: 'admin', salt: salt, hash: hashPassword('admin123', salt) });
  }
  let libur = '';
  try { libur = ' ' + sinkronTanggalMerah(Number(hariIni().slice(0, 4))).pesan; } catch (e) { libur = ' (Tanggal merah belum terisi: ' + e.message + ')'; }
  catatLog(null, null, 'pasang', 'Pemasangan / pembaruan struktur');
  return 'Selesai. Login awal: admin / admin123 (segera ganti).' + libur;
}

/**
 * Jalankan SEKALI dari editor Apps Script (pilih fungsi ini lalu ▶ Jalankan) agar skrip
 * mendapat izin membaca Google Calendar, lalu mengisi tanggal merah tahun ini & tahun depan.
 */
function izinkanKalender() {
  mulaiPermintaan();
  const t = Number(hariIni().slice(0, 4));
  const hasil = [t, t + 1].map((th) => sinkronTanggalMerah(th).pesan);
  Logger.log(hasil.join('\n'));
  return hasil.join(' ');
}

/**
 * Ambil tanggal merah satu tahun dari kalender libur Indonesia milik Google dan simpan ke tab
 * TanggalMerah. Baris yang ditambahkan manual tidak diubah; status aktif/nonaktif baris Google
 * yang sudah ada dipertahankan.
 */
function sinkronTanggalMerah(tahun) {
  const ambil = (id) => {
    let cal = CalendarApp.getCalendarById(id);
    if (!cal) cal = CalendarApp.subscribeToCalendar(id, { hidden: true });
    return cal.getEvents(new Date(tahun - 1, 11, 31), new Date(tahun + 1, 0, 2)); // sedikit dilebarkan; disaring per tanggal di bawah
  };
  const tz = Session.getScriptTimeZone();
  const keTanggal = (d) => Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  const peristiwa = [];
  ambil(KALENDER_LIBUR).forEach((e) => {
    const mulai = keTanggal(e.isAllDayEvent() ? e.getAllDayStartDate() : e.getStartTime());
    const akhir = e.isAllDayEvent() ? tambahHari(keTanggal(e.getAllDayEndDate()), -1) : mulai;
    const ket = String(e.getTitle() || '') + ' ' + String(e.getDescription() || '');
    // "Public holiday" & cuti bersama = tanggal merah; "Observance" (hari peringatan) tidak.
    const libur = /public holiday|joint holiday|cuti bersama|collective leave|national holiday/i.test(ket) && !/observance/i.test(ket);
    for (let d = mulai; d <= akhir; d = tambahHari(d, 1)) {
      if (d.slice(0, 4) === String(tahun)) peristiwa.push({ tanggal: d, nama: String(e.getTitle()), aktif: libur ? 1 : 0 });
    }
  });
  // Nama dalam bahasa Indonesia bila tersedia.
  try {
    const nama = {};
    ambil(KALENDER_LIBUR_ID).forEach((e) => {
      const d = keTanggal(e.isAllDayEvent() ? e.getAllDayStartDate() : e.getStartTime());
      (nama[d] = nama[d] || []).push(String(e.getTitle()));
    });
    const dipakai = {};
    peristiwa.forEach((x) => {
      const daftar = nama[x.tanggal] || [];
      const i = dipakai[x.tanggal] || 0;
      if (daftar[i]) { x.nama = daftar[i]; dipakai[x.tanggal] = i + 1; }
    });
  } catch (e) { /* tetap pakai nama bahasa Inggris */ }

  return denganKunci(() => {
    const T = new Tabel('TanggalMerah');
    const semua = T.semua();
    const lama = {};
    semua.filter((x) => x.sumber === 'google' && x.tanggal.slice(0, 4) === String(tahun)).forEach((x) => { lama[x.tanggal + '|' + x.nama] = x.aktif; });
    const tersisa = semua.filter((x) => !(x.sumber === 'google' && x.tanggal.slice(0, 4) === String(tahun)));
    const baru = peristiwa.map((x) => ({ tanggal: x.tanggal, nama: x.nama, sumber: 'google',
      aktif: (x.tanggal + '|' + x.nama) in lama ? lama[x.tanggal + '|' + x.nama] : x.aktif }));
    T.tulisUlang(tersisa.concat(baru).sort((a, b) => cmp(a.tanggal, b.tanggal)));
    setPengaturan('libur_sinkron_' + tahun, sekarang());
    const n = baru.filter((x) => x.aktif === 1).length;
    return { tahun: tahun, jumlah: baru.length, libur: n, pesan: 'Tanggal merah ' + tahun + ': ' + n + ' hari libur dari ' + baru.length + ' tanggal di Google Calendar.' };
  });
}

/** Tanggal merah aktif: { 'YYYY-MM-DD': 'nama' } untuk tahun tsb & tahun berikutnya. */
function daftarLibur(tahun) {
  _mem.libur = _mem.libur || {};
  if (_mem.libur[tahun]) return _mem.libur[tahun];
  const o = {};
  let rows = [];
  try { rows = new Tabel('TanggalMerah').semua(); } catch (e) { rows = []; } // sheet belum ada
  rows.forEach((x) => {
    const th = Number(String(x.tanggal).slice(0, 4));
    if (x.aktif === 1 && (th === tahun || th === tahun + 1)) o[x.tanggal] = o[x.tanggal] ? o[x.tanggal] + ', ' + x.nama : x.nama;
  });
  return (_mem.libur[tahun] = o);
}

// ============================================================================
//  WEB APP
// ============================================================================
function doGet() {
  return keluaran({ ok: true, data: 'API Penomoran Surat Keluar FT aktif.' });
}

function doPost(e) {
  let hasil;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    mulaiPermintaan();
    // Satu panggilan cache sekaligus: penanda skema + sesi login (lebih cepat daripada dua panggilan).
    const kunci = [KUNCI_SKEMA].concat(req.token ? ['sesi_' + req.token] : []);
    const c = CacheService.getScriptCache().getAll(kunci);
    _mem.sesiRaw = req.token ? (c['sesi_' + req.token] || null) : null;
    if (!c[KUNCI_SKEMA]) pastikanKolomBaru();
    hasil = { ok: true, data: proses(req) };
  } catch (err) {
    hasil = { ok: false, galat: err.message || String(err), kode: err.kode || '' };
  }
  return keluaran(hasil);
}

/**
 * Pembaruan struktur otomatis untuk Sheet yang dipasang dengan versi lama:
 * menambah judul kolom baru dan mengisi kata kunci awal.
 */
const KUNCI_SKEMA = 'skema-' + Object.keys(SKEMA).map((k) => SKEMA[k].length).join('.');
function pastikanKolomBaru() {
  const cache = CacheService.getScriptCache();
  const versi = KUNCI_SKEMA;
  const s = ss();
  Object.keys(SKEMA).forEach((nama) => {
    let sh = s.getSheetByName(nama);
    if (!sh && (nama === 'TanggalMerah' || nama === 'Template') && s.getSheetByName('SlotNomor')) {
      sh = s.insertSheet(nama);
      sh.setFrozenRows(1);
    }
    if (!sh) return;
    const n = SKEMA[nama].length;
    if (sh.getMaxColumns() < n) sh.insertColumnsAfter(sh.getMaxColumns(), n - sh.getMaxColumns());
    if (String(sh.getRange(1, n).getValue()) === SKEMA[nama][n - 1]) return;
    sh.getRange(1, n, sh.getMaxRows(), 1).setNumberFormat('@');
    sh.getRange(1, 1, 1, n).setValues([SKEMA[nama]]).setFontWeight('bold');
    if (nama === 'JenisSurat') {
      const J = new Tabel('JenisSurat');
      J.semua().forEach((j) => { if (!j.kata_kunci && KATA_KUNCI_AWAL[j.kode]) J.ubah(Object.assign(j, { kata_kunci: KATA_KUNCI_AWAL[j.kode] })); });
    }
  });
  hapusCacheData();
  cache.put(versi, '1', 21600);
}

/**
 * Tebak jenis surat dari teks keperluan berdasarkan kata kunci tiap jenis.
 * @return {jenis, skor, cocok:[...]} atau null bila tidak ada yang cocok.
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

function keluaran(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

const AKSI_PUBLIK = {
  info: () => ({
    prodi: PRODI,
    status_pemohon: STATUS_PEMOHON,
    jenis: daftarJenis(true),
    kode_universitas: pengaturan('kode_universitas', '071073'),
    kode_fakultas: pengaturan('kode_fakultas', 'FT'),
    hari_ini: hariIni(),
    batas_tanggal: batasTanggal(),
    template: daftarTemplate(true).map(templatePublik),
  }),
  ajukan: (r) => denganKunci(() => {
    const d = validasiSurat(r.data || {}, true);
    const S = new Tabel('Surat');
    const kode = kodeLacakBaru(S);
    const baru = S.tambah(Object.assign(d, {
      kode_lacak: kode, sumber: 'permohonan', status: 'menunggu', catatan_admin: '', nomor_surat: '',
      slot_id: '', diproses_oleh: '', diproses_at: '', dibuat_at: sekarang(),
    }));
    catatLog(null, baru.id, 'permohonan_baru', d.nama_pemohon);
    return { kode_lacak: kode };
  }),
  cek: (r) => {
    const kode = String(r.kode || '').trim().toUpperCase();
    const s = new Tabel('Surat').semua().find((x) => x.kode_lacak === kode);
    if (!s) throw galat('Kode lacak tidak ditemukan.');
    return publikSurat(s);
  },
  login: (r) => {
    const u = new Tabel('Pengguna').semua().find((x) => x.username === String(r.username || '').trim());
    if (!u || hashPassword(String(r.password || ''), u.salt) !== u.hash) throw galat('Username atau password salah.');
    const token = Utilities.getUuid() + Utilities.getUuid();
    const sesi = { id: u.id, username: u.username, nama: u.nama, peran: u.peran };
    CacheService.getScriptCache().put('sesi_' + token, JSON.stringify(Object.assign({ t: Date.now() }, sesi)), SESI_DETIK);
    catatLog(sesi, null, 'login', '');
    return { token: token, pengguna: sesi, info: AKSI_PUBLIK.info() }; // info sekaligus: hemat satu permintaan
  },
};

const AKSI_ADMIN = {
  logout: (r) => { CacheService.getScriptCache().remove('sesi_' + r.token); return true; },
  saya: (r, u) => u,

  dasbor: () => {
    const tahun = Number(hariIni().slice(0, 4));
    const surat = suratLengkap();
    const slot = new Tabel('SlotNomor').semua().filter((s) => s.tahun === tahun);
    return {
      tahun: tahun,
      menunggu: surat.filter((s) => s.status === 'menunggu').sort((a, b) => cmp(a.dibuat_at, b.dibuat_at)),
      terbaru: surat.filter((s) => s.status === 'disetujui').sort((a, b) => cmp(b.diproses_at, a.diproses_at)).slice(0, 8),
      terpakai: slot.filter((s) => s.status === 'terpakai').length,
      cadangan: slot.filter((s) => s.status === 'cadangan').length,
      terakhir: slot.reduce((m, s) => Math.max(m, s.nomor_urut), 0) || null,
      belum_mulai: slot.length === 0,
      mulai: cfgTahun(tahun).mulai,
      nomor_awal: cfgTahun(tahun).nomorAwal,
    };
  },

  daftarSurat: (r) => {
    const q = String(r.q || '').toLowerCase().trim();
    return suratLengkap()
      .filter((s) => !r.status || r.status === 'semua' || s.status === r.status)
      .filter((s) => !q || [s.nama_pemohon, s.keperluan, s.tujuan, s.nomor_surat, s.kode_lacak].join(' ').toLowerCase().indexOf(q) >= 0)
      .sort((a, b) => cmp(b.dibuat_at, a.dibuat_at))
      .slice(0, 300);
  },

  detailSurat: (r) => {
    const s = suratLengkap().find((x) => x.id === Number(r.id));
    if (!s) throw galat('Data tidak ditemukan.');
    let pratinjau = null;
    if (s.status === 'menunggu') {
      try {
        const rc = rencanaAlokasi(s.tanggal_surat);
        pratinjau = { nomor_surat: formatNomor(rc.slot.nomor_urut, rc.slot.sisipan, s.kode_jenis || '[jenis]', rc.tahun), cara: rc.cara };
      } catch (err) {
        pratinjau = { galat: err.message };
      }
    }
    const log = new Tabel('Log').semua().filter((l) => l.surat_id === s.id).reverse();
    return { surat: s, pratinjau: pratinjau, log: log };
  },

  simpanSurat: (r, u) => denganKunci(() => {
    const S = new Tabel('Surat');
    const s = S.semua().find((x) => x.id === Number(r.id));
    if (!s) throw galat('Data tidak ditemukan.');
    if (['menunggu', 'disetujui'].indexOf(s.status) < 0) throw galat('Data dengan status ini tidak dapat diubah.');
    const d = validasiSurat(r.data || {}, false);
    if (s.status === 'disetujui' && d.tanggal_surat !== s.tanggal_surat) {
      throw galat('Tanggal surat yang sudah bernomor tidak dapat diubah. Batalkan nomor terlebih dahulu, lalu terbitkan ulang.');
    }
    // Hitung nomor dulu (bila disetujui) agar data tidak berubah sebagian saat gagal.
    let rc = null;
    if (r.setujui && s.status === 'menunggu') rc = rencanaNomor(d, (r.data || {}).nomor_manual);
    Object.assign(s, d, { catatan_admin: String((r.data || {}).catatan_admin || '').trim().slice(0, 1000) });
    const jenis = jenisById(s.jenis_id);
    if (s.status === 'disetujui') {
      const slot = new Tabel('SlotNomor').semua().find((x) => x.id === s.slot_id);
      if (slot) s.nomor_surat = formatNomor(slot.nomor_urut, slot.sisipan, jenis.kode, slot.tahun);
    }
    if (rc) {
      const slot = terapkanAlokasi(rc, s.id);
      Object.assign(s, {
        status: 'disetujui', slot_id: slot.id, diproses_oleh: u.nama, diproses_at: sekarang(),
        nomor_surat: formatNomor(slot.nomor_urut, slot.sisipan, jenis.kode, rc.tahun),
      });
      catatLog(u, s.id, 'terbitkan_nomor', s.nomor_surat + ' (' + rc.cara + ')');
    } else {
      catatLog(u, s.id, 'ubah_data', '');
    }
    S.ubah(s);
    return { id: s.id, nomor_surat: s.nomor_surat, status: s.status };
  }),

  tolak: (r, u) => denganKunci(() => {
    const S = new Tabel('Surat');
    const s = S.semua().find((x) => x.id === Number(r.id));
    if (!s || s.status !== 'menunggu') throw galat('Hanya permohonan berstatus menunggu yang dapat ditolak.');
    const alasan = String(r.catatan || '').trim();
    if (!alasan) throw galat('Isi alasan penolakan pada kolom catatan admin.');
    Object.assign(s, { status: 'ditolak', catatan_admin: alasan, diproses_oleh: u.nama, diproses_at: sekarang() });
    S.ubah(s);
    catatLog(u, s.id, 'tolak', alasan);
    return true;
  }),

  batalkan: (r, u) => denganKunci(() => {
    const S = new Tabel('Surat');
    const s = S.semua().find((x) => x.id === Number(r.id));
    if (!s || s.status !== 'disetujui') throw galat('Hanya surat yang sudah bernomor yang dapat dibatalkan.');
    const lama = s.nomor_surat;
    lepasNomor(s.slot_id, lama);
    Object.assign(s, {
      status: 'dibatalkan', slot_id: '',
      catatan_admin: ((s.catatan_admin ? s.catatan_admin + '\n' : '') + 'Nomor ' + lama + ' dibatalkan & menjadi nomor kosong yang dapat dipakai surat lain.'),
    });
    S.ubah(s);
    catatLog(u, s.id, 'batalkan', lama);
    return true;
  }),

  /** Ganti nomor surat yang sudah terbit dengan nomor manual; nomor lama menjadi nomor kosong. */
  gantiNomor: (r, u) => denganKunci(() => {
    const S = new Tabel('Surat');
    const s = S.semua().find((x) => x.id === Number(r.id));
    if (!s || s.status !== 'disetujui') throw galat('Hanya surat yang sudah bernomor yang dapat diganti nomornya.');
    if (!String(r.nomor_manual || '').trim()) throw galat('Isi nomor baru.');
    const T = new Tabel('SlotNomor');
    const lamaSlot = T.semua().find((x) => x.id === s.slot_id);
    const tahun = Number(s.tanggal_surat.slice(0, 4));
    // hitung dengan menganggap nomor lama sudah kosong (agar nomor yang sama/sela dapat dipilih)
    const slots = T.semua().filter((x) => x.tahun === tahun).map((x) => (lamaSlot && x.id === lamaSlot.id ? Object.assign({}, x, { status: 'cadangan', surat_id: '' }) : x));
    const rc = hitungManual(slots, r.nomor_manual, s.tanggal_surat, hariIni(), cfgTahun(tahun));
    if (lamaSlot && rc.slot.id === lamaSlot.id) throw galat('Nomor baru sama dengan nomor sekarang.');
    const lama = s.nomor_surat;
    lepasNomor(s.slot_id, lama);
    const slot = terapkanAlokasi(rc, s.id);
    s.slot_id = slot.id;
    s.nomor_surat = formatNomor(slot.nomor_urut, slot.sisipan, jenisById(s.jenis_id).kode, rc.tahun);
    s.catatan_admin = (s.catatan_admin ? s.catatan_admin + '\n' : '') + 'Nomor diganti dari ' + lama + ' menjadi ' + s.nomor_surat + '.';
    S.ubah(s);
    catatLog(u, s.id, 'ganti_nomor', lama + ' → ' + s.nomor_surat);
    return { id: s.id, nomor_surat: s.nomor_surat };
  }),

  /** Buat dokumen Word dari template untuk surat yang sudah bernomor; isian ikut disimpan. */
  buatDokumen: (r, u) => {
    const hasil = denganKunci(() => {
      const S = new Tabel('Surat');
      const s = S.semua().find((x) => x.id === Number(r.id));
      if (!s) throw galat('Data tidak ditemukan.');
      if (s.status !== 'disetujui') throw galat('Dokumen dapat dibuat setelah nomor surat terbit.');
      const tpl = daftarTemplate(false).find((t) => t.id === Number(r.template_id));
      if (!tpl) throw galat('Pilih format surat (template).');
      const nilai = bersihkanIsian(tpl, r.isian);
      s.isian = JSON.stringify({ template_id: tpl.id, nilai: nilai });
      const slot = new Tabel('SlotNomor').semua().find((x) => x.id === s.slot_id) || {};
      const lengkap = suratLengkap().find((x) => x.id === s.id);
      const isi = nilaiPenanda(tpl, Object.assign({}, lengkap, { isian: s.isian }), slot, nilai);
      const kosong = tpl.isian.filter((f) => !f.otomatis && !String(isi[f.kunci] || '').trim()).map((f) => f.label);
      const blob = isiDocx(DriveApp.getFileById(tpl.file_id).getBlob(), isi);
      const namaFile = (tpl.nama + ' - ' + (s.atas_nama || s.nama_pemohon) + ' - ' + s.nomor_surat).replace(/[\\/:*?"<>|]+/g, '-').slice(0, 150) + '.docx';
      blob.setName(namaFile);
      // Arsip di Google Drive (versi sebelumnya untuk surat ini dibuang ke sampah).
      if (s.dokumen) { try { DriveApp.getFileById(s.dokumen).setTrashed(true); } catch (e) { /* abaikan */ } }
      const arsip = folderAplikasi('Arsip Surat').createFile(blob);
      s.dokumen = arsip.getId();
      S.ubah(s);
      catatLog(u, s.id, 'buat_dokumen', tpl.nama);
      return { nama_file: namaFile, base64: Utilities.base64Encode(blob.getBytes()), url: arsip.getUrl(), kosong: kosong };
    });
    return hasil;
  },

  /** Isian yang pernah dipakai (terbaru dulu) — untuk saran & isi otomatis data dosen. */
  isianRiwayat: () => new Tabel('Surat').semua().filter((s) => s.isian)
    .sort((a, b) => cmp(b.diproses_at || b.dibuat_at, a.diproses_at || a.dibuat_at)).slice(0, 300)
    .map((s) => { try { return JSON.parse(s.isian).nilai || {}; } catch (e) { return {}; } }),

  /** Nomor kosong (cadangan & bekas dibatalkan) satu tahun, untuk pilihan nomor manual. */
  nomorKosong: (r) => {
    const tahun = Number(r.tahun) || Number(hariIni().slice(0, 4));
    if (tahun <= Number(hariIni().slice(0, 4))) denganKunci(() => tutupHariTahun(tahun));
    const T = new Tabel('SlotNomor').semua().filter((x) => x.tahun === tahun);
    const terakhir = T.reduce((m, x) => Math.max(m, x.nomor_urut), cfgTahun(tahun).nomorAwal - 1);
    return {
      terakhir: terakhir,
      kosong: T.filter((x) => x.status === 'cadangan')
        .sort((a, b) => a.nomor_urut - b.nomor_urut || Number(a.sisipan || 0) - Number(b.sisipan || 0))
        .map((x) => ({ nomor: x.nomor_urut + (x.sisipan ? '.' + x.sisipan : ''), tanggal: x.tanggal, catatan: x.catatan || '' })),
    };
  },

  bukaKembali: (r, u) => denganKunci(() => {
    const S = new Tabel('Surat');
    const s = S.semua().find((x) => x.id === Number(r.id));
    if (!s || ['ditolak', 'dibatalkan'].indexOf(s.status) < 0) throw galat('Data tidak dapat dibuka kembali.');
    Object.assign(s, { status: 'menunggu', nomor_surat: '', slot_id: '' });
    S.ubah(s);
    catatLog(u, s.id, 'buka_kembali', '');
    return true;
  }),

  buatLangsung: (r, u) => denganKunci(() => {
    const d = validasiSurat(r.data || {}, false);
    const rc = rencanaNomor(d, (r.data || {}).nomor_manual);
    const S = new Tabel('Surat');
    const s = S.tambah(Object.assign(d, {
      kode_lacak: kodeLacakBaru(S), sumber: 'langsung', status: 'menunggu',
      catatan_admin: String((r.data || {}).catatan_admin || '').trim().slice(0, 1000),
      nomor_surat: '', slot_id: '', diproses_oleh: '', diproses_at: '', dibuat_at: sekarang(),
    }));
    const slot = terapkanAlokasi(rc, s.id);
    Object.assign(s, {
      status: 'disetujui', slot_id: slot.id, diproses_oleh: u.nama, diproses_at: sekarang(),
      nomor_surat: formatNomor(slot.nomor_urut, slot.sisipan, jenisById(s.jenis_id).kode, rc.tahun),
    });
    S.ubah(s);
    catatLog(u, s.id, 'buat_langsung', s.nomor_surat + ' (' + rc.cara + ')');
    return { id: s.id, nomor_surat: s.nomor_surat };
  }),

  agenda: (r) => {
    const tahun = Number(r.tahun) || Number(hariIni().slice(0, 4));
    const slot = {};
    new Tabel('SlotNomor').semua().forEach((x) => { slot[x.id] = x; });
    const tahunAda = {};
    Object.keys(slot).forEach((k) => { tahunAda[slot[k].tahun] = 1; });
    tahunAda[tahun] = 1;
    const rows = suratLengkap()
      .filter((s) => s.status === 'disetujui' && slot[s.slot_id] && slot[s.slot_id].tahun === tahun)
      .filter((s) => !Number(r.bulan) || Number(s.tanggal_surat.slice(5, 7)) === Number(r.bulan))
      .filter((s) => !r.prodi || s.prodi === r.prodi)
      .filter((s) => !Number(r.jenis_id) || s.jenis_id === Number(r.jenis_id))
      .map((s) => Object.assign(s, { nomor_urut: slot[s.slot_id].nomor_urut, sisipan: slot[s.slot_id].sisipan }))
      .sort((a, b) => a.nomor_urut - b.nomor_urut || Number(a.sisipan || 0) - Number(b.sisipan || 0));
    return { rows: rows, tahun_ada: Object.keys(tahunAda).map(Number).sort((a, b) => b - a), jenis: daftarJenis(false) };
  },

  peta: (r) => {
    const tahun = Number(r.tahun) || Number(hariIni().slice(0, 4));
    const bulan = Number(r.bulan) || Number(hariIni().slice(5, 7));
    if (tahun <= Number(hariIni().slice(0, 4))) denganKunci(() => tutupHariTahun(tahun));
    const surat = {};
    suratLengkap().forEach((s) => { surat[s.id] = s; });
    const awalan = tahun + '-' + ('0' + bulan).slice(-2);
    const libur = daftarLibur(tahun);
    const nomor = new Tabel('SlotNomor').semua()
      .filter((s) => s.tahun === tahun && s.tanggal.slice(0, 7) === awalan)
      .sort((a, b) => a.nomor_urut - b.nomor_urut || Number(a.sisipan || 0) - Number(b.sisipan || 0))
      .map((s) => ({
        nomor: s.nomor_urut + (s.sisipan ? '.' + s.sisipan : ''), tanggal: s.tanggal, status: s.status, catatan: s.catatan || '',
        surat_id: s.surat_id, keterangan: s.surat_id && surat[s.surat_id] ? surat[s.surat_id].nomor_surat + ' — ' + surat[s.surat_id].keperluan : '',
        surat: s.surat_id && surat[s.surat_id] ? (function (x) {
          return { nomor_surat: x.nomor_surat, kode_jenis: x.kode_jenis, uraian_jenis: x.uraian_jenis, keperluan: x.keperluan,
            tujuan: x.tujuan, atas_nama: x.atas_nama, nama_pemohon: x.nama_pemohon, prodi: x.prodi, sumber: x.sumber,
            tanggal_surat: x.tanggal_surat };
        })(surat[s.surat_id]) : null,
      }));
    return {
      nomor: nomor,
      libur: Object.keys(libur).filter((t) => t.slice(0, 7) === awalan).sort().map((t) => ({ tanggal: t, nama: libur[t] })),
    };
  },

  tebakJenis: (r) => {
    const t = tebakJenis(String(r.keperluan || '') + ' ' + String(r.tujuan || ''), new Tabel('JenisSurat').semua());
    return t ? { jenis_id: t.jenis.id, kode: t.jenis.kode, uraian: t.jenis.uraian, cocok: t.cocok } : null;
  },

  gantiPassword: (r, u) => denganKunci(() => {
    const U = new Tabel('Pengguna');
    const p = U.semua().find((x) => x.id === u.id);
    if (!p || hashPassword(String(r.lama || ''), p.salt) !== p.hash) throw galat('Password lama salah.');
    if (String(r.baru || '').length < 8) throw galat('Password baru minimal 8 karakter.');
    p.salt = Utilities.getUuid();
    p.hash = hashPassword(String(r.baru), p.salt);
    U.ubah(p);
    catatLog(u, null, 'ganti_password', '');
    return true;
  }),
};

// Hanya peran admin
const AKSI_SUPERADMIN = {
  jenisDaftar: () => daftarJenis(false),
  jenisSimpan: (r, u) => denganKunci(() => {
    const J = new Tabel('JenisSurat');
    const d = r.data || {};
    const kode = String(d.kode || '').trim();
    const uraian = String(d.uraian || '').trim();
    if (!/^[A-Za-z0-9.\-]{1,20}$/.test(kode) || !uraian) throw galat('Kode (huruf/angka/titik, tanpa spasi & garis miring) dan uraian wajib diisi.');
    const semua = J.semua();
    if (semua.some((j) => j.kode === kode && j.id !== Number(d.id))) throw galat('Kode ' + kode + ' sudah digunakan.');
    const isi = { kode: kode, uraian: uraian, contoh: String(d.contoh || '').trim(), bidang: String(d.bidang || '').trim(), aktif: d.aktif ? 1 : 0,
      kata_kunci: String(d.kata_kunci || '').split(',').map((x) => x.trim()).filter(String).join(', ') };
    if (Number(d.id)) {
      const j = semua.find((x) => x.id === Number(d.id));
      if (!j) throw galat('Data tidak ditemukan.');
      J.ubah(Object.assign(j, isi));
    } else {
      J.tambah(Object.assign(isi, { urutan: semua.reduce((m, x) => Math.max(m, x.urutan), 0) + 1 }));
    }
    catatLog(u, null, 'jenis_surat', kode + ' - ' + uraian);
    return true;
  }),

  jenisUrutkan: (r, u) => denganKunci(() => {
    const ids = (r.ids || []).map(Number);
    const J = new Tabel('JenisSurat');
    const semua = J.semua();
    if (ids.length !== semua.length || ids.some((id) => !semua.some((j) => j.id === id)) || new Set(ids).size !== ids.length) {
      throw galat('Daftar urutan tidak lengkap. Muat ulang halaman lalu coba lagi.');
    }
    ids.forEach((id, i) => { semua.find((x) => x.id === id).urutan = i + 1; });
    // Tulis kolom urutan sekaligus (satu panggilan) agar cepat.
    const kol = J.kolom.indexOf('urutan') + 1;
    J.sh.getRange(2, kol, semua.length, 1).setValues(semua.map((j) => [tulisSel(j.urutan)]));
    hapusCacheData();
    catatLog(u, null, 'urutan_jenis', semua.length + ' jenis');
    return true;
  }),

  penggunaDaftar: () => new Tabel('Pengguna').semua().map((p) => ({ id: p.id, username: p.username, nama: p.nama, peran: p.peran })),
  penggunaTambah: (r, u) => denganKunci(() => {
    const d = r.data || {};
    const U = new Tabel('Pengguna');
    if (!/^[a-zA-Z0-9._]{3,30}$/.test(d.username || '') || !String(d.nama || '').trim() || ['admin', 'dekan'].indexOf(d.peran) < 0 || String(d.password || '').length < 8) {
      throw galat('Username 3–30 karakter (huruf/angka/titik/garis bawah), nama wajib, password minimal 8 karakter.');
    }
    if (U.semua().some((p) => p.username === d.username)) throw galat('Username sudah dipakai.');
    const salt = Utilities.getUuid();
    U.tambah({ username: d.username, nama: String(d.nama).trim(), peran: d.peran, salt: salt, hash: hashPassword(String(d.password), salt) });
    catatLog(u, null, 'tambah_pengguna', d.username);
    return true;
  }),
  penggunaReset: (r, u) => denganKunci(() => {
    const U = new Tabel('Pengguna');
    const p = U.semua().find((x) => x.id === Number(r.id));
    if (!p) throw galat('Pengguna tidak ditemukan.');
    if (String(r.password || '').length < 8) throw galat('Password minimal 8 karakter.');
    p.salt = Utilities.getUuid();
    p.hash = hashPassword(String(r.password), p.salt);
    U.ubah(p);
    catatLog(u, null, 'reset_password', p.username);
    return true;
  }),
  penggunaHapus: (r, u) => denganKunci(() => {
    if (Number(r.id) === u.id) throw galat('Tidak dapat menghapus akun sendiri.');
    const U = new Tabel('Pengguna');
    const p = U.semua().find((x) => x.id === Number(r.id));
    if (!p) throw galat('Pengguna tidak ditemukan.');
    U.hapus(p);
    catatLog(u, null, 'hapus_pengguna', p.username);
    return true;
  }),

  templateDaftar: () => daftarTemplate(false).map((t) => Object.assign(templatePublik(t), {
    aktif: t.aktif, file_id: t.file_id, diubah_at: t.diubah_at, isian_semua: t.isian,
  })),
  /**
   * Simpan template: data { id?, nama, jenis_id, aktif, isian?:[...], file_base64?, file_nama? }.
   * File .docx baru → penanda [..] dibaca ulang; pengaturan isian lama dipertahankan bila kuncinya sama.
   */
  templateSimpan: (r, u) => {
    const d = r.data || {};
    const nama = String(d.nama || '').trim().slice(0, 150);
    if (!nama) throw galat('Isi nama format surat.');
    const jenisId = Number(d.jenis_id) || '';
    if (jenisId) jenisById(jenisId);
    let blob = null, penanda = null;
    if (d.file_base64) {
      if (!/\.docx$/i.test(String(d.file_nama || ''))) throw galat('Template harus berupa file Word .docx.');
      blob = Utilities.newBlob(Utilities.base64Decode(String(d.file_base64)), MIME_DOCX, String(d.file_nama));
      penanda = daftarPenandaDocx(blob);
      if (!penanda.length) throw galat('Tidak ada penanda [ ... ] di dalam template. Tulis isian yang perlu diganti di dalam kurung siku, mis. [NAMA DOSEN].');
    }
    return denganKunci(() => {
      const T = new Tabel('Template');
      const lama = Number(d.id) ? T.semua().find((x) => x.id === Number(d.id)) : null;
      if (Number(d.id) && !lama) throw galat('Template tidak ditemukan.');
      if (!lama && !blob) throw galat('Unggah file template (.docx).');
      const fileId = blob ? folderAplikasi('Template').createFile(blob).getId() : '';
      let isian = lama ? bacaIsianTemplate(lama.isian) : [];
      if (penanda) {
        const sebelum = {};
        isian.forEach((f) => { sebelum[f.kunci] = f; });
        isian = penanda.map((k) => sebelum[k] || aturIsianAwal(k));
      }
      if (Array.isArray(d.isian)) { // pengaturan isian dari admin
        const atur = {};
        d.isian.forEach((f) => { atur[String(f.kunci)] = f; });
        isian = isian.map((f) => {
          const a = atur[f.kunci];
          if (!a) return f;
          const tipe = ['teks', 'panjang', 'pilihan', 'otomatis'].indexOf(a.tipe) >= 0 ? a.tipe : f.tipe;
          return Object.assign({}, f, {
            label: String(a.label || f.label).trim().slice(0, 100) || f.label,
            tipe: tipe === 'otomatis' && !ISIAN_OTOMATIS[f.kunci] ? 'teks' : tipe,
            otomatis: tipe === 'otomatis' && !!ISIAN_OTOMATIS[f.kunci],
            pilihan: String(a.pilihan || '').split('/').map((x) => x.trim()).filter(String).slice(0, 20),
          });
        });
      }
      if (lama && fileId && lama.file_id) { try { DriveApp.getFileById(lama.file_id).setTrashed(true); } catch (e) { /* abaikan */ } }
      const isi = { nama: nama, jenis_id: jenisId, aktif: d.aktif === false ? 0 : 1, isian: JSON.stringify(isian), diubah_at: sekarang() };
      if (fileId) isi.file_id = fileId;
      const t = lama ? Object.assign(lama, isi) : Object.assign(isi, {});
      if (lama) T.ubah(t); else T.tambah(t);
      catatLog(u, null, 'template', nama);
      return { id: t.id };
    });
  },
  templateUnduh: (r) => {
    const t = daftarTemplate(false).find((x) => x.id === Number(r.id));
    if (!t) throw galat('Template tidak ditemukan.');
    const b = DriveApp.getFileById(t.file_id).getBlob();
    return { nama_file: t.nama + '.docx', base64: Utilities.base64Encode(b.getBytes()) };
  },

  liburDaftar: (r) => {
    const tahun = Number(r.tahun) || Number(hariIni().slice(0, 4));
    let rows = [];
    try { rows = new Tabel('TanggalMerah').semua(); } catch (e) { rows = []; }
    return {
      tahun: tahun,
      sinkron: pengaturan('libur_sinkron_' + tahun, ''),
      rows: rows.filter((x) => String(x.tanggal).slice(0, 4) === String(tahun)).sort((a, b) => cmp(a.tanggal, b.tanggal) || cmp(a.nama, b.nama))
        .map((x) => ({ tanggal: x.tanggal, nama: x.nama, sumber: x.sumber, aktif: x.aktif, baris: x._baris })),
    };
  },
  liburSinkron: (r, u) => {
    const tahun = Number(r.tahun);
    if (!(tahun >= 2000 && tahun <= 2100)) throw galat('Tahun tidak valid.');
    let h;
    try { h = sinkronTanggalMerah(tahun); } catch (e) {
      if (e.pengguna) throw e;
      throw galat('Tidak dapat membaca Google Calendar: ' + e.message + ' — jalankan fungsi izinkanKalender sekali dari editor Apps Script untuk memberi izin.');
    }
    catatLog(u, null, 'tanggal_merah', h.pesan);
    return h;
  },
  liburSimpan: (r, u) => denganKunci(() => {
    const T = new Tabel('TanggalMerah');
    const semua = T.semua();
    if (r.hapus || r.aktif !== undefined) { // ubah status / hapus satu baris
      const x = semua.find((y) => y._baris === Number(r.baris) && y.tanggal === r.tanggal);
      if (!x) throw galat('Data tanggal merah tidak ditemukan. Muat ulang halaman.');
      if (r.hapus) {
        if (x.sumber !== 'manual') throw galat('Tanggal dari Google Calendar tidak dihapus; nonaktifkan saja.');
        T.tulisUlang(semua.filter((y) => y !== x));
      } else T.ubah(Object.assign(x, { aktif: r.aktif ? 1 : 0 }));
      catatLog(u, null, 'tanggal_merah', (r.hapus ? 'hapus ' : (r.aktif ? 'aktifkan ' : 'nonaktifkan ')) + x.tanggal + ' ' + x.nama);
      return true;
    }
    const tgl = String(r.tanggal || ''), nama = String(r.nama || '').trim();
    if (!validTanggal(tgl) || !nama) throw galat('Isi tanggal dan keterangan tanggal merah.');
    if (semua.some((y) => y.tanggal === tgl && y.nama === nama)) throw galat('Tanggal merah tersebut sudah ada.');
    T.tambah({ tanggal: tgl, nama: nama.slice(0, 100), sumber: 'manual', aktif: 1 });
    catatLog(u, null, 'tanggal_merah', 'tambah ' + tgl + ' ' + nama);
    return true;
  }),

  pengaturanAmbil: () => {
    const t = Number(hariIni().slice(0, 4));
    const p = muatPengaturan();
    const slot = new Tabel('SlotNomor').semua();
    return {
      kode_universitas: p.kode_universitas, kode_fakultas: p.kode_fakultas,
      cadangan_hari_kerja: p.cadangan_hari_kerja,
      cadangan_sabtu: String(cfgTahun(t).cadSabtu), cadangan_minggu: String(cfgTahun(t).cadMinggu),
      izinkan_sisipan: p.izinkan_sisipan === '1',
      izinkan_besok: (p.izinkan_besok || '1') === '1',
      tahun: [t, t + 1].map((th) => {
        const ada = slot.filter((s) => s.tahun === th);
        return {
          tahun: th, mulai: cfgTahun(th).mulai, nomor_awal: cfgTahun(th).nomorAwal,
          terkunci: ada.length > 0,
          // nomor terkecil yang sudah ada: nomor awal baru harus lebih kecil dari ini
          nomor_terkecil: ada.length ? ada.reduce((m, s) => Math.min(m, s.nomor_urut), Infinity) : null,
          terpakai: ada.filter((s) => s.status === 'terpakai').length,
        };
      }),
    };
  },
  /**
   * Reset penomoran satu tahun: hapus semua nomor (terpakai & cadangan) tahun tsb lalu mulai lagi
   * dengan tanggal mulai & nomor awal baru. Surat yang sudah bernomor:
   *  - mode 'menunggu': dikembalikan ke status menunggu (tanpa nomor) agar dapat disetujui ulang;
   *  - mode 'hapus'   : seluruh surat/permohonan bertanggal tahun tsb ikut dihapus.
   */
  resetPenomoran: (r, u) => denganKunci(() => {
    const tahun = Number(r.tahun);
    if (!(tahun >= 2000 && tahun <= 2100)) throw galat('Tahun tidak valid.');
    if (String(r.konfirmasi || '').trim().toUpperCase() !== 'RESET ' + tahun) throw galat('Ketik RESET ' + tahun + ' pada kolom konfirmasi.');
    const mulai = String(r.mulai || ''), awal = Number(r.nomor_awal);
    if (!validTanggal(mulai) || mulai.slice(0, 4) !== String(tahun)) throw galat('Tanggal mulai harus berada di tahun ' + tahun + '.');
    if (!(awal >= 1 && awal % 1 === 0)) throw galat('Nomor awal harus bilangan bulat minimal 1.');
    if (['menunggu', 'hapus'].indexOf(r.mode) < 0) throw galat('Pilih apa yang dilakukan pada surat yang sudah bernomor.');

    const T = new Tabel('SlotNomor'), S = new Tabel('Surat');
    const slot = T.semua(), surat = S.semua();
    const slotTahun = {};
    slot.forEach((x) => { if (x.tahun === tahun) slotTahun[x.id] = x; });
    const nomorDihapus = Object.keys(slotTahun).length;
    let suratTersisa = surat, jumlahSurat = 0;
    if (r.mode === 'hapus') {
      suratTersisa = surat.filter((x) => !slotTahun[x.slot_id] && String(x.tanggal_surat).slice(0, 4) !== String(tahun));
      jumlahSurat = surat.length - suratTersisa.length;
      // Nomor id surat yang dihapus tidak dipakai lagi (agar riwayat log tidak tertukar).
      setPengaturan('id_terakhir_Surat', String(surat.reduce((m, x) => Math.max(m, x.id), Number(pengaturan('id_terakhir_Surat', 0)))));
    } else {
      surat.forEach((x) => {
        if (x.status !== 'disetujui' || !slotTahun[x.slot_id]) return;
        Object.assign(x, {
          status: 'menunggu', slot_id: '', diproses_oleh: '', diproses_at: '',
          catatan_admin: (x.catatan_admin ? x.catatan_admin + '\n' : '') + 'Nomor ' + x.nomor_surat + ' dihapus karena penomoran ' + tahun + ' direset.',
          nomor_surat: '',
        });
        jumlahSurat++;
      });
    }
    setPengaturan('id_terakhir_SlotNomor', String(slot.reduce((m, x) => Math.max(m, x.id), Number(pengaturan('id_terakhir_SlotNomor', 0)))));
    S.tulisUlang(suratTersisa);
    T.tulisUlang(slot.filter((x) => x.tahun !== tahun));
    setPengaturan('mulai_' + tahun, mulai);
    setPengaturan('nomor_awal_' + tahun, String(awal));
    setPengaturan('ditutup_' + tahun, tambahHari(mulai, -1));
    catatLog(u, null, 'reset_penomoran', tahun + ': ' + nomorDihapus + ' nomor dihapus, ' + jumlahSurat + ' surat ' +
      (r.mode === 'hapus' ? 'dihapus' : 'dikembalikan ke menunggu') + '; mulai ' + mulai + ' dari nomor ' + awal);
    return { nomor_dihapus: nomorDihapus, surat: jumlahSurat, mode: r.mode };
  }),

  pengaturanSimpan: (r, u) => denganKunci(() => {
    const d = r.data || {};
    const g = [];
    if (!/^[^/\s]{1,20}$/.test(d.kode_universitas || '') || !/^[^/\s]{1,20}$/.test(d.kode_fakultas || '')) g.push('Kode universitas/fakultas wajib diisi tanpa spasi dan garis miring.');
    const ch = Number(d.cadangan_hari_kerja), cs = Number(d.cadangan_sabtu), cm = Number(d.cadangan_minggu);
    if (![ch, cs, cm].every((x) => x >= 0 && x <= 50 && x % 1 === 0)) g.push('Jumlah cadangan harus bilangan bulat 0–50.');
    const slot = new Tabel('SlotNomor').semua();
    const turunkan = []; // tahun yang sudah berjalan: nomor awal diturunkan / tanggal mulai dimajukan
    (d.tahun || []).forEach((t) => {
      const ada = slot.filter((s) => s.tahun === Number(t.tahun));
      if (ada.length) {
        const cfg = cfgTahun(Number(t.tahun));
        const baru = Number(t.nomor_awal), lama = cfg.nomorAwal;
        const mulaiBaru = validTanggal(t.mulai) ? t.mulai : cfg.mulai;
        const ubahNomor = !(t.nomor_awal === undefined || t.nomor_awal === '' || baru === lama);
        const ubahMulai = mulaiBaru !== cfg.mulai;
        if (!ubahNomor && !ubahMulai) return;
        const terkecil = ada.reduce((m, s) => Math.min(m, s.nomor_urut), Infinity);
        const label = ' tahun ' + t.tahun;
        if (ubahMulai && mulaiBaru.slice(0, 4) !== String(t.tahun)) g.push('Tanggal mulai' + label + ' harus berada di tahun ' + t.tahun + '.');
        else if (ubahMulai && mulaiBaru > cfg.mulai) g.push('Tanggal mulai' + label + ' hanya dapat diubah menjadi lebih awal dari ' + tglPanjang(cfg.mulai) + ', karena sudah ada nomor yang terbit.');
        else if (ubahMulai && !ubahNomor) g.push('Untuk memajukan tanggal mulai' + label + ', turunkan juga nomor awalnya agar tersedia nomor bagi tanggal-tanggal yang ditambahkan.');
        else if (!(baru >= 1 && baru % 1 === 0)) g.push('Nomor awal' + label + ' harus bilangan bulat minimal 1.');
        else if (baru >= terkecil) g.push('Nomor awal' + label + ' hanya dapat diubah menjadi lebih kecil dari nomor terkecil yang sudah ada (' + terkecil + ').');
        else if (terkecil - baru > 5000) g.push('Selisih nomor awal' + label + ' terlalu besar (maksimal 5000 nomor).');
        else turunkan.push({ tahun: Number(t.tahun), dari: baru, sampai: terkecil - 1, mulaiLama: cfg.mulai, mulaiBaru: mulaiBaru, cfg: cfg });
        return;
      }
      if (!validTanggal(t.mulai) || t.mulai.slice(0, 4) !== String(t.tahun)) g.push('Tanggal mulai tahun ' + t.tahun + ' harus berada di tahun ' + t.tahun + '.');
      if (!(Number(t.nomor_awal) >= 1)) g.push('Nomor awal tahun ' + t.tahun + ' minimal 1.');
    });
    if (g.length) throw galat(g.join(' '));
    setPengaturan('kode_universitas', String(d.kode_universitas));
    setPengaturan('kode_fakultas', String(d.kode_fakultas).toUpperCase());
    setPengaturan('cadangan_hari_kerja', String(ch));
    setPengaturan('cadangan_sabtu', String(cs));
    setPengaturan('cadangan_minggu', String(cm));
    setPengaturan('izinkan_sisipan', d.izinkan_sisipan ? '1' : '0');
    setPengaturan('izinkan_besok', d.izinkan_besok ? '1' : '0');
    // Nomor di sela (nomor awal baru s.d. nomor terkecil - 1) menjadi cadangan: dibagi dulu ke
    // tanggal-tanggal yang ditambahkan (sesuai jatah cadangan harian), sisanya pada tanggal mulai lama.
    turunkan.forEach((x) => {
      const baris = [];
      let n = x.dari;
      for (let tg = x.mulaiBaru; tg < x.mulaiLama && n <= x.sampai; tg = tambahHari(tg, 1)) {
        for (let k = 0; k < jumlahCadangan(tg, x.cfg) && n <= x.sampai; k++, n++) {
          baris.push({ tahun: x.tahun, nomor_urut: n, sisipan: '', tanggal: tg, status: 'cadangan', surat_id: '' });
        }
      }
      for (; n <= x.sampai; n++) baris.push({ tahun: x.tahun, nomor_urut: n, sisipan: '', tanggal: x.mulaiLama, status: 'cadangan', surat_id: '' });
      new Tabel('SlotNomor').tambahBanyak(baris);
      setPengaturan('nomor_awal_' + x.tahun, String(x.dari));
      if (x.mulaiBaru !== x.mulaiLama) setPengaturan('mulai_' + x.tahun, x.mulaiBaru);
      catatLog(u, null, 'ubah_nomor_awal', x.tahun + ': nomor awal ' + x.dari + ', mulai ' + x.mulaiBaru + ' (cadangan ' + x.dari + '–' + x.sampai + ')');
    });
    (d.tahun || []).forEach((t) => {
      if (slot.some((s) => s.tahun === Number(t.tahun))) return;
      setPengaturan('mulai_' + t.tahun, t.mulai);
      setPengaturan('nomor_awal_' + t.tahun, String(Math.floor(Number(t.nomor_awal))));
      setPengaturan('ditutup_' + t.tahun, tambahHari(t.mulai, -1));
    });
    catatLog(u, null, 'pengaturan', '');
    return true;
  }),
};

function proses(req) {
  const aksi = String(req.aksi || '');
  if (AKSI_PUBLIK[aksi]) return AKSI_PUBLIK[aksi](req);
  const fn = AKSI_ADMIN[aksi] || AKSI_SUPERADMIN[aksi];
  if (!fn) throw galat('Aksi tidak dikenal: ' + aksi);
  const raw = _mem.sesiRaw !== undefined ? _mem.sesiRaw : (req.token ? CacheService.getScriptCache().get('sesi_' + req.token) : null);
  if (!raw) { const e = galat('Sesi berakhir. Silakan masuk kembali.'); e.kode = 'SESI'; throw e; }
  const u = JSON.parse(raw);
  // Perpanjang sesi paling sering tiap 15 menit (bukan tiap permintaan) agar hemat waktu.
  if (!(Date.now() - Number(u.t || 0) < 15 * 60 * 1000)) {
    u.t = Date.now();
    CacheService.getScriptCache().put('sesi_' + req.token, JSON.stringify(u), SESI_DETIK);
  }
  if (AKSI_SUPERADMIN[aksi] && u.peran !== 'admin') throw galat('Menu ini hanya untuk admin.');
  return fn(req, u);
}

// ============================================================================
//  LOGIKA PENOMORAN
// ----------------------------------------------------------------------------
//  - Nomor urut berjalan per tahun dan selalu naik mengikuti tanggal surat.
//  - Setiap hari yang sudah lewat otomatis disimpankan sejumlah NOMOR CADANGAN
//    (jumlah diatur di Pengaturan), baik hari itu ada permohonan maupun tidak.
//    Hari ditutup otomatis tepat sebelum nomor baru dibuat.
//  - Surat bertanggal hari ini  → nomor berikutnya (terbesar + 1).
//  - Surat bertanggal mundur    → cadangan kosong: tanggal yg sama, lalu bulan
//    yang sama, lalu yang terdekat — selama urutan nomor tetap sesuai tanggal.
//  - Cadangan habis             → nomor sisipan angka: 104.1, 104.2, dst.
// ============================================================================

/** Pengaturan penomoran untuk satu tahun. */
function cfgTahun(tahun) {
  const p = muatPengaturan();
  return {
    mulai: p['mulai_' + tahun] || (tahun + '-01-01'),
    nomorAwal: Math.max(1, Number(p['nomor_awal_' + tahun] || 1)),
    ditutup: p['ditutup_' + tahun] || '',
    cadKerja: Math.max(0, Number(p.cadangan_hari_kerja || 0)),
    // Sabtu: bila belum diatur, ikut jumlah hari kerja. Minggu: bila belum diatur, 0.
    cadSabtu: Math.max(0, Number(p.cadangan_sabtu !== undefined ? p.cadangan_sabtu : (p.cadangan_hari_kerja || 0))),
    cadMinggu: Math.max(0, Number(p.cadangan_minggu || 0)),
    izinSisipan: (p.izinkan_sisipan || '1') === '1',
    izinBesok: (p.izinkan_besok || '1') === '1',
    libur: daftarLibur(tahun),
  };
}

/**
 * Inti algoritme (murni, tanpa menulis ke sheet).
 * @param slots   seluruh slot pada tahun tsb (objek {id,tahun,nomor_urut,sisipan,tanggal,status,surat_id})
 * @return {slot, cara, baru:[], ubah:[], ditutup}
 */
function hitungAlokasi(slots, tanggal, hariIniStr, cfg) {
  if (!validTanggal(tanggal)) throw galat('Format tanggal tidak valid.');
  const batas = cfg.izinBesok ? hariKerjaBerikut(hariIniStr, cfg) : hariIniStr;
  if (tanggal > batas) {
    throw galat(cfg.izinBesok ? 'Tanggal surat paling lambat hari kerja berikutnya (' + batas + ').'
      : 'Nomor untuk tanggal yang akan datang belum dapat dibuat. Proses pada tanggal tersebut atau sesudahnya.');
  }
  const tahun = Number(tanggal.slice(0, 4));
  if (tanggal < cfg.mulai) throw galat('Tanggal surat lebih awal dari tanggal mulai penomoran tahun ' + tahun + ' (' + cfg.mulai + ').');

  // Surat bertanggal besok: hari ini "ditutup" lebih awal (cadangannya disisihkan dulu)
  // sehingga surat hari ini yang datang kemudian tetap mendapat nomor lebih kecil.
  const efektif = tanggal > hariIniStr ? tanggal : hariIniStr;
  const kerja = slots.map((s) => Object.assign({}, s));
  const tutup = hitungTutupHari(kerja, tahun, efektif, cfg);
  tutup.baru.forEach((s) => kerja.push(s));
  const ditutupKini = tutup.ditutup || cfg.ditutup || tambahHari(cfg.mulai, -1);
  const berikut = () => kerja.reduce((m, s) => Math.max(m, s.nomor_urut), cfg.nomorAwal - 1) + 1;

  let pilih, cara;
  const sebelum = kerja.filter((s) => s.status === 'terpakai' && s.tanggal < tanggal).reduce((m, s) => Math.max(m, s.nomor_urut), -Infinity);
  const sesudah = kerja.filter((s) => s.status === 'terpakai' && s.tanggal > tanggal).reduce((m, s) => Math.min(m, s.nomor_urut), Infinity);
  const kosongHariIni = kerja.filter((s) => s.status === 'cadangan' && s.tanggal === tanggal && s.nomor_urut > sebelum && s.nomor_urut < sesudah);
  if (tanggal === efektif && ditutupKini < tanggal && !kerja.some((s) => s.tanggal > tanggal) && !kosongHariIni.length) {
    pilih = { tahun: tahun, nomor_urut: berikut(), sisipan: '', tanggal: tanggal, status: 'terpakai', surat_id: '', _baru: true };
    kerja.push(pilih);
    cara = 'baru';
  } else {
    let bawah = -Infinity, atas = Infinity;
    kerja.forEach((s) => {
      if (s.status !== 'terpakai') return;
      if (s.tanggal < tanggal) bawah = Math.max(bawah, s.nomor_urut);
      if (s.tanggal > tanggal) atas = Math.min(atas, s.nomor_urut);
    });
    const bulan = tanggal.slice(0, 7);
    const kandidat = kerja
      .filter((s) => s.status === 'cadangan' && s.nomor_urut > bawah && s.nomor_urut < atas)
      .sort((a, b) =>
        (b.tanggal === tanggal) - (a.tanggal === tanggal) ||
        (b.tanggal.slice(0, 7) === bulan) - (a.tanggal.slice(0, 7) === bulan) ||
        Math.abs(selisihHari(a.tanggal, tanggal)) - Math.abs(selisihHari(b.tanggal, tanggal)) ||
        a.nomor_urut - b.nomor_urut || Number(a.sisipan || 0) - Number(b.sisipan || 0));
    if (kandidat.length) {
      pilih = kandidat[0];
      cara = pilih.tanggal === tanggal ? 'cadangan' : 'cadangan-terdekat';
      pilih.status = 'terpakai';
      pilih.tanggal = tanggal;
      pilih.catatan = '';
      pilih._ubah = true;
    } else {
      if (!cfg.izinSisipan) throw galat('Nomor cadangan untuk tanggal ' + tanggal + ' sudah habis. Aktifkan nomor sisipan di Pengaturan atau gunakan tanggal lain.');
      const dasar = kerja.filter((s) => s.tanggal <= tanggal && s.nomor_urut < atas).reduce((m, s) => Math.max(m, s.nomor_urut), -Infinity);
      if (dasar === -Infinity) throw galat('Tidak ada nomor kosong sebelum tanggal ' + tanggal + ' dan nomor sisipan tidak dapat dibuat.');
      const ke = kerja.filter((s) => s.nomor_urut === dasar && s.sisipan).reduce((m, s) => Math.max(m, Number(s.sisipan)), 0) + 1;
      pilih = { tahun: tahun, nomor_urut: dasar, sisipan: String(ke), tanggal: tanggal, status: 'terpakai', surat_id: '', _baru: true };
      kerja.push(pilih);
      cara = 'sisipan';
    }
  }
  return {
    tahun: tahun, slot: pilih, cara: cara, ditutup: tutup.ditutup,
    baru: kerja.filter((s) => s._baru), ubah: kerja.filter((s) => s._ubah && !s._baru),
  };
}

/**
 * Nomor MANUAL untuk satu surat (mis. "5990" atau "5985.1").
 * - Nomor kosong yang sudah ada (cadangan / bekas dibatalkan) dari tanggal MANA PUN boleh dipakai.
 * - Nomor yang belum ada dibuat baru; bila lebih besar dari nomor terakhir, nomor di selanya
 *   menjadi cadangan (tanggal hari ini) agar tidak ada nomor yang hilang.
 * - Nomor yang sedang dipakai surat lain ditolak.
 */
function hitungManual(slots, teks, tanggal, hariIniStr, cfg) {
  const m = String(teks || '').trim().match(/^(\d{1,6})(?:\.(\d{1,3}))?$/);
  if (!m) throw galat('Nomor manual harus berupa angka, mis. 5990 atau 5985.1.');
  const no = Number(m[1]), sisip = m[2] ? String(Number(m[2])) : '';
  if (no < 1) throw galat('Nomor manual minimal 1.');
  if (!validTanggal(tanggal)) throw galat('Format tanggal tidak valid.');
  const batas = cfg.izinBesok ? hariKerjaBerikut(hariIniStr, cfg) : hariIniStr;
  if (tanggal > batas) throw galat('Tanggal surat paling lambat ' + batas + '.');
  const tahun = Number(tanggal.slice(0, 4));
  const efektif = tanggal > hariIniStr ? tanggal : hariIniStr;
  const kerja = slots.map((x) => Object.assign({}, x));
  const tutup = hitungTutupHari(kerja, tahun, efektif, cfg);
  tutup.baru.forEach((x) => kerja.push(x));
  const label = no + (sisip ? '.' + sisip : '');
  let pilih = kerja.find((x) => x.nomor_urut === no && String(x.sisipan || '') === sisip);
  if (pilih) {
    if (pilih.status !== 'cadangan') throw galat('Nomor ' + label + ' sudah dipakai surat lain. Pilih nomor kosong atau batalkan surat tersebut lebih dulu.');
    pilih.status = 'terpakai';
    pilih.catatan = '';
    pilih._ubah = true;
  } else {
    const terakhir = kerja.reduce((mx, x) => Math.max(mx, x.nomor_urut), cfg.nomorAwal - 1);
    if (!sisip && no - terakhir - 1 > 1000) throw galat('Nomor ' + label + ' terlalu jauh dari nomor terakhir (' + terakhir + '). Maksimal 1000 nomor di antaranya.');
    if (!sisip) {
      for (let n = terakhir + 1; n < no; n++) kerja.push({ tahun: tahun, nomor_urut: n, sisipan: '', tanggal: efektif, status: 'cadangan', surat_id: '', catatan: '', _baru: true });
    }
    pilih = { tahun: tahun, nomor_urut: no, sisipan: sisip, tanggal: tanggal, status: 'terpakai', surat_id: '', catatan: '', _baru: true };
    kerja.push(pilih);
  }
  return { tahun: tahun, slot: pilih, cara: 'manual', ditutup: tutup.ditutup,
    baru: kerja.filter((x) => x._baru), ubah: kerja.filter((x) => x._ubah && !x._baru) };
}
function rencanaManual(teks, tanggal) {
  if (!validTanggal(tanggal)) throw galat('Format tanggal tidak valid.');
  const tahun = Number(tanggal.slice(0, 4));
  const slots = new Tabel('SlotNomor').semua().filter((x) => x.tahun === tahun);
  return hitungManual(slots, teks, tanggal, hariIni(), cfgTahun(tahun));
}
/** Rencana nomor: manual bila diisi, otomatis bila kosong. */
function rencanaNomor(d, nomorManual) {
  return String(nomorManual || '').trim() ? rencanaManual(nomorManual, d.tanggal_surat) : rencanaAlokasi(d.tanggal_surat);
}

/** Hitung nomor cadangan untuk hari-hari yang sudah lewat & belum ditutup. */
function hitungTutupHari(slots, tahun, hariIniStr, cfg) {
  const sampai = minStr(tambahHari(hariIniStr, -1), tahun + '-12-31');
  const terakhir = cfg.ditutup || tambahHari(cfg.mulai, -1);
  const baru = [];
  if (sampai <= terakhir || sampai < cfg.mulai) return { baru: baru, ditutup: '' };
  let no = slots.reduce((m, s) => Math.max(m, s.nomor_urut), cfg.nomorAwal - 1) + 1;
  for (let d = tambahHari(terakhir, 1); d <= sampai; d = tambahHari(d, 1)) {
    const n = jumlahCadangan(d, cfg);
    for (let i = 0; i < n; i++) baru.push({ tahun: tahun, nomor_urut: no++, sisipan: '', tanggal: d, status: 'cadangan', surat_id: '', _baru: true });
  }
  return { baru: baru, ditutup: sampai };
}

function rencanaAlokasi(tanggal) {
  if (!validTanggal(tanggal)) throw galat('Format tanggal tidak valid.');
  const tahun = Number(tanggal.slice(0, 4));
  const slots = new Tabel('SlotNomor').semua().filter((s) => s.tahun === tahun);
  return hitungAlokasi(slots, tanggal, hariIni(), cfgTahun(tahun));
}

/** Simpan hasil rencanaAlokasi ke sheet. Mengembalikan slot terpilih (dengan id). */
function terapkanAlokasi(rc, suratId) {
  const T = new Tabel('SlotNomor');
  rc.slot.surat_id = suratId;
  rc.ubah.forEach((s) => T.ubah(s));
  T.tambahBanyak(rc.baru);
  if (rc.ditutup) setPengaturan('ditutup_' + rc.tahun, rc.ditutup);
  return rc.slot;
}

function tutupHariTahun(tahun) {
  const T = new Tabel('SlotNomor');
  const r = hitungTutupHari(T.semua().filter((s) => s.tahun === tahun), tahun, hariIni(), cfgTahun(tahun));
  if (r.baru.length) T.tambahBanyak(r.baru);
  if (r.ditutup) setPengaturan('ditutup_' + tahun, r.ditutup);
}

/**
 * Kembalikan nomor menjadi nomor kosong (cadangan) agar dapat dipakai surat lain — jenis dan
 * tanggal surat apa pun. Termasuk nomor sisipan (mis. 104.1).
 */
function lepasNomor(slotId, nomorLama) {
  const T = new Tabel('SlotNomor');
  const s = T.semua().find((x) => x.id === Number(slotId));
  if (!s) return;
  T.ubah(Object.assign(s, { status: 'cadangan', surat_id: '', catatan: nomorLama ? 'bekas ' + nomorLama : '' }));
}

function formatNomor(nomorUrut, sisipan, kodeJenis, tahun) {
  return nomorUrut + (sisipan ? '.' + sisipan : '') + '/' + pengaturan('kode_universitas', '071073') + '/' +
    pengaturan('kode_fakultas', 'FT') + '/' + kodeJenis + '/' + tahun;
}

// ============================================================================
//  DATA & UTILITAS
// ============================================================================
// ---------------------------------------------------------------- TEMPLATE SURAT (.docx)
// Template berupa file Word dengan penanda dalam kurung siku, mis. [NAMA DOSEN DAN GELAR].
// Saat dokumen dibuat, penanda diganti isian langsung di dalam XML Word sehingga tata letak,
// kop & gaya huruf tetap persis seperti template; stabilo pada penanda ikut dihapus.
const MIME_DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Penanda yang terisi otomatis dari data surat. */
const ISIAN_OTOMATIS = {
  'NOMOR': (s, slot) => slot.nomor_urut ? slot.nomor_urut + (slot.sisipan ? '.' + slot.sisipan : '') : '',
  'NOMOR URUT': (s, slot) => slot.nomor_urut ? slot.nomor_urut + (slot.sisipan ? '.' + slot.sisipan : '') : '',
  'NOMOR SURAT': (s) => s.nomor_surat,
  'NO SURAT': (s) => s.nomor_surat,
  'TAHUN': (s, slot) => String(slot.tahun || String(s.tanggal_surat).slice(0, 4)),
  'TANGGAL SURAT': (s) => tglPanjang(s.tanggal_surat),
  'TANGGAL': (s) => tglPanjang(s.tanggal_surat),
  'NAMA PRODI': (s) => s.prodi,
  'PRODI': (s) => s.prodi,
  'PROGRAM STUDI': (s) => s.prodi,
  'KEPERLUAN': (s) => s.keperluan,
  'PERIHAL': (s) => s.keperluan,
  'TUJUAN': (s) => s.tujuan,
  'KEPADA': (s) => s.tujuan,
  'ATAS NAMA': (s) => s.atas_nama,
  'NAMA PEMOHON': (s) => s.nama_pemohon,
  'KODE JENIS': (s) => s.kode_jenis,
  'JENIS SURAT': (s) => s.kode_jenis,
};
function kunciPenanda(t) { return String(t).replace(/\s+/g, ' ').trim().toUpperCase(); }
const SINGKATAN = ['NIDN', 'NIDK', 'NIP', 'NIM', 'NIK', 'NUPTK', 'HAKI', 'PKM', 'KKN', 'TA', 'S1', 'S2', 'S3', 'FT', 'UNIROW', 'SK', 'ST', 'RT', 'RW', 'PT'];
const KATA_KECIL = ['dan', 'atau', 'di', 'ke', 'dari', 'untuk', 'yang', 'pada', 'dengan'];
function judulLabel(k) {
  return k.split(/(\s+|\/|\(|\))/).map((w, i) => {
    if (SINGKATAN.indexOf(w) >= 0) return w;
    const l = w.toLowerCase();
    if (i > 0 && KATA_KECIL.indexOf(l) >= 0) return l;
    return l.charAt(0).toUpperCase() + l.slice(1);
  }).join('');
}
/** Pengaturan awal satu isian berdasarkan nama penandanya. */
function aturIsianAwal(k) {
  if (ISIAN_OTOMATIS[k]) return { kunci: k, label: judulLabel(k), tipe: 'otomatis', otomatis: true, pilihan: [] };
  const bagian = k.split('/').map((x) => x.trim()).filter(String);
  const pilihan = bagian.length >= 2 && bagian.length <= 6 && bagian.every((x) => x.length <= 25) && !/^(JUDUL|NAMA|ALAMAT|TEMPAT|URAIAN|DAFTAR)/.test(k);
  const panjang = /DAFTAR|ANGGOTA|URAIAN|RINCIAN|DESKRIPSI/.test(k);
  return { kunci: k, label: judulLabel(k), tipe: pilihan ? 'pilihan' : panjang ? 'panjang' : 'teks', otomatis: false, pilihan: pilihan ? bagian : [] };
}
function bacaIsianTemplate(json) { try { return JSON.parse(json || '[]'); } catch (e) { return []; } }
function daftarTemplate(aktifSaja) {
  let rows = [];
  try { rows = new Tabel('Template').semua(); } catch (e) { rows = []; }
  return rows.filter((t) => !aktifSaja || t.aktif === 1).map((t) => Object.assign({}, t, { isian: bacaIsianTemplate(t.isian) }))
    .sort((a, b) => cmp(a.nama, b.nama));
}
function templatePublik(t) {
  return { id: t.id, nama: t.nama, jenis_id: t.jenis_id, isian: t.isian.filter((f) => !f.otomatis).map((f) => ({ kunci: f.kunci, label: f.label, tipe: f.tipe, pilihan: f.pilihan })) };
}
/** Hanya isian milik template (selain yang otomatis), dipangkas. */
function bersihkanIsian(tpl, isian) {
  const o = {};
  const src = isian && typeof isian === 'object' ? isian : {};
  tpl.isian.filter((f) => !f.otomatis).forEach((f) => { o[f.kunci] = String(src[f.kunci] || '').trim().slice(0, 3000); });
  return o;
}
/** Nilai semua penanda untuk satu surat. */
function nilaiPenanda(tpl, s, slot, nilai) {
  const o = {};
  tpl.isian.forEach((f) => { o[f.kunci] = f.otomatis && ISIAN_OTOMATIS[f.kunci] ? String(ISIAN_OTOMATIS[f.kunci](s, slot) || '') : String(nilai[f.kunci] || ''); });
  return o;
}

function xmlTeks(x) { return x.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&'); }
function xmlEsc(x) { return String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
/**
 * Ganti penanda [..] di satu bagian XML Word. Penanda boleh terpecah ke beberapa "run".
 * @param nilai objek {KUNCI: teks}; penanda yang tidak ada di objek dibiarkan.
 * @return {xml, penanda:[kunci...]}
 */
function gantiPenandaXml(xml, nilai) {
  const re = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<\/w:p>/g;
  const node = [];
  let m, para = 0;
  while ((m = re.exec(xml))) {
    if (m[0] === '</w:p>') { para++; continue; }
    node.push({ awal: m.index, akhir: m.index + m[0].length, teks: xmlTeks(m[1]), para: para });
  }
  const ditemukan = [];
  const perPara = {};
  node.forEach((n) => { (perPara[n.para] = perPara[n.para] || []).push(n); });
  Object.keys(perPara).forEach((pk) => {
    const ns = perPara[pk];
    let gabung = '';
    ns.forEach((n) => { n.mulai = gabung.length; gabung += n.teks; });
    const cocok = [];
    const rp = /\[([^\[\]]{1,120})\]/g;
    let c;
    while ((c = rp.exec(gabung))) cocok.push({ awal: c.index, akhir: c.index + c[0].length, kunci: kunciPenanda(c[1]) });
    cocok.forEach((c2) => { if (ditemukan.indexOf(c2.kunci) < 0) ditemukan.push(c2.kunci); });
    cocok.reverse().forEach((c2) => {
      if (!nilai || !(c2.kunci in nilai)) return;
      const kena = ns.filter((n) => n.mulai < c2.akhir && n.mulai + n.teks.length > c2.awal);
      kena.forEach((n, i) => {
        const a = Math.max(0, c2.awal - n.mulai), b = Math.min(n.teks.length, c2.akhir - n.mulai);
        n.teks = n.teks.slice(0, a) + (i === 0 ? String(nilai[c2.kunci]) : '') + n.teks.slice(b);
        n.ubah = true;
      });
      // geser posisi node sesudahnya tidak perlu: penanda diproses dari belakang
    });
  });
  if (!nilai) return { xml: xml, penanda: ditemukan };
  let out = '', pos = 0;
  node.forEach((n) => {
    let seg = xml.slice(pos, n.awal);
    if (n.ubah) {
      const rs = Math.max(seg.lastIndexOf('<w:r>'), seg.lastIndexOf('<w:r '));
      if (rs >= 0) seg = seg.slice(0, rs) + seg.slice(rs).replace(/<w:highlight [^>]*\/>/g, '');
      out += seg + '<w:t xml:space="preserve">' + xmlEsc(n.teks).split('\n').join('</w:t><w:br/><w:t xml:space="preserve">') + '</w:t>';
    } else out += seg + xml.slice(n.awal, n.akhir);
    pos = n.akhir;
  });
  return { xml: out + xml.slice(pos), penanda: ditemukan };
}
// ---- ZIP (.docx) tanpa Utilities.unzip/zip: dibaca & ditulis langsung dengan JavaScript agar
// tidak bergantung pada perilaku layanan ZIP Apps Script.
function keU8(blob) { const b = blob.getBytes(), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b[i] & 255; return u; }
function keByteGas(u8) { const a = new Array(u8.length); for (let i = 0; i < u8.length; i++) a[i] = u8[i] > 127 ? u8[i] - 256 : u8[i]; return a; }
function dariUtf8(u) {
  let s = '', i = 0;
  if (u[0] === 0xef && u[1] === 0xbb && u[2] === 0xbf) i = 3;
  const potong = [];
  while (i < u.length) {
    let c = u[i++];
    if (c >= 0xf0) { c = ((c & 7) << 18) | ((u[i++] & 63) << 12) | ((u[i++] & 63) << 6) | (u[i++] & 63); c -= 0x10000; potong.push(0xd800 + (c >> 10), 0xdc00 + (c & 1023)); }
    else if (c >= 0xe0) potong.push(((c & 15) << 12) | ((u[i++] & 63) << 6) | (u[i++] & 63));
    else if (c >= 0xc0) potong.push(((c & 31) << 6) | (u[i++] & 63));
    else potong.push(c);
    if (potong.length > 8000) { s += String.fromCharCode.apply(null, potong); potong.length = 0; }
  }
  return s + String.fromCharCode.apply(null, potong);
}
function keUtf8(s) {
  const o = [];
  for (let i = 0; i < s.length; i++) {
    let c = s.charCodeAt(i);
    if (c >= 0xd800 && c < 0xdc00 && i + 1 < s.length) { c = 0x10000 + ((c - 0xd800) << 10) + (s.charCodeAt(++i) - 0xdc00); }
    if (c < 0x80) o.push(c);
    else if (c < 0x800) o.push(0xc0 | (c >> 6), 0x80 | (c & 63));
    else if (c < 0x10000) o.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    else o.push(0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
  }
  return new Uint8Array(o);
}
let _crcTabel = null;
function crc32(u) {
  if (!_crcTabel) { _crcTabel = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; _crcTabel[n] = c >>> 0; } }
  let c = 0xffffffff;
  for (let i = 0; i < u.length; i++) c = _crcTabel[(c ^ u[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
const r16 = (u, p) => u[p] | (u[p + 1] << 8);
const r32 = (u, p) => (u[p] | (u[p + 1] << 8) | (u[p + 2] << 16) | (u[p + 3] << 24)) >>> 0;
/** Daftar entri ZIP dari direktori pusat. */
function bacaZip(u) {
  let e = u.length - 22;
  while (e >= 0 && r32(u, e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('akhir ZIP tidak ditemukan');
  const n = r16(u, e + 10);
  let p = r32(u, e + 16);
  const out = [];
  for (let i = 0; i < n; i++) {
    if (r32(u, p) !== 0x02014b50) throw new Error('direktori ZIP rusak');
    const metode = r16(u, p + 10), crc = r32(u, p + 16), uk = r32(u, p + 20), ukAsli = r32(u, p + 24);
    const ln = r16(u, p + 28), le = r16(u, p + 30), lk = r16(u, p + 32), off = r32(u, p + 42);
    const nama = dariUtf8(u.subarray(p + 46, p + 46 + ln));
    const awal = off + 30 + r16(u, off + 26) + r16(u, off + 28);
    out.push({ nama: nama, metode: metode, crc: crc, ukuran: uk, ukuranAsli: ukAsli, mentah: u.subarray(awal, awal + uk) });
    p += 46 + ln + le + lk;
  }
  return out;
}
function isiEntri(en) {
  if (en.metode === 0) return en.mentah;
  if (en.metode !== 8) throw new Error('metode kompresi ' + en.metode + ' tidak didukung');
  return tinfUncompress(en.mentah, new Uint8Array(en.ukuranAsli));
}
/** Tulis ZIP. Entri tanpa .data disalin apa adanya (tetap terkompresi); entri dengan .data disimpan tanpa kompresi. */
function tulisZip(entri) {
  const bagian = [], pusat = [];
  let off = 0, ukPusat = 0;
  const u16 = (a, v) => a.push(v & 255, (v >>> 8) & 255);
  const u32 = (a, v) => a.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
  entri.forEach((en) => {
    const nama = keUtf8(en.nama);
    const baru = !!en.data;
    const data = baru ? en.data : en.mentah, metode = baru ? 0 : en.metode, crc = baru ? crc32(en.data) : en.crc;
    const ukAsli = baru ? en.data.length : en.ukuranAsli;
    const h = [];
    u32(h, 0x04034b50); u16(h, 20); u16(h, 0x0800); u16(h, metode); u16(h, 0); u16(h, 0x21);
    u32(h, crc); u32(h, data.length); u32(h, ukAsli); u16(h, nama.length); u16(h, 0);
    const c = [];
    u32(c, 0x02014b50); u16(c, 20); u16(c, 20); u16(c, 0x0800); u16(c, metode); u16(c, 0); u16(c, 0x21);
    u32(c, crc); u32(c, data.length); u32(c, ukAsli); u16(c, nama.length); u16(c, 0); u16(c, 0); u16(c, 0); u16(c, 0); u32(c, 0); u32(c, off);
    bagian.push(new Uint8Array(h), nama, data);
    pusat.push(new Uint8Array(c), nama);
    off += h.length + nama.length + data.length;
    ukPusat += c.length + nama.length;
  });
  const akhir = [];
  u32(akhir, 0x06054b50); u16(akhir, 0); u16(akhir, 0); u16(akhir, entri.length); u16(akhir, entri.length); u32(akhir, ukPusat); u32(akhir, off); u16(akhir, 0);
  const semua = bagian.concat(pusat, [new Uint8Array(akhir)]);
  const out = new Uint8Array(semua.reduce((n, x) => n + x.length, 0));
  let p = 0;
  semua.forEach((x) => { out.set(x, p); p += x.length; });
  return out;
}
/** Buka isi .docx → daftar entri ZIP. */
function bukaDocx(blob) {
  let isi;
  try { isi = bacaZip(keU8(blob)); } catch (e) {
    throw galat('File bukan dokumen Word (.docx) yang valid. Simpan ulang dari Word sebagai "Dokumen Word (*.docx)" lalu unggah lagi. (' + e.message + ')');
  }
  if (!isi.some((en) => en.nama === 'word/document.xml')) {
    throw galat('File bukan dokumen Word (.docx) yang valid: isi dokumen tidak ditemukan. Simpan ulang dari Word sebagai "Dokumen Word (*.docx)" lalu unggah lagi.');
  }
  return isi;
}
function bagianTeksDocx(nama) { return /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/.test(nama); }
/** Daftar penanda di template (urut kemunculan). */
function daftarPenandaDocx(blob) {
  const semua = [];
  bukaDocx(blob).filter((en) => bagianTeksDocx(en.nama)).forEach((en) => {
    let xml;
    try { xml = dariUtf8(isiEntri(en)); } catch (e) { throw galat('Isi template tidak dapat dibaca (' + e.message + '). Simpan ulang dari Word lalu unggah lagi.'); }
    gantiPenandaXml(xml, null).penanda.forEach((k) => { if (semua.indexOf(k) < 0) semua.push(k); });
  });
  return semua;
}
/** Isi template .docx → blob .docx baru. */
function isiDocx(blob, nilai) {
  const entri = bukaDocx(blob).map((en) => {
    if (!bagianTeksDocx(en.nama)) return en;
    const xml = gantiPenandaXml(dariUtf8(isiEntri(en)), nilai).xml;
    return { nama: en.nama, data: keUtf8(xml) };
  });
  return Utilities.newBlob(keByteGas(tulisZip(entri)), MIME_DOCX, 'surat.docx');
}
/* tiny-inflate 1.0.3 — https://github.com/foliojs/tiny-inflate
 * MIT License, Copyright (c) 2015-present Devon Govett (port dari tinf oleh Joergen Ibsen). */
const tinfUncompress = (function () {
var TINF_OK = 0;
var TINF_DATA_ERROR = -3;

function Tree() {
  this.table = new Uint16Array(16);   /* table of code length counts */
  this.trans = new Uint16Array(288);  /* code -> symbol translation table */
}

function Data(source, dest) {
  this.source = source;
  this.sourceIndex = 0;
  this.tag = 0;
  this.bitcount = 0;
  
  this.dest = dest;
  this.destLen = 0;
  
  this.ltree = new Tree();  /* dynamic length/symbol tree */
  this.dtree = new Tree();  /* dynamic distance tree */
}

/* --------------------------------------------------- *
 * -- uninitialized global data (static structures) -- *
 * --------------------------------------------------- */

var sltree = new Tree();
var sdtree = new Tree();

/* extra bits and base tables for length codes */
var length_bits = new Uint8Array(30);
var length_base = new Uint16Array(30);

/* extra bits and base tables for distance codes */
var dist_bits = new Uint8Array(30);
var dist_base = new Uint16Array(30);

/* special ordering of code length codes */
var clcidx = new Uint8Array([
  16, 17, 18, 0, 8, 7, 9, 6,
  10, 5, 11, 4, 12, 3, 13, 2,
  14, 1, 15
]);

/* used by tinf_decode_trees, avoids allocations every call */
var code_tree = new Tree();
var lengths = new Uint8Array(288 + 32);

/* ----------------------- *
 * -- utility functions -- *
 * ----------------------- */

/* build extra bits and base tables */
function tinf_build_bits_base(bits, base, delta, first) {
  var i, sum;

  /* build bits table */
  for (i = 0; i < delta; ++i) bits[i] = 0;
  for (i = 0; i < 30 - delta; ++i) bits[i + delta] = i / delta | 0;

  /* build base table */
  for (sum = first, i = 0; i < 30; ++i) {
    base[i] = sum;
    sum += 1 << bits[i];
  }
}

/* build the fixed huffman trees */
function tinf_build_fixed_trees(lt, dt) {
  var i;

  /* build fixed length tree */
  for (i = 0; i < 7; ++i) lt.table[i] = 0;

  lt.table[7] = 24;
  lt.table[8] = 152;
  lt.table[9] = 112;

  for (i = 0; i < 24; ++i) lt.trans[i] = 256 + i;
  for (i = 0; i < 144; ++i) lt.trans[24 + i] = i;
  for (i = 0; i < 8; ++i) lt.trans[24 + 144 + i] = 280 + i;
  for (i = 0; i < 112; ++i) lt.trans[24 + 144 + 8 + i] = 144 + i;

  /* build fixed distance tree */
  for (i = 0; i < 5; ++i) dt.table[i] = 0;

  dt.table[5] = 32;

  for (i = 0; i < 32; ++i) dt.trans[i] = i;
}

/* given an array of code lengths, build a tree */
var offs = new Uint16Array(16);

function tinf_build_tree(t, lengths, off, num) {
  var i, sum;

  /* clear code length count table */
  for (i = 0; i < 16; ++i) t.table[i] = 0;

  /* scan symbol lengths, and sum code length counts */
  for (i = 0; i < num; ++i) t.table[lengths[off + i]]++;

  t.table[0] = 0;

  /* compute offset table for distribution sort */
  for (sum = 0, i = 0; i < 16; ++i) {
    offs[i] = sum;
    sum += t.table[i];
  }

  /* create code->symbol translation table (symbols sorted by code) */
  for (i = 0; i < num; ++i) {
    if (lengths[off + i]) t.trans[offs[lengths[off + i]]++] = i;
  }
}

/* ---------------------- *
 * -- decode functions -- *
 * ---------------------- */

/* get one bit from source stream */
function tinf_getbit(d) {
  /* check if tag is empty */
  if (!d.bitcount--) {
    /* load next tag */
    d.tag = d.source[d.sourceIndex++];
    d.bitcount = 7;
  }

  /* shift bit out of tag */
  var bit = d.tag & 1;
  d.tag >>>= 1;

  return bit;
}

/* read a num bit value from a stream and add base */
function tinf_read_bits(d, num, base) {
  if (!num)
    return base;

  while (d.bitcount < 24) {
    d.tag |= d.source[d.sourceIndex++] << d.bitcount;
    d.bitcount += 8;
  }

  var val = d.tag & (0xffff >>> (16 - num));
  d.tag >>>= num;
  d.bitcount -= num;
  return val + base;
}

/* given a data stream and a tree, decode a symbol */
function tinf_decode_symbol(d, t) {
  while (d.bitcount < 24) {
    d.tag |= d.source[d.sourceIndex++] << d.bitcount;
    d.bitcount += 8;
  }
  
  var sum = 0, cur = 0, len = 0;
  var tag = d.tag;

  /* get more bits while code value is above sum */
  do {
    cur = 2 * cur + (tag & 1);
    tag >>>= 1;
    ++len;

    sum += t.table[len];
    cur -= t.table[len];
  } while (cur >= 0);
  
  d.tag = tag;
  d.bitcount -= len;

  return t.trans[sum + cur];
}

/* given a data stream, decode dynamic trees from it */
function tinf_decode_trees(d, lt, dt) {
  var hlit, hdist, hclen;
  var i, num, length;

  /* get 5 bits HLIT (257-286) */
  hlit = tinf_read_bits(d, 5, 257);

  /* get 5 bits HDIST (1-32) */
  hdist = tinf_read_bits(d, 5, 1);

  /* get 4 bits HCLEN (4-19) */
  hclen = tinf_read_bits(d, 4, 4);

  for (i = 0; i < 19; ++i) lengths[i] = 0;

  /* read code lengths for code length alphabet */
  for (i = 0; i < hclen; ++i) {
    /* get 3 bits code length (0-7) */
    var clen = tinf_read_bits(d, 3, 0);
    lengths[clcidx[i]] = clen;
  }

  /* build code length tree */
  tinf_build_tree(code_tree, lengths, 0, 19);

  /* decode code lengths for the dynamic trees */
  for (num = 0; num < hlit + hdist;) {
    var sym = tinf_decode_symbol(d, code_tree);

    switch (sym) {
      case 16:
        /* copy previous code length 3-6 times (read 2 bits) */
        var prev = lengths[num - 1];
        for (length = tinf_read_bits(d, 2, 3); length; --length) {
          lengths[num++] = prev;
        }
        break;
      case 17:
        /* repeat code length 0 for 3-10 times (read 3 bits) */
        for (length = tinf_read_bits(d, 3, 3); length; --length) {
          lengths[num++] = 0;
        }
        break;
      case 18:
        /* repeat code length 0 for 11-138 times (read 7 bits) */
        for (length = tinf_read_bits(d, 7, 11); length; --length) {
          lengths[num++] = 0;
        }
        break;
      default:
        /* values 0-15 represent the actual code lengths */
        lengths[num++] = sym;
        break;
    }
  }

  /* build dynamic trees */
  tinf_build_tree(lt, lengths, 0, hlit);
  tinf_build_tree(dt, lengths, hlit, hdist);
}

/* ----------------------------- *
 * -- block inflate functions -- *
 * ----------------------------- */

/* given a stream and two trees, inflate a block of data */
function tinf_inflate_block_data(d, lt, dt) {
  while (1) {
    var sym = tinf_decode_symbol(d, lt);

    /* check for end of block */
    if (sym === 256) {
      return TINF_OK;
    }

    if (sym < 256) {
      d.dest[d.destLen++] = sym;
    } else {
      var length, dist, offs;
      var i;

      sym -= 257;

      /* possibly get more bits from length code */
      length = tinf_read_bits(d, length_bits[sym], length_base[sym]);

      dist = tinf_decode_symbol(d, dt);

      /* possibly get more bits from distance code */
      offs = d.destLen - tinf_read_bits(d, dist_bits[dist], dist_base[dist]);

      /* copy match */
      for (i = offs; i < offs + length; ++i) {
        d.dest[d.destLen++] = d.dest[i];
      }
    }
  }
}

/* inflate an uncompressed block of data */
function tinf_inflate_uncompressed_block(d) {
  var length, invlength;
  var i;
  
  /* unread from bitbuffer */
  while (d.bitcount > 8) {
    d.sourceIndex--;
    d.bitcount -= 8;
  }

  /* get length */
  length = d.source[d.sourceIndex + 1];
  length = 256 * length + d.source[d.sourceIndex];

  /* get one's complement of length */
  invlength = d.source[d.sourceIndex + 3];
  invlength = 256 * invlength + d.source[d.sourceIndex + 2];

  /* check length */
  if (length !== (~invlength & 0x0000ffff))
    return TINF_DATA_ERROR;

  d.sourceIndex += 4;

  /* copy block */
  for (i = length; i; --i)
    d.dest[d.destLen++] = d.source[d.sourceIndex++];

  /* make sure we start next block on a byte boundary */
  d.bitcount = 0;

  return TINF_OK;
}

/* inflate stream from source to dest */
function tinf_uncompress(source, dest) {
  var d = new Data(source, dest);
  var bfinal, btype, res;

  do {
    /* read final block flag */
    bfinal = tinf_getbit(d);

    /* read block type (2 bits) */
    btype = tinf_read_bits(d, 2, 0);

    /* decompress block */
    switch (btype) {
      case 0:
        /* decompress uncompressed block */
        res = tinf_inflate_uncompressed_block(d);
        break;
      case 1:
        /* decompress block with fixed huffman trees */
        res = tinf_inflate_block_data(d, sltree, sdtree);
        break;
      case 2:
        /* decompress block with dynamic huffman trees */
        tinf_decode_trees(d, d.ltree, d.dtree);
        res = tinf_inflate_block_data(d, d.ltree, d.dtree);
        break;
      default:
        res = TINF_DATA_ERROR;
    }

    if (res !== TINF_OK)
      throw new Error('Data error');

  } while (!bfinal);

  if (d.destLen < d.dest.length) {
    if (typeof d.dest.slice === 'function')
      return d.dest.slice(0, d.destLen);
    else
      return d.dest.subarray(0, d.destLen);
  }
  
  return d.dest;
}

/* -------------------- *
 * -- initialization -- *
 * -------------------- */

/* build fixed huffman trees */
tinf_build_fixed_trees(sltree, sdtree);

/* build extra bits and base tables */
tinf_build_bits_base(length_bits, length_base, 4, 3);
tinf_build_bits_base(dist_bits, dist_base, 2, 1);

/* fix a special case */
length_bits[28] = 0;
length_base[28] = 258;

return tinf_uncompress;

})();

/** Jalankan SEKALI dari editor Apps Script untuk memberi izin Google Drive (arsip & template surat). */
function izinkanDrive() {
  const f = folderAplikasi('Template');
  folderAplikasi('Arsip Surat');
  return 'Izin Google Drive aktif. Template & arsip surat disimpan di folder "Penomoran Surat FT" (' + f.getUrl() + ').';
}
/** Folder aplikasi di Google Drive pemilik skrip ("Penomoran Surat FT/<sub>"). */
function folderAplikasi(sub) {
  const ambil = (kunci, buat) => {
    const id = pengaturan(kunci, '');
    if (id) { try { const f = DriveApp.getFolderById(id); if (!f.isTrashed()) return f; } catch (e) { /* buat ulang */ } }
    const f = buat();
    setPengaturan(kunci, f.getId());
    return f;
  };
  const induk = ambil('folder_drive', () => DriveApp.createFolder('Penomoran Surat FT'));
  return ambil('folder_drive_' + sub.toLowerCase().replace(/\s+/g, '_'), () => induk.createFolder(sub));
}

// ---------------------------------------------------------------- KECEPATAN
// Setiap permintaan ke Web App berjalan di runtime baru; membaca Sheet adalah bagian paling lambat.
// Karena itu: (1) spreadsheet, sheet & isi tabel dibaca SEKALI per permintaan (_mem), dan
// (2) data yang jarang berubah (Pengaturan, JenisSurat) disimpan di CacheService sehingga
// permintaan seperti "info" tidak perlu membuka spreadsheet sama sekali.
let _mem = {};
function mulaiPermintaan() { _mem = {}; _pengaturan = null; }
const TABEL_DICACHE = { JenisSurat: true, TanggalMerah: true, Template: true };
const CACHE_DATA_DETIK = 600; // perubahan manual di Sheet (JenisSurat/Pengaturan) terlihat paling lambat 10 menit
function hapusCacheData() { CacheService.getScriptCache().removeAll(['data_JenisSurat', 'data_Pengaturan', 'data_TanggalMerah', 'data_Template']); if (_mem) _mem.libur = null; }
function ss() { return _mem.ss || (_mem.ss = SpreadsheetApp.getActiveSpreadsheet()); }
function sheet(nama) {
  _mem.sheet = _mem.sheet || {};
  if (!(nama in _mem.sheet)) _mem.sheet[nama] = ss().getSheetByName(nama);
  return _mem.sheet[nama];
}

function galat(pesan) { const e = new Error(pesan); e.pengguna = true; return e; }

function denganKunci(fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  // Setelah mendapat kunci, baca ulang data terbaru langsung dari Sheet (bukan dari cache).
  _pengaturan = null; _mem.data = {};
  muatPengaturan(true);
  try { return fn(); } finally { lock.releaseLock(); }
}

/** Akses sederhana ke satu sheet sebagai tabel (baris 1 = judul kolom). */
function Tabel(nama) {
  this.nama = nama;
  this.kolom = SKEMA[nama];
  _mem.data = _mem.data || {};
}
// Sheet baru dibuka saat benar-benar perlu (data tabel yang dicache tidak memerlukannya).
Object.defineProperty(Tabel.prototype, 'sh', { get: function () {
  const sh = sheet(this.nama);
  if (!sh) throw galat('Sheet "' + this.nama + '" belum ada. Jalankan fungsi pasang() di editor Apps Script.');
  return sh;
} });
Object.defineProperty(Tabel.prototype, '_data', {
  get: function () { return _mem.data[this.nama] || null; },
  set: function (v) { _mem.data[this.nama] = v; },
});
Tabel.prototype.semua = function () {
  if (this._data) return this._data;
  const kunciCache = 'data_' + this.nama;
  if (TABEL_DICACHE[this.nama]) {
    const c = CacheService.getScriptCache().get(kunciCache);
    if (c) return (this._data = JSON.parse(c));
  }
  const n = this.sh.getLastRow() - 1;
  const rows = n > 0 ? this.sh.getRange(2, 1, n, this.kolom.length).getValues() : [];
  this._data = rows.map((r, i) => {
    const o = { _baris: i + 2 };
    this.kolom.forEach((c, j) => { o[c] = bacaSel(c, r[j]); });
    return o;
  });
  if (TABEL_DICACHE[this.nama]) {
    const json = JSON.stringify(this._data);
    if (json.length < 90000) CacheService.getScriptCache().put(kunciCache, json, CACHE_DATA_DETIK);
  }
  return this._data;
};
Tabel.prototype._berubah = function () { if (TABEL_DICACHE[this.nama]) hapusCacheData(); };
Tabel.prototype._baris = function (o) { return this.kolom.map((c) => tulisSel(o[c])); };
Tabel.prototype.tambahBanyak = function (list) {
  if (!list.length) return list;
  const semua = this.semua();
  // id baru = terbesar + 1 (juga melewati id yang pernah dihapus oleh reset penomoran)
  let id = this.kolom[0] === 'id' ? semua.reduce((m, x) => Math.max(m, x.id || 0), Number(muatPengaturan()['id_terakhir_' + this.nama] || 0)) : 0;
  const awal = this.sh.getLastRow() + 1;
  pastikanBaris(this.sh, awal + list.length - 1);
  list.forEach((o, i) => {
    if (this.kolom[0] === 'id') o.id = ++id;
    delete o._baru;
    o._baris = awal + i;
  });
  this.sh.getRange(awal, 1, list.length, this.kolom.length).setNumberFormat('@').setValues(list.map((o) => this._baris(o)));
  list.forEach((o) => semua.push(o));
  this._berubah();
  return list;
};
/** Tulis ulang seluruh isi tabel (dipakai saat reset penomoran; jauh lebih cepat daripada menghapus baris satu per satu). */
Tabel.prototype.tulisUlang = function (list) {
  const sh = this.sh;
  const lama = sh.getLastRow() - 1;
  if (lama > 0) sh.getRange(2, 1, lama, this.kolom.length).clearContent();
  list.forEach((o, i) => { o._baris = i + 2; });
  if (list.length) {
    pastikanBaris(sh, list.length + 1);
    sh.getRange(2, 1, list.length, this.kolom.length).setNumberFormat('@').setValues(list.map((o) => this._baris(o)));
  }
  this._data = list;
  this._berubah();
};
Tabel.prototype.tambah = function (o) { return this.tambahBanyak([o])[0]; };
Tabel.prototype.ubah = function (o) {
  delete o._ubah;
  this.sh.getRange(o._baris, 1, 1, this.kolom.length).setValues([this._baris(o)]);
  this._berubah();
};
Tabel.prototype.hapus = function (o) {
  this.sh.deleteRow(o._baris);
  this._data = null;
  this._berubah();
};

/** Tambah baris kosong bila sheet belum cukup panjang. */
function pastikanBaris(sh, akhir) {
  const maks = sh.getMaxRows();
  if (akhir > maks) sh.insertRowsAfter(maks, Math.max(akhir - maks, 500));
}

function bacaSel(kolom, v) {
  if (v instanceof Date) {
    const jam = v.getHours() || v.getMinutes() || v.getSeconds();
    v = Utilities.formatDate(v, TZ, jam ? 'yyyy-MM-dd HH:mm:ss' : 'yyyy-MM-dd');
  }
  if (KOLOM_ANGKA.indexOf(kolom) >= 0) return v === '' || v === null ? null : Number(v);
  if (v === null || v === undefined) return '';
  v = String(v);
  return /^'[=+\-@]/.test(v) ? v.slice(1) : v;
}

function tulisSel(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s; // cegah isian dianggap rumus
}

let _pengaturan = null;
function muatPengaturan(segar) {
  if (_pengaturan && !segar) return _pengaturan;
  if (!segar) {
    const c = CacheService.getScriptCache().get('data_Pengaturan');
    if (c) return (_pengaturan = JSON.parse(c));
  }
  _pengaturan = {};
  _mem.barisPengaturan = {};
  const sh = sheet('Pengaturan');
  const n = sh ? sh.getLastRow() - 1 : 0;
  if (n > 0) {
    sh.getRange(2, 1, n, 2).getValues().forEach((r, i) => {
      _pengaturan[String(r[0])] = bacaSel('nilai', r[1]);
      _mem.barisPengaturan[String(r[0])] = i + 2;
    });
  }
  _mem.akhirPengaturan = Math.max(1, n + 1);
  CacheService.getScriptCache().put('data_Pengaturan', JSON.stringify(_pengaturan), CACHE_DATA_DETIK);
  return _pengaturan;
}
function pengaturan(k, def) { const v = muatPengaturan()[k]; return v === undefined || v === '' ? def : v; }
function setPengaturan(k, v) {
  const sh = sheet('Pengaturan');
  if (!_mem.barisPengaturan) muatPengaturan(true); // posisi baris tiap kunci (dibaca sekali)
  const b = _mem.barisPengaturan[k];
  if (b) sh.getRange(b, 2).setNumberFormat('@').setValue(String(v));
  else {
    const akhir = ++_mem.akhirPengaturan;
    pastikanBaris(sh, akhir);
    sh.getRange(akhir, 1, 1, 2).setNumberFormat('@').setValues([[k, String(v)]]);
    _mem.barisPengaturan[k] = akhir;
  }
  hapusCacheData();
  _pengaturan[k] = String(v);
}

function catatLog(u, suratId, aksi, detail) {
  const sh = sheet('Log');
  if (!sh) return;
  const akhir = sh.getLastRow() + 1;
  pastikanBaris(sh, akhir);
  if (_mem.data) delete _mem.data.Log;
  sh.getRange(akhir, 1, 1, 5).setNumberFormat('@')
    .setValues([[sekarang(), u ? u.nama : 'Pemohon', suratId ? String(suratId) : '', aksi, tulisSel(detail || '')]]);
}

function daftarJenis(aktifSaja) {
  return new Tabel('JenisSurat').semua()
    .filter((j) => !aktifSaja || j.aktif === 1)
    .sort((a, b) => a.urutan - b.urutan)
    .map((j) => ({ id: j.id, kode: j.kode, uraian: j.uraian, contoh: j.contoh, bidang: j.bidang, aktif: j.aktif, urutan: j.urutan, kata_kunci: j.kata_kunci }));
}
function jenisById(id) {
  const j = new Tabel('JenisSurat').semua().find((x) => x.id === Number(id));
  if (!j) throw galat('Jenis surat tidak ditemukan.');
  return j;
}

function suratLengkap() {
  const jenis = {};
  new Tabel('JenisSurat').semua().forEach((j) => { jenis[j.id] = j; });
  return new Tabel('Surat').semua().map((s) => Object.assign({}, s, {
    kode_jenis: jenis[s.jenis_id] ? jenis[s.jenis_id].kode : '',
    uraian_jenis: jenis[s.jenis_id] ? jenis[s.jenis_id].uraian : '',
  }));
}

function publikSurat(s) {
  const j = new Tabel('JenisSurat').semua().find((x) => x.id === s.jenis_id) || {};
  return {
    kode_lacak: s.kode_lacak, status: s.status, nomor_surat: s.status === 'disetujui' ? s.nomor_surat : '',
    nama_pemohon: s.nama_pemohon, status_pemohon: s.status_pemohon, prodi: s.prodi, tanggal_surat: s.tanggal_surat,
    // Selama menunggu, jenis masih berupa saran sistem: tidak ditampilkan ke pemohon.
    kode_jenis: s.status === 'disetujui' ? j.kode || '' : '', uraian_jenis: s.status === 'disetujui' ? j.uraian || '' : '', keperluan: s.keperluan, tujuan: s.tujuan,
    atas_nama: s.atas_nama, catatan_admin: s.catatan_admin, dibuat_at: s.dibuat_at,
  };
}

function validasiSurat(d, publik) {
  const v = {
    nama_pemohon: String(d.nama_pemohon || '').trim(),
    status_pemohon: String(d.status_pemohon || '').trim(),
    kontak: String(d.kontak || '').trim(),
    prodi: String(d.prodi || '').trim(),
    tanggal_surat: String(d.tanggal_surat || '').trim(),
    jenis_id: Number(d.jenis_id) || 0,
    keperluan: String(d.keperluan || '').trim(),
    tujuan: String(d.tujuan || '').trim(),
    atas_nama: String(d.atas_nama || '').trim(),
  };
  const g = [];
  if (!v.nama_pemohon) g.push('Nama pemohon wajib diisi.');
  if (STATUS_PEMOHON.indexOf(v.status_pemohon) < 0) g.push('Pilih status pemohon.');
  if (PRODI.indexOf(v.prodi) < 0) g.push('Pilih program studi.');
  if (!validTanggal(v.tanggal_surat)) g.push('Tanggal surat tidak valid.');
  else if (v.tanggal_surat > batasTanggal()) g.push('Tanggal surat paling lambat ' + (batasTanggal() > hariIni() ? 'hari kerja berikutnya' : 'hari ini') + ' (' + batasTanggal() + ').');
  const semuaJenis = new Tabel('JenisSurat').semua();
  if (publik) {
    // Pemohon tidak memilih jenis surat: ditebak dari keperluan, dipastikan admin saat memeriksa.
    const tebak = tebakJenis(v.keperluan + ' ' + v.tujuan, semuaJenis);
    v.jenis_id = tebak ? tebak.jenis.id : '';
    v.jenis_saran = tebak ? 'Saran otomatis: ' + tebak.jenis.kode + ' (kata cocok: ' + tebak.cocok.join(', ') + ')'
      : 'Tidak ada kata kunci yang cocok — pilih jenis surat secara manual.';
  } else if (!semuaJenis.some((x) => x.id === v.jenis_id)) {
    g.push('Pilih jenis surat.');
  }
  if (!v.keperluan) g.push('Keperluan / perihal surat wajib diisi.');
  Object.keys(v).forEach((k) => { if (String(v[k]).length > 500) g.push('Isian "' + k + '" terlalu panjang.'); });
  // Format surat (template) & isiannya — opsional.
  if ('template_id' in d) {
    const tpl = Number(d.template_id) ? daftarTemplate(true).find((t) => t.id === Number(d.template_id)) : null;
    if (Number(d.template_id) && !tpl) g.push('Format surat tidak ditemukan atau sudah tidak aktif.');
    v.isian = tpl ? JSON.stringify({ template_id: tpl.id, nilai: bersihkanIsian(tpl, d.isian) }) : '';
    if (tpl && tpl.jenis_id && publik) { v.jenis_id = tpl.jenis_id; v.jenis_saran = 'Dari format surat "' + tpl.nama + '".'; }
  }
  if (g.length) throw galat(g.join(' '));
  return v;
}

function kodeLacakBaru(S) {
  const huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const ada = {};
  S.semua().forEach((s) => { ada[s.kode_lacak] = 1; });
  let k;
  do {
    k = '';
    for (let i = 0; i < 8; i++) k += huruf.charAt(Math.floor(Math.random() * huruf.length));
  } while (ada[k]);
  return k;
}

function hashPassword(pw, salt) {
  let h = salt + ':' + pw;
  for (let i = 0; i < 200; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + salt, Utilities.Charset.UTF_8));
  }
  return h;
}

/** Jumlah nomor cadangan untuk satu tanggal (0 = hari libur / tanggal merah). */
function jumlahCadangan(tgl, cfg) {
  if (cfg.libur && cfg.libur[tgl]) return 0; // tanggal merah: tidak diberi cadangan
  const dow = new Date(tgl + 'T00:00:00Z').getUTCDay(); // 0 Minggu, 6 Sabtu
  return dow === 0 ? cfg.cadMinggu : dow === 6 ? cfg.cadSabtu : cfg.cadKerja;
}

/**
 * Hari kerja berikutnya setelah tanggal tsb. Hari dengan jatah cadangan 0
 * (mis. Minggu) dianggap libur dan dilewati: Sabtu → Senin.
 */
function hariKerjaBerikut(tgl, cfg) {
  for (let i = 1; i <= 14; i++) {
    const d = tambahHari(tgl, i);
    if (jumlahCadangan(d, cfg) > 0) return d;
  }
  return tambahHari(tgl, 1);
}

/** Tanggal surat terjauh yang boleh diajukan: hari kerja berikutnya (bila diizinkan) atau hari ini. */
function batasTanggal() {
  const h = hariIni();
  const cfg = cfgTahun(Number(h.slice(0, 4)));
  return cfg.izinBesok ? hariKerjaBerikut(h, cfg) : h;
}

function hariIni() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function sekarang() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss'); }
function validTanggal(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
  const d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}
const NAMA_BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
function tglPanjang(s) { return Number(s.slice(8, 10)) + ' ' + NAMA_BULAN[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4); }
function tambahHari(s, n) {
  const d = new Date(s + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function selisihHari(a, b) { return (new Date(a + 'T00:00:00Z') - new Date(b + 'T00:00:00Z')) / 86400000; }
function minStr(a, b) { return a < b ? a : b; }
function cmp(a, b) { return a < b ? -1 : a > b ? 1 : 0; }
