<?php
require __DIR__ . '/../../src/bootstrap.php';
wajib_login();
$pdo = db();

$tahun = (int) ($_GET['tahun'] ?? date('Y'));
$bulan = (int) ($_GET['bulan'] ?? 0);
$prodi = $_GET['prodi'] ?? '';
$jenis = (int) ($_GET['jenis'] ?? 0);

$sql = "SELECT s.*, j.kode AS kode_jenis, j.nama AS nama_jenis, n.nomor_urut, n.sisipan
        FROM surat s JOIN jenis_surat j ON j.id = s.jenis_id JOIN slot_nomor n ON n.id = s.slot_id
        WHERE s.status = 'disetujui' AND n.tahun = ?";
$p = [$tahun];
if ($bulan) { $sql .= " AND CAST(strftime('%m', s.tanggal_surat) AS INTEGER) = ?"; $p[] = $bulan; }
if (in_array($prodi, DAFTAR_PRODI, true)) { $sql .= ' AND s.prodi = ?'; $p[] = $prodi; }
if ($jenis) { $sql .= ' AND s.jenis_id = ?'; $p[] = $jenis; }
$sql .= ' ORDER BY n.nomor_urut, CAST(n.sisipan AS INTEGER)';
$st = $pdo->prepare($sql); $st->execute($p);
$rows = $st->fetchAll();

if (isset($_GET['csv'])) {
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="buku-agenda-surat-keluar-' . $tahun . ($bulan ? '-' . $bulan : '') . '.csv"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // BOM agar terbaca benar di Excel
    fputcsv($out, ['No. Urut', 'Nomor Surat', 'Tanggal Surat', 'Jenis', 'Keperluan/Perihal', 'Ditujukan Kepada', 'Atas Nama', 'Prodi', 'Pemohon', 'Status Pemohon', 'Sumber', 'Diterbitkan'], ';');
    foreach ($rows as $r) {
        fputcsv($out, [$r['nomor_urut'] . ($r['sisipan'] ? '.' . $r['sisipan'] : ''), $r['nomor_surat'], $r['tanggal_surat'], $r['kode_jenis'] . ' - ' . $r['nama_jenis'], $r['keperluan'], $r['tujuan'], $r['atas_nama'], $r['prodi'], $r['nama_pemohon'], $r['status_pemohon'], $r['sumber'], $r['diproses_at']], ';');
    }
    exit;
}

$tahunAda = $pdo->query('SELECT DISTINCT tahun FROM slot_nomor ORDER BY tahun DESC')->fetchAll(PDO::FETCH_COLUMN);
if (!in_array($tahun, $tahunAda)) $tahunAda[] = $tahun;

layout_atas('Buku Agenda', true);
?>
<h1>Buku Agenda Surat Keluar</h1>
<form class="card inline-form" method="get">
  <label>Tahun <select name="tahun"><?php foreach ($tahunAda as $t): ?><option <?= $t == $tahun ? 'selected' : '' ?>><?= (int) $t ?></option><?php endforeach; ?></select></label>
  <label>Bulan <select name="bulan"><option value="0">Semua</option><?php foreach (NAMA_BULAN as $i => $b): ?><option value="<?= $i ?>" <?= $i === $bulan ? 'selected' : '' ?>><?= $b ?></option><?php endforeach; ?></select></label>
  <label>Prodi <select name="prodi"><option value="">Semua</option><?php foreach (DAFTAR_PRODI as $pr): ?><option <?= $pr === $prodi ? 'selected' : '' ?>><?= e($pr) ?></option><?php endforeach; ?></select></label>
  <label>Jenis <select name="jenis"><option value="0">Semua</option><?php foreach (daftar_jenis(false) as $j): ?><option value="<?= (int) $j['id'] ?>" <?= (int) $j['id'] === $jenis ? 'selected' : '' ?>><?= e($j['kode']) ?></option><?php endforeach; ?></select></label>
  <button class="btn">Tampilkan</button>
  <button class="btn" name="csv" value="1">⬇ Unduh CSV (Excel)</button>
</form>
<div class="card">
  <p class="muted"><?= count($rows) ?> surat</p>
  <table class="tabel">
    <tr><th>Nomor surat</th><th>Tanggal</th><th>Keperluan</th><th>Ditujukan kepada</th><th>Atas nama</th><th>Prodi</th><th>Pemohon</th></tr>
    <?php foreach ($rows as $r): ?>
    <tr>
      <td><a href="permohonan.php?id=<?= (int) $r['id'] ?>"><b><?= e($r['nomor_surat']) ?></b></a></td>
      <td><?= tgl_indo($r['tanggal_surat']) ?></td>
      <td><?= e($r['keperluan']) ?></td>
      <td><?= e($r['tujuan']) ?></td>
      <td><?= e($r['atas_nama']) ?></td>
      <td><?= e($r['prodi']) ?></td>
      <td><?= e($r['nama_pemohon']) ?></td>
    </tr>
    <?php endforeach; ?>
  </table>
</div>
<?php layout_bawah();
