<?php
require __DIR__ . '/../src/bootstrap.php';

$d = [];
$galat = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    [$d, $galat] = ambil_isian_surat();
    if (!$galat) {
        $kode = kode_lacak_baru();
        db()->prepare("INSERT INTO surat (kode_lacak, sumber, nama_pemohon, status_pemohon, kontak, prodi, tanggal_surat, jenis_id, keperluan, tujuan, atas_nama, status, dibuat_at)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?,'menunggu',sekarang())")
            ->execute([$kode, 'permohonan', $d['nama_pemohon'], $d['status_pemohon'], $d['kontak'], $d['prodi'], $d['tanggal_surat'], $d['jenis_id'], $d['keperluan'], $d['tujuan'], $d['atas_nama']]);
        catat_log('permohonan_baru', (int) db()->lastInsertId(), $d['nama_pemohon']);
        $_SESSION['kode_terakhir'] = $kode;
        redirect('cek.php?kode=' . urlencode($kode) . '&baru=1');
    }
}

layout_atas('Ajukan Nomor Surat');
?>
<section class="hero">
  <h1>Permohonan Nomor Surat Keluar</h1>
  <p>Untuk mahasiswa, dosen, dan tendik Fakultas Teknik. Isi formulir di bawah; permohonan akan diperiksa oleh admin/dekan sebelum nomor diterbitkan.
  Simpan <b>kode lacak</b> yang muncul setelah mengirim untuk memantau status dan melihat nomor surat Anda.</p>
</section>

<div class="card">
  <?php if ($galat): ?><div class="alert alert-galat"><?= implode('<br>', array_map('e', $galat)) ?></div><?php endif; ?>
  <form method="post">
    <?= csrf_field() ?>
    <?php form_isian_surat($d); ?>
    <div class="aksi"><button class="btn btn-utama">Kirim Permohonan</button></div>
  </form>
</div>

<p class="muted center">Format nomor: <code>nomorUrut/<?= e(pengaturan('kode_universitas')) ?>/<?= e(pengaturan('kode_fakultas')) ?>/jenisSurat/tahun</code></p>
<?php layout_bawah();
