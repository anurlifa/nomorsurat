<?php
// Jalankan: php tests/test_penomoran.php
require __DIR__ . '/../src/bootstrap.php';

$tmp = tempnam(sys_get_temp_dir(), 'ns') . '.sqlite';
db($tmp);
$gagal = 0;
function cek(string $nama, $hasil, $harap): void {
    global $gagal;
    $ok = $hasil === $harap;
    if (!$ok) $gagal++;
    printf("%s %s%s\n", $ok ? '✔' : '✘', $nama, $ok ? '' : ' — dapat ' . var_export($hasil, true) . ', harap ' . var_export($harap, true));
}
function ambil(string $tgl, string $hariIni): string {
    $a = transaksi(fn() => alokasi_nomor($tgl, null, $hariIni));
    return $a['nomor_urut'] . ($a['sisipan'] ? '.' . $a['sisipan'] : '');
}

set_pengaturan('mulai_2026', '2026-08-03');   // Senin
set_pengaturan('nomor_awal_2026', '100');
set_pengaturan('cadangan_hari_kerja', '3');
set_pengaturan('cadangan_sabtu', '0');
set_pengaturan('cadangan_minggu', '0');

// Senin 3 Agt: dua surat hari ini
cek('3 Agt surat ke-1', ambil('2026-08-03', '2026-08-03'), '100');
cek('3 Agt surat ke-2', ambil('2026-08-03', '2026-08-03'), '101');
// Kamis 6 Agt: 3,4,5 Agt tutup -> cadangan 102-104 (3 Agt), 105-107 (4), 108-110 (5)
cek('6 Agt surat hari ini', ambil('2026-08-06', '2026-08-06'), '111');
cek('mundur 4 Agt (hari kosong) pakai cadangan 4 Agt', ambil('2026-08-04', '2026-08-06'), '105');
cek('mundur 3 Agt pakai cadangan 3 Agt', ambil('2026-08-03', '2026-08-06'), '102');
// Selasa 15 Des: request mundur 8 Agt (Sabtu, cadangan 0) -> cadangan terdekat yg masih urut
// 6 Agt cadangan 112-114, 7 Agt (Jumat) 115-117, Sabtu/Minggu 0 -> pakai cadangan terdekat (7 Agt)
cek('15 Des mundur 8 Agt (Sabtu) pakai cadangan terdekat', ambil('2026-08-08', '2026-12-15'), '115');
cek('mundur 5 Agt 3x', ambil('2026-08-05', '2026-12-15') . ',' . ambil('2026-08-05', '2026-12-15') . ',' . ambil('2026-08-05', '2026-12-15'), '108,109,110');
// cadangan 5 Agt habis -> pakai sisa cadangan 4 Agt yang masih di antara 105 dan 111
cek('mundur 5 Agt ke-4 pakai sisa cadangan 4 Agt', ambil('2026-08-05', '2026-12-15'), '106');
// 4 Agt: harus di antara 102 (3 Agt) dan 106 (5 Agt) -> 103
cek('mundur 4 Agt lagi', ambil('2026-08-04', '2026-12-15'), '103');
cek('mundur 4 Agt lagi', ambil('2026-08-04', '2026-12-15'), '104');
// sekarang tidak ada nomor kosong di antara 104 dan 106 -> sisipan
cek('mundur 4 Agt -> sisipan', ambil('2026-08-04', '2026-12-15'), '105.1');
cek('mundur 4 Agt -> sisipan ke-2', ambil('2026-08-04', '2026-12-15'), '105.2');
cek('hari ini 15 Des', ambil('2026-12-15', '2026-12-15') > '0', true);

// Urutan nomor harus konsisten dengan tanggal untuk semua nomor terpakai
$rows = db()->query("SELECT tanggal, nomor_urut, sisipan FROM slot_nomor WHERE status='terpakai' ORDER BY nomor_urut, sisipan")->fetchAll();
$urut = true; $prev = '';
foreach ($rows as $r) { if ($r['tanggal'] < $prev) $urut = false; $prev = $r['tanggal']; }
cek('nomor terpakai urut sesuai tanggal', $urut, true);

// tanggal masa depan ditolak
try { ambil('2026-12-20', '2026-12-15'); cek('tolak tanggal depan', false, true); }
catch (PenomoranException $e) { cek('tolak tanggal depan', true, true); }

// lepas nomor -> kembali jadi cadangan dan dipakai ulang
$id = db()->query("SELECT id FROM slot_nomor WHERE nomor_urut=102 AND tahun=2026")->fetchColumn();
lepas_nomor((int)$id);
cek('nomor dibatalkan dipakai ulang', ambil('2026-08-03', '2026-12-15'), '102');

// sisipan ke-3 s.d. ke-10 tetap berurutan secara angka
for ($i = 3; $i <= 10; $i++) $last = ambil('2026-08-04', '2026-12-15');
cek('sisipan ke-10', $last, '105.10');

// kode jenis surat resmi terpasang
cek('jumlah kode aktif', (int) db()->query('SELECT COUNT(*) FROM jenis_surat WHERE aktif=1')->fetchColumn(), 42);
cek('kode AK.IIa ada', db()->query("SELECT nama FROM jenis_surat WHERE kode='AK.IIa'")->fetchColumn() !== false, true);
cek('format nomor kode akademik', format_nomor(5985, '1', 'AK.Vf', 2026), '5985.1/071073/FT/AK.Vf/2026');

// format
cek('format nomor', format_nomor(5979, '', 'KL', 2026), '5979/071073/FT/KL/2026');

// pergantian tahun: request Jan 2027 untuk Des 2026
$sebelum = nomor_berikutnya(2026);
ambil('2026-12-30', '2027-01-04');
// 1 Jan 2027 (Jumat) dicadangkan 1-3, 2-3 Jan akhir pekan 0 -> 4 Jan dapat 4
cek('tahun 2027 mulai dari awal', ambil('2027-01-04', '2027-01-04'), '4');
cek('mundur 1 Jan 2027', ambil('2027-01-01', '2027-01-04'), '1');

unlink($tmp);
echo $gagal ? "\n$gagal pengujian GAGAL\n" : "\nSemua pengujian lulus\n";
exit($gagal ? 1 : 0);
