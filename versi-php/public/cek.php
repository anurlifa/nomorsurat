<?php
require __DIR__ . '/../src/bootstrap.php';

$kode = strtoupper(trim($_GET['kode'] ?? ''));
$s = null;
if ($kode !== '') {
    $st = db()->prepare('SELECT s.*, j.kode AS kode_jenis, j.nama AS nama_jenis FROM surat s JOIN jenis_surat j ON j.id = s.jenis_id WHERE s.kode_lacak = ?');
    $st->execute([$kode]);
    $s = $st->fetch();
}

layout_atas('Cek Status Permohonan');
?>
<h1>Cek Status Permohonan</h1>

<?php if (isset($_GET['baru']) && $s): ?>
<div class="alert alert-sukses">
  Permohonan terkirim. Kode lacak Anda: <b class="kode"><?= e($s['kode_lacak']) ?></b><br>
  Simpan kode ini untuk mengecek status &amp; nomor surat.
</div>
<?php endif; ?>

<form method="get" class="card inline-form">
  <label>Kode lacak
    <input name="kode" value="<?= e($kode) ?>" required maxlength="12" placeholder="mis. K7Q2MZ8A" style="text-transform:uppercase">
  </label>
  <button class="btn btn-utama">Cek</button>
</form>

<?php if ($kode !== '' && !$s): ?>
  <div class="alert alert-galat">Kode lacak tidak ditemukan.</div>
<?php elseif ($s): ?>
<div class="card">
  <div class="baris-judul"><h2>Permohonan <?= e($s['kode_lacak']) ?></h2><?= label_status($s['status']) ?></div>
  <?php if ($s['status'] === 'disetujui'): ?>
    <div class="nomor-besar"><?= e($s['nomor_surat']) ?></div>
  <?php elseif ($s['status'] === 'menunggu'): ?>
    <p class="muted">Permohonan sedang diperiksa oleh admin/dekan.</p>
  <?php endif; ?>
  <?php if ($s['catatan_admin']): ?><div class="alert alert-info"><b>Catatan admin:</b> <?= nl2br(e($s['catatan_admin'])) ?></div><?php endif; ?>
  <dl class="detail">
    <dt>Nama pemohon</dt><dd><?= e($s['nama_pemohon']) ?> (<?= e($s['status_pemohon']) ?>)</dd>
    <dt>Program studi</dt><dd><?= e($s['prodi']) ?></dd>
    <dt>Tanggal surat</dt><dd><?= tgl_indo($s['tanggal_surat']) ?></dd>
    <dt>Jenis surat</dt><dd><?= e($s['kode_jenis'] . ' — ' . $s['nama_jenis']) ?></dd>
    <dt>Keperluan</dt><dd><?= nl2br(e($s['keperluan'])) ?></dd>
    <dt>Ditujukan kepada</dt><dd><?= e($s['tujuan']) ?></dd>
    <?php if ($s['atas_nama']): ?><dt>Atas nama</dt><dd><?= e($s['atas_nama']) ?></dd><?php endif; ?>
    <dt>Diajukan</dt><dd><?= e($s['dibuat_at']) ?></dd>
  </dl>
</div>
<?php endif; ?>
<?php layout_bawah();
