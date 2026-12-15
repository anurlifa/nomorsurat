<?php
require __DIR__ . '/../../src/bootstrap.php';
wajib_login();
$pdo = db();

$tahun = (int) ($_GET['tahun'] ?? date('Y'));
$bulan = (int) ($_GET['bulan'] ?? date('n'));
if ($bulan < 1 || $bulan > 12) $bulan = (int) date('n');

// Pastikan hari-hari yang sudah lewat sudah memiliki nomor cadangan.
if ($tahun <= (int) date('Y')) {
    transaksi(fn() => tutup_hari_lewat($tahun));
}

$st = $pdo->prepare("SELECT n.*, s.keperluan, s.nomor_surat, s.id AS sid FROM slot_nomor n LEFT JOIN surat s ON s.id = n.surat_id
    WHERE n.tahun = ? AND substr(n.tanggal,1,7) = ? ORDER BY n.nomor_urut, CAST(n.sisipan AS INTEGER)");
$st->execute([$tahun, sprintf('%04d-%02d', $tahun, $bulan)]);
$perHari = [];
foreach ($st->fetchAll() as $r) $perHari[$r['tanggal']][] = $r;
ksort($perHari);
$cad = 0; $pakai = 0;
foreach ($perHari as $l) foreach ($l as $r) $r['status'] === 'cadangan' ? $cad++ : $pakai++;

layout_atas('Peta Nomor', true);
?>
<h1>Peta Nomor — <?= NAMA_BULAN[$bulan] . ' ' . $tahun ?></h1>
<form class="card inline-form" method="get">
  <label>Bulan <select name="bulan"><?php foreach (NAMA_BULAN as $i => $b): ?><option value="<?= $i ?>" <?= $i === $bulan ? 'selected' : '' ?>><?= $b ?></option><?php endforeach; ?></select></label>
  <label>Tahun <input type="number" name="tahun" value="<?= $tahun ?>" min="2000" max="2100" style="width:7em"></label>
  <button class="btn">Tampilkan</button>
  <span class="muted">Terpakai: <b><?= $pakai ?></b> · Cadangan kosong: <b><?= $cad ?></b></span>
</form>
<p class="legenda"><span class="chip chip-terpakai">terpakai</span> <span class="chip chip-cadangan">cadangan (kosong)</span> — Nomor cadangan dipakai otomatis untuk permohonan bertanggal mundur.</p>
<div class="card">
  <?php if (!$perHari): ?><p class="muted">Belum ada nomor pada bulan ini.</p><?php endif; ?>
  <?php foreach ($perHari as $tgl => $list): ?>
  <div class="peta-hari">
    <div class="peta-tgl"><?= tgl_indo($tgl) ?><br><small class="muted"><?= ['', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'][(int) date('N', strtotime($tgl))] ?></small></div>
    <div class="peta-nomor">
      <?php foreach ($list as $r): $no = $r['nomor_urut'] . ($r['sisipan'] ? '.' . $r['sisipan'] : ''); ?>
        <?php if ($r['status'] === 'terpakai' && $r['sid']): ?>
          <a class="chip chip-terpakai" href="permohonan.php?id=<?= (int) $r['sid'] ?>" title="<?= e($r['nomor_surat'] . ' — ' . $r['keperluan']) ?>"><?= e($no) ?></a>
        <?php else: ?>
          <span class="chip chip-<?= e($r['status']) ?>"><?= e($no) ?></span>
        <?php endif; ?>
      <?php endforeach; ?>
    </div>
  </div>
  <?php endforeach; ?>
</div>
<?php layout_bawah();
