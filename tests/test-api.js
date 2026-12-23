// Jalankan: node tests/test-api.js
const { buatKonteks } = require('./gas-mock');
let gagal = 0;
function cek(nama, hasil, harap) {
  const ok = JSON.stringify(hasil) === JSON.stringify(harap);
  if (!ok) gagal++;
  console.log(`${ok ? '✔' : '✘'} ${nama}${ok ? '' : ` — dapat ${JSON.stringify(hasil)}, harap ${JSON.stringify(harap)}`}`);
}

const k = buatKonteks({ sekarang: '2026-08-03' });
k.api.pasang();
const P = (b) => { const r = k.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
const coba = (b) => k.panggil(b);

// --- login & pengaturan ---
cek('login salah ditolak', coba({ aksi: 'login', username: 'admin', password: 'x' }).ok, false);
const token = P({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
cek('aksi admin tanpa token ditolak', coba({ aksi: 'dasbor' }).kode, 'SESI');
const A = (aksi, isi = {}) => P(Object.assign({ aksi, token }, isi));
const info = P({ aksi: 'info' });
cek('42 kode jenis aktif', info.jenis.length, 42);
const J = Object.fromEntries(info.jenis.map((j) => [j.kode, j.id]));

A('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: 0, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true,
  tahun: [{ tahun: 2026, mulai: '2026-08-03', nomor_awal: 100 }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });

const isi = (tgl, kode = 'KL') => ({ nama_pemohon: 'Uji', status_pemohon: 'Dosen', prodi: 'Teknik Informatika', tanggal_surat: tgl,
  jenis_id: J[kode], keperluan: 'Keperluan uji', tujuan: 'Tujuan uji', atas_nama: '' });
const buat = (tgl, kode = 'KL') => A('buatLangsung', { data: isi(tgl, kode) }).nomor_surat;
const no = (s) => s.split('/')[0];
const hari = (t) => { k.jam.sekarang = t; };

// --- skenario sama dengan versi PHP ---
hari('2026-08-03');
cek('format nomor', buat('2026-08-03'), '100/071073/FT/KL/2026');
cek('3 Agt ke-2', no(buat('2026-08-03')), '101');
hari('2026-08-06');
cek('6 Agt hari ini (3–5 Agt dicadangkan 102–110)', no(buat('2026-08-06')), '111');
cek('mundur 4 Agt (hari kosong)', no(buat('2026-08-04')), '105');
cek('mundur 3 Agt', no(buat('2026-08-03')), '102');
hari('2026-12-15');
cek('15 Des mundur 8 Agt (Sabtu) → cadangan terdekat', no(buat('2026-08-08')), '115');
cek('mundur 5 Agt 3x', [buat('2026-08-05'), buat('2026-08-05'), buat('2026-08-05')].map(no), ['108', '109', '110']);
cek('5 Agt ke-4 pakai sisa cadangan 4 Agt', no(buat('2026-08-05')), '106');
cek('mundur 4 Agt', [buat('2026-08-04'), buat('2026-08-04')].map(no), ['103', '104']);
cek('sisipan angka', [buat('2026-08-04'), buat('2026-08-04')].map(no), ['105.1', '105.2']);
for (let i = 3; i <= 10; i++) buat('2026-08-04');
cek('sisipan ke-11', no(buat('2026-08-04')), '105.11');
cek('kode akademik', buat('2026-08-04', 'AK.Vf').split('/').slice(1).join('/'), '071073/FT/AK.Vf/2026');
cek('tanggal lusa ditolak', coba({ aksi: 'buatLangsung', token, data: isi('2026-12-20') }).ok, false);

// --- urutan nomor konsisten dengan tanggal ---
const slot = k.spreadsheet.getSheetByName('SlotNomor')._data().slice(1)
  .map((r) => ({ no: Number(r[2]), sis: Number(r[3] || 0), tgl: r[4], st: r[5] })).filter((s) => s.st === 'terpakai')
  .sort((a, b) => a.no - b.no || a.sis - b.sis);
cek('nomor terpakai urut sesuai tanggal', slot.every((s, i) => i === 0 || slot[i - 1].tgl <= s.tgl), true);

// --- alur permohonan publik ---
const kode = P({ aksi: 'ajukan', data: Object.assign(isi('2026-08-07'), { jenis_id: '', nama_pemohon: 'Budi', kontak: '0812', keperluan: 'ST pembimbing PKM' }) }).kode_lacak;
cek('cek status menunggu', P({ aksi: 'cek', kode }).status, 'menunggu');
cek('jenis saran tidak ditampilkan ke pemohon', P({ aksi: 'cek', kode }).kode_jenis, '');
cek('jenis ditebak otomatis', A('dasbor').menunggu[0].kode_jenis, 'AK.IId');
cek('alasan saran tersimpan', A('dasbor').menunggu[0].jenis_saran, 'Saran otomatis: AK.IId (kata cocok: pembimbing pkm, pkm)');
const sid = A('dasbor').menunggu[0].id;
const det = A('detailSurat', { id: sid });
cek('pratinjau 7 Agt (antara 111 dan 115)', det.pratinjau.nomor_surat, '112/071073/FT/AK.IId/2026');
cek('pratinjau tidak menyimpan', A('detailSurat', { id: sid }).pratinjau.nomor_surat, '112/071073/FT/AK.IId/2026');
cek('tolak tanpa alasan ditolak', coba({ aksi: 'tolak', token, id: sid }).ok, false);
A('simpanSurat', { id: sid, setujui: true, data: Object.assign(isi('2026-08-07', 'AK.IId'), { nama_pemohon: 'Budi S.', catatan_admin: 'nama dirapikan' }) });
const c = P({ aksi: 'cek', kode });
cek('disetujui + diubah', [c.status, c.nomor_surat, c.nama_pemohon], ['disetujui', '112/071073/FT/AK.IId/2026', 'Budi S.']);
cek('ubah tanggal surat bernomor ditolak', coba({ aksi: 'simpanSurat', token, id: sid, data: isi('2026-08-10', 'AK.IId') }).ok, false);
A('simpanSurat', { id: sid, data: isi('2026-08-07', 'UD') });
cek('ganti jenis → nomor ikut', P({ aksi: 'cek', kode }).nomor_surat, '112/071073/FT/UD/2026');
A('batalkan', { id: sid });
cek('batalkan', P({ aksi: 'cek', kode }).status, 'dibatalkan');
cek('nomor dibatalkan dipakai ulang', no(buat('2026-08-07')), '112');

// --- penebak jenis surat ---
const kasus = {
  'Undangan rapat koordinasi kurikulum': 'UD',
  'Surat tugas penguji skripsi a.n. Budi': 'AK.IIe',
  'ST pembimbing skripsi mahasiswa TI': 'AK.IId',
  'Surat tugas sebagai narasumber pelatihan Python': 'AK.Vf',
  'Kepanitiaan PMB 2026': 'AK.Vf',
  'Surat tugas mengikuti workshop OBE': 'AK.IIm',
  'Peminjaman aula untuk seminar': 'SP',
  'Surat keterangan aktif kuliah': 'KM',
  'Pembayaran honor asisten praktikum': 'KU',
  'Akreditasi prodi Teknik Industri (LAM Teknik)': 'KL',
  'Surat tugas dosen pendamping lomba robotik mahasiswa': 'AK.IIf',
  'Pengajuan HAKI aplikasi': 'AK.IIId',
  'ST perjalanan dinas ke Surabaya': null,
  'Pengabdian kepada masyarakat di desa X': 'AK.IVc',
  'Reviewer jurnal nasional': 'AK.Vj',
  'Surat tugas KKN tematik': 'AK.IIc',
  'Menjadi juri lomba karya tulis': 'AK.Vf',
  'Mengajar mata kuliah Basis Data': 'AK.IIa',
  'xyz abc': null,
};
const jenisSheet = A('jenisDaftar');
Object.keys(kasus).forEach((t) => {
  const h = A('tebakJenis', { keperluan: t });
  cek('tebak: ' + t, h ? h.kode : null, kasus[t]);
});
cek('kata kunci ikut tersimpan', jenisSheet.find((j) => j.kode === 'UD').kata_kunci.indexOf('undangan*3') >= 0, true);
const jUD = jenisSheet.find((j) => j.kode === 'KU');
A('jenisSimpan', { data: Object.assign({}, jUD, { kata_kunci: jUD.kata_kunci + ', perjalanan dinas*2' }) });
cek('kata kunci baru dari admin langsung dipakai', A('tebakJenis', { keperluan: 'ST perjalanan dinas ke Surabaya' }).kode, 'KU');

// --- tanggal yang akan datang ditolak sejak pengajuan ---
const depan = coba({ aksi: 'ajukan', data: isi('2026-12-17') });
cek('ajukan tanggal lusa ditolak', [depan.ok, /paling lambat hari kerja berikutnya/.test(depan.galat)], [false, true]);
cek('ajukan tanggal besok diterima', coba({ aksi: 'ajukan', data: isi('2026-12-16') }).ok, true);

// --- tujuan opsional ---
const kodeTanpaTujuan = P({ aksi: 'ajukan', data: Object.assign(isi('2026-12-15'), { tujuan: '' }) }).kode_lacak;
cek('tujuan boleh kosong', P({ aksi: 'cek', kode: kodeTanpaTujuan }).tujuan, '');
cek('keperluan tetap wajib', coba({ aksi: 'ajukan', data: Object.assign(isi('2026-12-15'), { keperluan: '' }) }).ok, false);

// --- tolak ---
const kode2 = P({ aksi: 'ajukan', data: isi('2026-12-15') }).kode_lacak;
const sid2 = A('dasbor').menunggu.find((x) => x.kode_lacak === kode2).id;
A('tolak', { id: sid2, catatan: 'Ajukan ke BAAK' });
cek('ditolak + catatan', [P({ aksi: 'cek', kode: kode2 }).status, P({ aksi: 'cek', kode: kode2 }).catatan_admin], ['ditolak', 'Ajukan ke BAAK']);

// --- agenda, peta, pengguna ---
cek('agenda terurut', A('agenda', { tahun: 2026, bulan: 8 }).rows.slice(0, 3).map((r) => no(r.nomor_surat)), ['100', '101', '102']);
cek('peta Agustus ada cadangan', A('peta', { tahun: 2026, bulan: 8 }).nomor.some((x) => x.status === 'cadangan'), true);
A('penggunaTambah', { data: { username: 'dekan', nama: 'Dekan FT', peran: 'dekan', password: 'rahasia123' } });
const tDekan = P({ aksi: 'login', username: 'dekan', password: 'rahasia123' }).token;
cek('dekan tidak bisa buka pengaturan', coba({ aksi: 'pengaturanAmbil', token: tDekan }).ok, false);
cek('dekan bisa dasbor', coba({ aksi: 'dasbor', token: tDekan }).ok, true);
cek('isian rumus tidak dieksekusi', (P({ aksi: 'ajukan', data: Object.assign(isi('2026-12-15'), { keperluan: '=HYPERLINK("x")' }) }), A('daftarSurat', { status: 'menunggu', q: 'HYPERLINK' })[0].keperluan), '=HYPERLINK("x")');

// --- cadangan Sabtu & Minggu terpisah ---
A('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: 2, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true, tahun: [] } });
cek('pengaturan tersimpan', [A('pengaturanAmbil').cadangan_sabtu, A('pengaturanAmbil').cadangan_minggu], ['2', '0']);
hari('2026-12-21'); // Senin: tutup 15 (sudah ada nomor), 16–18 Sel–Jum, 19 Sab, 20 Min
const peta = A('peta', { tahun: 2026, bulan: 12 }).nomor;
const jml = (t) => peta.filter((x) => x.tanggal === t && x.status === 'cadangan').length;
cek('cadangan Jumat 3, Sabtu 2, Minggu 0', [jml('2026-12-18'), jml('2026-12-19'), jml('2026-12-20')], [3, 2, 0]);

// --- pergantian tahun ---
hari('2027-01-04');
buat('2026-12-30');
cek('2027 mulai dari 1 (1 Jan Jumat 1–3, 2 Jan Sabtu 4–5)', no(buat('2027-01-04')), '6');
cek('mundur 1 Jan 2027', no(buat('2027-01-01')), '1');
cek('pengaturan 2026 terkunci', A('pengaturanAmbil').tahun.length, 2);

// --- migrasi Sheet versi lama (tanpa kolom kata_kunci & jenis_saran) ---
{
  const lama = buatKonteks({ sekarang: '2026-12-15' });
  const S = lama.api.SKEMA;
  const simpan = { j: S.JenisSurat.slice(), s: S.Surat.slice() };
  S.JenisSurat.pop(); S.Surat.pop();          // tiru struktur lama
  lama.api.pasang();
  const sh = lama.spreadsheet.getSheetByName('JenisSurat');
  S.JenisSurat.splice(0, S.JenisSurat.length, ...simpan.j); S.Surat.splice(0, S.Surat.length, ...simpan.s);
  cek('sheet lama belum punya kata kunci', sh._data()[0].length, 7);
  const r = lama.panggil({ aksi: 'ajukan', data: Object.assign(isi('2026-12-15'), { keperluan: 'Undangan rapat dosen' }) });
  cek('migrasi otomatis: kolom & kata kunci terisi', [r.ok, sh._data()[0][7], sh._data().find((x) => x[1] === 'UD')[7]], [true, 'kata_kunci', 'undangan*3, mengundang*3, undangan rapat, rapat, pertemuan']);
}

// --- surat untuk besok ---
{
  const kb = buatKonteks({ sekarang: '2026-12-15' }); kb.api.pasang();
  const Pb = (b) => { const r = kb.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
  const tb = Pb({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const Ab = (aksi, x = {}) => Pb(Object.assign({ aksi, token: tb }, x));
  Ab('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: 3, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true,
    tahun: [{ tahun: 2026, mulai: '2026-12-14', nomor_awal: 100 }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });
  const bb = (tgl) => Ab('buatLangsung', { data: isi(tgl) }).nomor_surat.split('/')[0];
  cek('besok: info batas tanggal', Pb({ aksi: 'info' }).batas_tanggal, '2026-12-16');
  cek('hari ini (14 Des dicadangkan 100–102)', bb('2026-12-15'), '103');
  cek('besok → hari ini ditutup dulu (104–106), besok 107', bb('2026-12-16'), '107');
  cek('hari ini lagi → cadangan hari ini', bb('2026-12-15'), '104');
  cek('besok lagi → nomor berikutnya', bb('2026-12-16'), '108');
  cek('hari ini lagi 2x', [bb('2026-12-15'), bb('2026-12-15')], ['105', '106']);
  cek('cadangan hari ini habis → cadangan kemarin yang masih urut', bb('2026-12-15'), '100');
  cek('lalu 101, 102, kemudian sisipan', [bb('2026-12-15'), bb('2026-12-15'), bb('2026-12-15')], ['101', '102', '106.1']);
  cek('lusa ditolak', kb.panggil({ aksi: 'buatLangsung', token: tb, data: isi('2026-12-17') }).ok, false);
  kb.jam.sekarang = '2026-12-16';
  cek('esoknya: lanjut nomor berikutnya', bb('2026-12-16'), '109');
  kb.jam.sekarang = '2026-12-18';
  cek('dua hari kemudian (16–17 dicadangkan 110–115)', bb('2026-12-18'), '116');
  const sl = kb.spreadsheet.getSheetByName('SlotNomor')._data().slice(1)
    .map((r) => ({ no: Number(r[2]), sis: Number(r[3] || 0), tgl: r[4], st: r[5] })).filter((x) => x.st === 'terpakai')
    .sort((a, b) => a.no - b.no || a.sis - b.sis);
  cek('besok: urutan nomor tetap sesuai tanggal', sl.every((x, i) => i === 0 || sl[i - 1].tgl <= x.tgl), true);
  Ab('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: 3, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: false, tahun: [] } });
  cek('pengaturan besok dimatikan → besok ditolak', kb.panggil({ aksi: 'buatLangsung', token: tb, data: isi('2026-12-19') }).ok, false);
  cek('pengaturan besok dimatikan → batas hari ini', Pb({ aksi: 'info' }).batas_tanggal, '2026-12-18');
}

// --- Sabtu → Senin (Minggu libur) ---
{
  const ks = buatKonteks({ sekarang: '2026-12-19' }); ks.api.pasang(); // Sabtu
  const Ps = (b) => { const r = ks.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
  const ts = Ps({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const As = (aksi, x = {}) => Ps(Object.assign({ aksi, token: ts }, x));
  const atur = (sabtu) => As('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: sabtu, cadangan_minggu: 0,
    izinkan_sisipan: true, izinkan_besok: true, tahun: [{ tahun: 2026, mulai: '2026-12-17', nomor_awal: 200 }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });
  atur(3);
  const bs = (tgl) => As('buatLangsung', { data: isi(tgl) }).nomor_surat.split('/')[0];
  cek('Sabtu: batas = Senin', Ps({ aksi: 'info' }).batas_tanggal, '2026-12-21');
  cek('Sabtu minta Senin (Kam 200–202, Jum 203–205, Sab 206–208, Min 0)', bs('2026-12-21'), '209');
  cek('Sabtu lalu minta Sabtu → cadangan Sabtu', bs('2026-12-19'), '206');
  cek('Selasa ditolak', ks.panggil({ aksi: 'buatLangsung', token: ts, data: isi('2026-12-22') }).ok, false);
  ks.jam.sekarang = '2026-12-18'; // Jumat
  cek('Jumat (Sabtu kerja): batas = Sabtu', Ps({ aksi: 'info' }).batas_tanggal, '2026-12-19');
  ks.jam.sekarang = '2026-12-26'; atur(0); ks.jam.sekarang = '2026-12-25';
  cek('Jumat (Sabtu libur): batas = Senin', Ps({ aksi: 'info' }).batas_tanggal, '2026-12-28');
}

// --- ubah nomor awal setelah ada nomor terbit ---
{
  const kn = buatKonteks({ sekarang: '2026-12-16' }); kn.api.pasang();
  const Pn = (b) => { const r = kn.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
  const tn = Pn({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const An = (aksi, x = {}) => Pn(Object.assign({ aksi, token: tn }, x));
  const atur = (awal, mulai = '2026-12-15') => kn.panggil({ aksi: 'pengaturanSimpan', token: tn, data: { kode_universitas: '071073', kode_fakultas: 'FT',
    cadangan_hari_kerja: 3, cadangan_sabtu: 3, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true,
    tahun: [{ tahun: 2026, mulai: mulai, nomor_awal: awal }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });
  atur(5979);
  const bn = (tgl) => An('buatLangsung', { data: isi(tgl) }).nomor_surat.split('/')[0];
  cek('awal: 15 Des dicadangkan 5979–5981, hari ini 5982', bn('2026-12-16'), '5982');
  const th = () => An('pengaturanAmbil').tahun[0];
  cek('nomor terkecil dilaporkan', [th().terkunci, th().nomor_terkecil], [true, 5979]);
  cek('nomor awal sama/lebih besar ditolak', [atur(5979).ok, atur(5980).ok], [true, false]);
  cek('pesan penolakan jelas', /lebih kecil dari nomor terkecil yang sudah ada \(5979\)/.test(atur(6000).galat), true);
  cek('mulai lebih lambat ditolak', /lebih awal/.test(atur(5950, '2026-12-16').galat), true);
  cek('mulai lebih awal tanpa menurunkan nomor ditolak', /turunkan juga nomor awal/.test(atur(5979, '2026-12-01').galat), true);
  cek('turunkan ke 5950 diterima', atur(5950).ok, true);
  cek('tanggal mulai tidak berubah', th().mulai, '2026-12-15');
  cek('nomor awal tersimpan', th().nomor_awal, 5950);
  const petaDes = An('peta', { tahun: 2026, bulan: 12 }).nomor;
  cek('5950–5978 jadi cadangan 15 Des', petaDes.filter((x) => x.tanggal === '2026-12-15' && x.status === 'cadangan').length, 29 + 3);
  cek('mundur 15 Des memakai nomor sela', bn('2026-12-15'), '5950');
  cek('nomor hari ini tetap lanjut', bn('2026-12-16'), '5983');
  // Majukan tanggal mulai ke 10 Des (Kamis) sambil menurunkan nomor awal ke 5930:
  // 5930–5949 (20 nomor) dibagi: 10,11,12 Des (Kam, Jum, Sab) masing-masing 3, 13 Des (Minggu) 0, 14 Des 3 → 12; sisa 8 pada 15 Des.
  cek('mulai lebih awal + nomor turun diterima', atur(5930, '2026-12-10').ok, true);
  cek('tanggal mulai berubah', [th().mulai, th().nomor_awal], ['2026-12-10', 5930]);
  const pd = An('peta', { tahun: 2026, bulan: 12 }).nomor;
  const perTgl = (tg) => pd.filter((x) => x.tanggal === tg).map((x) => x.nomor);
  cek('cadangan 10 Des', perTgl('2026-12-10'), ['5930', '5931', '5932']);
  cek('cadangan 13 Des (Minggu) kosong', perTgl('2026-12-13'), []);
  cek('cadangan 14 Des', perTgl('2026-12-14'), ['5939', '5940', '5941']);
  cek('sisa pada 15 Des', perTgl('2026-12-15').slice(0, 2), ['5942', '5943']);
  cek('mundur 11 Des memakai nomor tgl tsb', bn('2026-12-11'), '5933');
  cek('peta memuat keterangan surat', (() => { const x = An('peta', { tahun: 2026, bulan: 12 }).nomor.find((y) => y.nomor === '5933'); return [x.surat.keperluan, x.surat.nama_pemohon, !!x.surat.nomor_surat]; })(),
    [isi('2026-12-11').keperluan, isi('2026-12-11').nama_pemohon, true]);
  cek('peta cadangan tanpa keterangan', An('peta', { tahun: 2026, bulan: 12 }).nomor.find((y) => y.nomor === '5934').surat, null);
  cek('mulai beda tahun ditolak', atur(5920, '2025-12-31').ok, false);
  cek('turunkan lagi ke 5900', atur(5900, '2026-12-10').ok, true);
  cek('turunkan ke 0 ditolak', atur(0).ok, false);
  const sl = kn.spreadsheet.getSheetByName('SlotNomor')._data().slice(1).map((r) => Number(r[2]));
  cek('tidak ada nomor ganda', sl.length, new Set(sl).size);
}

// --- urutan jenis surat ---
{
  const ku = buatKonteks({ sekarang: '2026-12-16' }); ku.api.pasang();
  const Pu = (b) => { const r = ku.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
  const tu = Pu({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const daftar = () => Pu({ aksi: 'jenisDaftar', token: tu }).map((j) => j.id);
  const ids = daftar();
  const baru = [ids[5], ...ids.filter((x) => x !== ids[5])].reverse();
  cek('urutkan jenis', Pu({ aksi: 'jenisUrutkan', token: tu, ids: baru }), true);
  cek('urutan tersimpan', daftar(), baru);
  cek('urutan dipakai info publik', Pu({ aksi: 'info' }).jenis.map((j) => j.id), baru.filter((id) => Pu({ aksi: 'jenisDaftar', token: tu }).find((j) => j.id === id).aktif));
  cek('daftar tidak lengkap ditolak', ku.panggil({ aksi: 'jenisUrutkan', token: tu, ids: baru.slice(1) }).ok, false);
  cek('id ganda ditolak', ku.panggil({ aksi: 'jenisUrutkan', token: tu, ids: [baru[0], ...baru.slice(0, -1)] }).ok, false);
  const td = (() => { Pu({ aksi: 'penggunaTambah', token: tu, data: { username: 'dekan', nama: 'Dekan', peran: 'dekan', password: 'rahasia123' } }); return Pu({ aksi: 'login', username: 'dekan', password: 'rahasia123' }).token; })();
  cek('dekan tidak boleh mengurutkan', ku.panggil({ aksi: 'jenisUrutkan', token: td, ids: baru }).ok, false);
}

// --- reset penomoran ---
{
  const kr = buatKonteks({ sekarang: '2026-12-16' }); kr.api.pasang();
  const Pr = (b) => { const r = kr.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
  const tr = Pr({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const Ar = (aksi, x = {}) => Pr(Object.assign({ aksi, token: tr }, x));
  Ar('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: 3, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true,
    tahun: [{ tahun: 2026, mulai: '2026-12-15', nomor_awal: 1 }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });
  const terbit = (tgl) => Ar('buatLangsung', { data: isi(tgl) });
  const s1 = terbit('2026-12-16'), s2 = terbit('2026-12-15');
  const kodeMenunggu = Pr({ aksi: 'ajukan', data: Object.assign(isi('2026-12-16'), { jenis_id: '' }) }).kode_lacak;
  cek('nomor salah sebelum reset', [s1.nomor_surat.split('/')[0], s2.nomor_surat.split('/')[0]], ['4', '1']);
  const reset = (x) => kr.panggil(Object.assign({ aksi: 'resetPenomoran', token: tr, tahun: 2026, mulai: '2026-12-01', nomor_awal: 5900, mode: 'menunggu', konfirmasi: 'RESET 2026' }, x));
  cek('reset tanpa konfirmasi ditolak', /RESET 2026/.test(reset({ konfirmasi: 'reset' }).galat), true);
  cek('reset tanggal beda tahun ditolak', reset({ mulai: '2025-12-01' }).ok, false);
  cek('reset nomor 0 ditolak', reset({ nomor_awal: 0 }).ok, false);
  const td = (() => { Ar('penggunaTambah', { data: { username: 'dekan2', nama: 'Dekan', peran: 'dekan', password: 'rahasia123' } }); return Pr({ aksi: 'login', username: 'dekan2', password: 'rahasia123' }).token; })();
  cek('dekan tidak boleh reset', kr.panggil({ aksi: 'resetPenomoran', token: td, tahun: 2026, mulai: '2026-12-01', nomor_awal: 5900, mode: 'menunggu', konfirmasi: 'RESET 2026' }).ok, false);
  const h = reset({});
  cek('reset mode menunggu', [h.ok, h.data.surat], [true, 2]);
  const th = () => Ar('pengaturanAmbil').tahun[0];
  cek('pengaturan baru berlaku', [th().mulai, th().nomor_awal], ['2026-12-01', 5900]);
  const det = Ar('detailSurat', { id: s1.id }).surat;
  cek('surat kembali menunggu tanpa nomor', [det.status, det.nomor_surat, /direset/.test(det.catatan_admin)], ['menunggu', '', true]);
  cek('permohonan lain tetap', Pr({ aksi: 'cek', kode: kodeMenunggu }).status, 'menunggu');
  const ok = Ar('simpanSurat', { id: s1.id, data: isi('2026-12-16'), setujui: true });
  cek('disetujui ulang dengan nomor baru', ok.nomor_surat.split('/')[0] >= '5900', true);
  const petaR = Ar('peta', { tahun: 2026, bulan: 12 }).nomor;
  cek('cadangan dibuat ulang mulai 1 Des', petaR[0].nomor + '@' + petaR[0].tanggal, '5900@2026-12-01');
  const sl = kr.spreadsheet.getSheetByName('SlotNomor')._data().slice(1).filter((x) => x[0] !== '' && x[0] !== undefined);
  cek('tidak ada nomor lama tersisa', sl.every((x) => Number(x[2]) >= 5900), true);
  // mode hapus
  const jumlahSuratSebelum = Ar('daftarSurat', { status: 'semua' }).length;
  const h2 = reset({ mode: 'hapus', mulai: '2026-12-10', nomor_awal: 100 });
  cek('reset mode hapus', [h2.ok, h2.data.surat], [true, jumlahSuratSebelum]);
  cek('surat tahun tsb terhapus', Ar('daftarSurat', { status: 'semua' }).length, 0);
  const baru = terbit('2026-12-16');
  cek('id surat tidak dipakai ulang', baru.id > s2.id && baru.id > s1.id, true);
  cek('nomor mulai dari awal baru', Number(baru.nomor_surat.split('/')[0]) > 100, true);
  cek('detail surat baru tanpa riwayat lama', Ar('detailSurat', { id: baru.id }).log.every((l) => !/permohonan_baru/.test(l.aksi)), true);
}

// --- nomor manual, nomor dibatalkan dipakai ulang, tanggal merah ---
{
  const libur = [
    { tanggal: '2026-12-24', nama: 'Christmas Eve', namaId: 'Cuti Bersama Natal', ket: 'Public holiday' },
    { tanggal: '2026-12-25', nama: 'Christmas Day', namaId: 'Hari Raya Natal', ket: 'Public holiday' },
    { tanggal: '2026-12-22', nama: "Mother's Day", namaId: 'Hari Ibu', ket: 'Observance' },
    { tanggal: '2027-01-01', nama: "New Year's Day", namaId: 'Tahun Baru Masehi', ket: 'Public holiday' },
  ];
  const km = buatKonteks({ sekarang: '2026-12-21', libur }); km.api.pasang();
  const Pm = (b) => { const r = km.panggil(b); if (!r.ok) throw new Error(b.aksi + ': ' + r.galat); return r.data; };
  const tm = Pm({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const Am = (aksi, x = {}) => Pm(Object.assign({ aksi, token: tm }, x));
  const Gm = (aksi, x = {}) => km.panggil(Object.assign({ aksi, token: tm }, x));
  Am('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 2, cadangan_sabtu: 2, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true,
    tahun: [{ tahun: 2026, mulai: '2026-12-21', nomor_awal: 100 }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });
  const jn = Pm({ aksi: 'info' }).jenis;
  const data = (tgl, kode, extra = {}) => Object.assign(isi(tgl), { jenis_id: jn.find((j) => j.kode === kode).id }, extra);
  const no = (x) => x.nomor_surat.split('/')[0];

  // tanggal merah dari Google Calendar (pasang sudah mencoba sinkron tahun berjalan)
  const ld = Am('liburDaftar', { tahun: 2026 });
  cek('tanggal merah tersinkron (nama Indonesia)', ld.rows.map((x) => x.tanggal + ':' + x.nama + ':' + x.aktif),
    ['2026-12-22:Hari Ibu:0', '2026-12-24:Cuti Bersama Natal:1', '2026-12-25:Hari Raya Natal:1']);
  cek('sinkron tahun depan', Am('liburSinkron', { tahun: 2027 }).libur, 1);

  // nomor dibatalkan hari ini dipakai lagi oleh surat berikutnya (jenis lain)
  const a1 = Am('buatLangsung', { data: data('2026-12-21', 'UD') });
  const a2 = Am('buatLangsung', { data: data('2026-12-21', 'UD') });
  cek('nomor awal hari ini', [no(a1), no(a2)], ['100', '101']);
  Am('batalkan', { id: a1.id });
  const a3 = Am('buatLangsung', { data: data('2026-12-21', 'KL') });
  cek('nomor dibatalkan dipakai lagi (jenis berbeda)', a3.nomor_surat, '100/071073/FT/KL/2026');
  const a4 = Am('buatLangsung', { data: data('2026-12-21', 'UD') });
  cek('lalu lanjut nomor berikutnya', no(a4), '102');

  // hari berganti: 21 Des ditutup (2 cadangan), 22 Des (Hari Ibu = peringatan, bukan libur) tetap dapat cadangan
  km.jam.sekarang = '2026-12-23';
  const pt = Am('peta', { tahun: 2026, bulan: 12 });
  const per = (tg) => pt.nomor.filter((x) => x.tanggal === tg).map((x) => x.nomor + (x.status === 'cadangan' ? 'c' : ''));
  cek('cadangan 21 Des', per('2026-12-21'), ['100', '101', '102', '103c', '104c']);
  cek('cadangan 22 Des (peringatan, bukan libur)', per('2026-12-22'), ['105c', '106c']);
  cek('peta memuat tanggal merah bulan ini', pt.libur.map((x) => x.tanggal), ['2026-12-24', '2026-12-25']);
  cek('batas tanggal melewati tanggal merah', Pm({ aksi: 'info' }).batas_tanggal, '2026-12-26');
  km.jam.sekarang = '2026-12-28';
  const pt2 = Am('peta', { tahun: 2026, bulan: 12 }).nomor;
  cek('tanggal merah tanpa cadangan', [pt2.filter((x) => x.tanggal === '2026-12-24').length, pt2.filter((x) => x.tanggal === '2026-12-25').length,
    pt2.filter((x) => x.tanggal === '2026-12-26').length, pt2.filter((x) => x.tanggal === '2026-12-23').length], [0, 0, 2, 2]);

  // nomor manual
  Am('batalkan', { id: a2.id });
  const ks = Am('nomorKosong', { tahun: 2026 });
  cek('nomor bekas dibatalkan tercatat', ks.kosong.find((x) => x.nomor === '101').catatan, 'bekas ' + a2.nomor_surat);
  const m1 = Am('buatLangsung', { data: data('2026-12-28', 'SP', { nomor_manual: '101' }) });
  cek('manual: nomor bekas dibatalkan tgl lain dipakai', m1.nomor_surat, '101/071073/FT/SP/2026');
  cek('manual: nomor terpakai ditolak', /sudah dipakai/.test(Gm('buatLangsung', { data: data('2026-12-28', 'UD', { nomor_manual: '100' }) }).galat), true);
  cek('manual: format salah ditolak', Gm('buatLangsung', { data: data('2026-12-28', 'UD', { nomor_manual: '12a' }) }).ok, false);
  const terakhir = Am('nomorKosong', { tahun: 2026 }).terakhir;
  const m2 = Am('buatLangsung', { data: data('2026-12-28', 'UD', { nomor_manual: String(terakhir + 5) }) });
  cek('manual: nomor baru di atas terakhir', no(m2), String(terakhir + 5));
  const k2 = Am('nomorKosong', { tahun: 2026 }).kosong.map((x) => x.nomor);
  cek('manual: nomor sela menjadi kosong', [1, 2, 3, 4].every((i) => k2.indexOf(String(terakhir + i)) >= 0), true);
  const m3 = Am('buatLangsung', { data: data('2026-12-28', 'UD') });
  cek('otomatis sesudahnya memakai nomor kosong hari ini', no(m3), String(terakhir + 1));
  const m4 = Am('buatLangsung', { data: data('2026-12-28', 'UD', { nomor_manual: '101.1' }) });
  cek('manual: nomor sisipan', no(m4), '101.1');
  cek('manual: jarak terlalu jauh ditolak', /terlalu jauh/.test(Gm('buatLangsung', { data: data('2026-12-28', 'UD', { nomor_manual: '99999' }) }).galat), true);
  // permohonan disetujui dengan nomor manual
  const kodeP = Pm({ aksi: 'ajukan', data: Object.assign(isi('2026-12-28'), { jenis_id: '' }) }).kode_lacak;
  const idP = Am('daftarSurat', { status: 'menunggu' }).find((x) => x.kode_lacak === kodeP).id;
  const kos = Am('nomorKosong', { tahun: 2026 }).kosong[0].nomor;
  const sp = Am('simpanSurat', { id: idP, data: data('2026-12-28', 'UD', { nomor_manual: kos }), setujui: true });
  cek('setujui dengan nomor manual', no(sp), kos);
  // ganti nomor
  const tujuanGanti = Am('nomorKosong', { tahun: 2026 }).kosong[0].nomor;
  const g = Am('gantiNomor', { id: m4.id, nomor_manual: tujuanGanti });
  cek('ganti nomor', no(g), tujuanGanti);
  cek('nomor lama (sisipan) jadi kosong & dapat dipakai', Am('nomorKosong', { tahun: 2026 }).kosong.some((x) => x.nomor === '101.1'), true);
  cek('ganti ke nomor terpakai ditolak', Gm('gantiNomor', { id: g.id, nomor_manual: '100' }).ok, false);
  const m5 = Am('buatLangsung', { data: data('2026-12-28', 'UD', { nomor_manual: '101.1' }) });
  cek('sisipan bekas dipakai lagi', no(m5), '101.1');
  const semuaSlot = km.spreadsheet.getSheetByName('SlotNomor')._data().slice(1).filter((x) => x[0] !== '').map((x) => x[1] + '-' + x[2] + '.' + x[3]);
  cek('tidak ada nomor ganda', semuaSlot.length, new Set(semuaSlot).size);

  // tanggal merah manual & nonaktif
  Am('liburSimpan', { tanggal: '2026-12-31', nama: 'Libur fakultas' });
  const ld2 = Am('liburDaftar', { tahun: 2026 }).rows;
  cek('tambah tanggal merah manual', ld2.some((x) => x.tanggal === '2026-12-31' && x.sumber === 'manual' && x.aktif === 1), true);
  const natal = ld2.find((x) => x.tanggal === '2026-12-24');
  Am('liburSimpan', { tanggal: natal.tanggal, baris: natal.baris, aktif: false });
  cek('nonaktifkan tanggal merah', Am('peta', { tahun: 2026, bulan: 12 }).libur.map((x) => x.tanggal), ['2026-12-25', '2026-12-31']);
  cek('tanggal Google tidak bisa dihapus', Gm('liburSimpan', { tanggal: natal.tanggal, baris: natal.baris, hapus: true }).ok, false);
  Am('liburSinkron', { tahun: 2026 });
  cek('sinkron ulang mempertahankan status nonaktif & baris manual', Am('peta', { tahun: 2026, bulan: 12 }).libur.map((x) => x.tanggal), ['2026-12-25', '2026-12-31']);
  cek('jenis surat tanpa kolom dipakai', 'dipakai' in Am('jenisDaftar')[0], false);
  const kg = buatKonteks({ sekarang: '2026-12-21', kalenderGagal: true }); kg.api.pasang();
  const tg = kg.panggil({ aksi: 'login', username: 'admin', password: 'admin123' }).data.token;
  cek('kalender belum diizinkan: pesan jelas', /izinkanKalender/.test(kg.panggil({ aksi: 'liburSinkron', token: tg, tahun: 2026 }).galat), true);
  cek('kalender belum diizinkan: aplikasi tetap jalan', kg.panggil({ aksi: 'info' }).ok, true);
}

// --- penebak jenis di browser (assets/app.js) harus sama dengan di server ---
{
  const vm = require('vm'), fs = require('fs'), path = require('path');
  const ctxB = { window: {}, localStorage: { getItem: () => null }, sessionStorage: {}, location: {}, console };
  vm.createContext(ctxB);
  vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'assets', 'app.js'), 'utf8') + ';globalThis.__t = tebakJenis;', ctxB);
  const kb = buatKonteks({ sekarang: '2026-12-16' }); kb.api.pasang();
  const jenisB = kb.panggil({ aksi: 'info' }).data.jenis;
  const kalimat = ['Surat tugas penguji skripsi a.n. Rudi', 'Undangan rapat koordinasi', 'ST pembimbing PKM', 'Kepanitiaan PMB dosen', 'Peminjaman aula',
    'Keterangan aktif kuliah', 'Narasumber pelatihan', 'Reviewer jurnal', 'Juri lomba', 'tidak ada yang cocok xyz', 'HAKI', 'KKN tematik'];
  const beda = kalimat.filter((k) => {
    const a = kb.api.tebakJenis(k, jenisB), b = ctxB.__t(k, jenisB);
    return (a ? a.jenis.kode + a.skor : '-') !== (b ? b.jenis.kode + b.skor : '-');
  });
  cek('tebakJenis browser = server', beda, []);
  const lg = kb.panggil({ aksi: 'login', username: 'admin', password: 'admin123' }).data;
  cek('login mengirim info', [lg.info.jenis.length, lg.info.hari_ini], [jenisB.length, '2026-12-16']);
}

// --- template surat (.docx) ---
{
  const fs = require('fs'), path = require('path');
  const k3 = buatKonteks({ sekarang: '2026-12-21' });
  k3.api.pasang();
  const P3 = (b) => { const r = k3.panggil(b); if (!r.ok) throw new Error(r.galat); return r.data; };
  const t3 = P3({ aksi: 'login', username: 'admin', password: 'admin123' }).token;
  const A3 = (aksi, isi = {}) => P3(Object.assign({ aksi, token: t3 }, isi));
  const C3 = (aksi, isi = {}) => k3.panggil(Object.assign({ aksi, token: t3 }, isi));
  A3('pengaturanSimpan', { data: { kode_universitas: '071073', kode_fakultas: 'FT', cadangan_hari_kerja: 3, cadangan_sabtu: 3, cadangan_minggu: 0, izinkan_sisipan: true, izinkan_besok: true,
    tahun: [{ tahun: 2026, mulai: '2026-12-21', nomor_awal: 5979 }, { tahun: 2027, mulai: '2027-01-01', nomor_awal: 1 }] } });
  const J3 = Object.fromEntries(P3({ aksi: 'info' }).jenis.map((j) => [j.kode, j.id]));
  const berkas = fs.readFileSync(path.join(__dirname, 'contoh', 'Template Surat Tugas HaKI.docx'));
  cek('bukan .docx ditolak', C3('templateSimpan', { data: { nama: 'X', file_base64: 'aGFsbw==', file_nama: 'x.pdf' } }).galat, 'Template harus berupa file Word .docx.');
  cek('docx rusak ditolak', /^File bukan dokumen Word \(\.docx\) yang valid/.test(C3('templateSimpan', { data: { nama: 'X', file_base64: 'aGFsbw==', file_nama: 'x.docx' } }).galat), true);
  const tid = A3('templateSimpan', { data: { nama: 'Surat Tugas HaKI / Paten', jenis_id: J3['AK.IIId'], file_base64: berkas.toString('base64'), file_nama: 'haki.docx' } }).id;
  const tpl = A3('templateDaftar')[0];
  cek('penanda terbaca dari template', tpl.isian_semua.map((f) => f.kunci + ':' + f.tipe), ['NOMOR:otomatis', 'TAHUN:otomatis', 'NAMA DOSEN DAN GELAR:teks', 'NIDN DOSEN:teks', 'PANGKAT:teks', 'GOLONGAN:teks',
    'JABATAN FUNGSIONAL:teks', 'NAMA PRODI:otomatis', 'HAK CIPTA/HAK PATEN:pilihan', 'JUDUL CIPTAAN/INVENSI:teks', 'TANGGAL SURAT:otomatis']);
  cek('pilihan HaKI', tpl.isian_semua.find((f) => f.tipe === 'pilihan').pilihan, ['HAK CIPTA', 'HAK PATEN']);
  const infoT = P3({ aksi: 'info' }).template;
  cek('info memuat template + isian untuk pemohon (tanpa otomatis)', [infoT.length, infoT[0].isian.length], [1, 7]);
  // ubah label & pilihan
  A3('templateSimpan', { data: { id: tid, nama: 'Surat Tugas HaKI / Paten', jenis_id: J3['AK.IIId'], isian: [{ kunci: 'HAK CIPTA/HAK PATEN', label: 'Jenis HaKI', tipe: 'pilihan', pilihan: 'Hak Cipta / Hak Paten' }] } });
  cek('label & pilihan diubah', A3('templateDaftar')[0].isian_semua.find((f) => f.kunci === 'HAK CIPTA/HAK PATEN'), { kunci: 'HAK CIPTA/HAK PATEN', label: 'Jenis HaKI', tipe: 'pilihan', otomatis: false, pilihan: ['Hak Cipta', 'Hak Paten'] });
  // pemohon mengajukan dengan format surat -> jenis otomatis dari template
  const nilai = { 'NAMA DOSEN DAN GELAR': 'Andy Haryoko, S.T., M.T.', 'NIDN DOSEN': '0712345678', PANGKAT: 'Penata Muda Tk. I', GOLONGAN: 'III/b',
    'JABATAN FUNGSIONAL': 'Asisten Ahli', 'HAK CIPTA/HAK PATEN': 'Hak Cipta', 'JUDUL CIPTAAN/INVENSI': 'Aplikasi Penomoran Surat <FT> & "Arsip"', 'NIDN LAIN': 'diabaikan' };
  const kode = P3({ aksi: 'ajukan', data: { nama_pemohon: 'Andy Haryoko', status_pemohon: 'Dosen', prodi: 'Teknik Industri', tanggal_surat: '2026-12-21',
    keperluan: 'Surat tugas pengajuan HaKI', tujuan: '', atas_nama: 'Andy Haryoko', template_id: tid, isian: nilai } }).kode_lacak;
  const sm = A3('daftarSurat', { status: 'menunggu' })[0];
  cek('jenis dari template', sm.jenis_id, J3['AK.IIId']);
  cek('isian tersimpan (hanya milik template)', Object.keys(JSON.parse(sm.isian).nilai).length, 7);
  cek('dokumen sebelum bernomor ditolak', C3('buatDokumen', { id: sm.id, template_id: tid, isian: nilai }).galat, 'Dokumen dapat dibuat setelah nomor surat terbit.');
  const d0 = A3('detailSurat', { id: sm.id }).surat;
  A3('simpanSurat', { id: sm.id, setujui: true, data: Object.assign({}, d0, { template_id: tid, isian: JSON.parse(d0.isian).nilai }) });
  const dok = A3('buatDokumen', { id: sm.id, template_id: tid, isian: Object.assign({}, nilai, { 'JUDUL CIPTAAN/INVENSI': nilai['JUDUL CIPTAAN/INVENSI'] }) });
  cek('nama file', dok.nama_file, 'Surat Tugas HaKI - Paten - Andy Haryoko - 5979-071073-FT-AK.IIId-2026.docx');
  cek('tidak ada isian kosong', dok.kosong, []);
  const xml = k3.bacaZip(Buffer.from(dok.base64, 'base64')).find((f) => f.nama === 'word/document.xml').data.toString('utf8');
  const teks = (xml.match(/<w:t[^>]*>[^<]*<\/w:t>/g) || []).map((x) => x.replace(/<[^>]+>/g, '')).join('');
  cek('nomor terisi', teks.includes('No: 5979/071073/FT/AK.IIId/2026'), true);
  cek('nama, NIDN, pangkat terisi', [teks.includes('Andy Haryoko, S.T., M.T.'), teks.includes('0712345678'), teks.includes('Penata Muda Tk. I / III/b')], [true, true, true]);
  cek('prodi & tanggal otomatis', [teks.includes('Prodi Teknik Industri, Fakultas'), teks.includes('Tuban, 21 Desember 2026')], [true, true]);
  cek('karakter khusus aman', xml.includes('Aplikasi Penomoran Surat &lt;FT&gt; &amp; "Arsip"'), true);
  cek('tidak ada penanda tersisa', /\[[A-Z ]+\]/.test(teks), false);
  cek('stabilo penanda dihapus', (xml.match(/w:highlight/g) || []).length, 0);
  cek('file lain utuh (kop gambar)', k3.bacaZip(Buffer.from(dok.base64, 'base64')).some((f) => f.nama === 'word/media/image1.jpeg'), true);
  const s2 = A3('detailSurat', { id: sm.id }).surat;
  cek('arsip di Drive tercatat', !!s2.dokumen && k3.drive.file[s2.dokumen].folder, 'Arsip Surat');
  const dok2 = A3('buatDokumen', { id: sm.id, template_id: tid, isian: Object.assign({}, nilai, { 'NIDN DOSEN': '' }) });
  cek('isian kosong dilaporkan', dok2.kosong, ['NIDN Dosen']);
  cek('label rapi', A3('templateDaftar')[0].isian_semua.map((f) => f.label).slice(2, 4), ['Nama Dosen dan Gelar', 'NIDN Dosen']);
  cek('arsip lama dibuang', k3.drive.file[s2.dokumen].dibuang, true);
  cek('riwayat isian', A3('isianRiwayat')[0]['NAMA DOSEN DAN GELAR'], 'Andy Haryoko, S.T., M.T.');
  cek('cek publik tidak bocor isian', 'isian' in P3({ aksi: 'cek', kode }), false);
  fs.writeFileSync(path.join(require('os').tmpdir(), 'hasil-surat.docx'), Buffer.from(dok.base64, 'base64'));
}

console.log(gagal ? `\n${gagal} pengujian GAGAL` : '\nSemua pengujian lulus');
process.exit(gagal ? 1 : 0);
