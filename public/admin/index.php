<?php
require __DIR__ . '/../../src/bootstrap.php';
$u = wajib_login();
$pdo = db();
$tahun = (int) date('Y');

$menunggu = $pdo->query("SELECT s.*, j.kode AS kode_jenis FROM surat s JOIN jenis_surat j ON j.id=s.jenis_id WHERE s.status='menunggu' ORDER BY s.dibuat_at")->fetchAll();
$st = $pdo->prepare("SELECT COUNT(*) FROM slot_nomor WHERE tahun=? AND status='terpakai'"); $st->execute([$tahun]); $terpakai = (int) $st->fetchColumn();
$st = $pdo->prepare("SELECT COUNT(*) FROM slot_nomor WHERE tahun=? AND status='cadangan'"); $st->execute([$tahun]); $cadangan = (int) $st->fetchColumn();
$st = $pdo->prepare("SELECT MAX(nomor_urut) FROM slot_nomor WHERE tahun=?"); $st->execute([$tahun]); $terakhir = $st->fetchColumn();
$terbaru = $pdo->query("SELECT s.*, j.kode AS kode_jenis FROM surat s JOIN jenis_surat j ON j.id=s.jenis_id WHERE s.status='disetujui' ORDER BY s.diproses_at DESC LIMIT 8")->fetchAll();

layout_atas('Dasbor', true);
?>
<h1>Dasbor</h1>
<?php if (!tahun_sudah_dipakai($tahun) && $u['peran'] === 'admin'): ?>
<div class="alert alert-info">Belum ada nomor yang diterbitkan pada tahun <?= $tahun ?>. Periksa <a href="pengaturan.php">tanggal mulai &amp; nomor awal</a> penomoran tahun ini sebelum menerbitkan nomor pertama
(saat ini mulai <b><?= tgl_indo(mulai_tahun($tahun)) ?></b> dari nomor <b><?= nomor_awal_tahun($tahun) ?></b>).</div>
<?php endif; ?>
<div class="stat-grid">
  <div class="stat"><span><?= count($menunggu) ?></span>Permohonan menunggu</div>
  <div class="stat"><span><?= $terpakai ?></span>Nomor terpakai <?= $tahun ?></div>
  <div class="stat"><span><?= $cadangan ?></span>Nomor cadangan tersedia</div>
  <div class="stat"><span><?= $terakhir ?: '-' ?></span>Nomor urut terakhir</div>
</div>

<div class="card">
  <div class="baris-judul"><h2>Permohonan menunggu</h2><a class="btn" href="buat.php">+ Buat nomor langsung</a></div>
  <?php if (!$menunggu): ?><p class="muted">Tidak ada permohonan yang menunggu.</p><?php else: ?>
  <table class="tabel">
    <tr><th>Diajukan</th><th>Pemohon</th><th>Prodi</th><th>Tgl surat</th><th>Jenis</th><th>Keperluan</th><th></th></tr>
    <?php foreach ($menunggu as $s): ?>
    <tr>
      <td><?= e($s['dibuat_at']) ?></td>
      <td><?= e($s['nama_pemohon']) ?><br><small class="muted"><?= e($s['status_pemohon']) ?></small></td>
      <td><?= e($s['prodi']) ?></td>
      <td><?= tgl_indo($s['tanggal_surat']) ?><?= $s['tanggal_surat'] > hari_ini() ? '<br><small class="badge badge-menunggu">akan datang</small>' : '' ?></td>
      <td><?= e($s['kode_jenis']) ?></td>
      <td><?= e(mb_strimwidth($s['keperluan'], 0, 70, '…')) ?></td>
      <td><a class="btn btn-kecil btn-utama" href="permohonan.php?id=<?= (int) $s['id'] ?>">Periksa</a></td>
    </tr>
    <?php endforeach; ?>
  </table>
  <?php endif; ?>
</div>

<div class="card">
  <h2>Nomor terbit terakhir</h2>
  <?php if (!$terbaru): ?><p class="muted">Belum ada.</p><?php else: ?>
  <table class="tabel">
    <tr><th>Nomor surat</th><th>Tgl surat</th><th>Keperluan</th><th>Pemohon</th></tr>
    <?php foreach ($terbaru as $s): ?>
    <tr><td><a href="permohonan.php?id=<?= (int) $s['id'] ?>"><b><?= e($s['nomor_surat']) ?></b></a></td><td><?= tgl_indo($s['tanggal_surat']) ?></td><td><?= e(mb_strimwidth($s['keperluan'], 0, 70, '…')) ?></td><td><?= e($s['nama_pemohon']) ?></td></tr>
    <?php endforeach; ?>
  </table>
  <?php endif; ?>
</div>
<?php layout_bawah();
