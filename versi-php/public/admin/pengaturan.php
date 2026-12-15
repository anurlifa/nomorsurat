<?php
require __DIR__ . '/../../src/bootstrap.php';
wajib_admin();
$galat = [];
$tahunIni = (int) date('Y');
$daftarTahun = [$tahunIni, $tahunIni + 1];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    $ku = trim($_POST['kode_universitas'] ?? '');
    $kf = strtoupper(trim($_POST['kode_fakultas'] ?? ''));
    $ch = (int) ($_POST['cadangan_hari_kerja'] ?? -1);
    $cs = (int) ($_POST['cadangan_sabtu'] ?? -1);
    $cm = (int) ($_POST['cadangan_minggu'] ?? -1);
    if (!preg_match('#^[^/\s]{1,20}$#', $ku) || !preg_match('#^[^/\s]{1,20}$#', $kf)) $galat[] = 'Kode universitas/fakultas wajib diisi tanpa spasi dan garis miring.';
    if (min($ch, $cs, $cm) < 0 || max($ch, $cs, $cm) > 50) $galat[] = 'Jumlah cadangan harus 0–50.';
    foreach ($daftarTahun as $t) {
        if (tahun_sudah_dipakai($t)) continue;
        $m = $_POST["mulai_$t"] ?? ''; $n = (int) ($_POST["nomor_awal_$t"] ?? 0);
        if (!valid_tanggal($m) || substr($m, 0, 4) !== (string) $t) $galat[] = "Tanggal mulai tahun $t harus berada di tahun $t.";
        if ($n < 1) $galat[] = "Nomor awal tahun $t minimal 1.";
    }
    if (!$galat) {
        set_pengaturan('kode_universitas', $ku);
        set_pengaturan('kode_fakultas', $kf);
        set_pengaturan('cadangan_hari_kerja', (string) $ch);
        set_pengaturan('cadangan_sabtu', (string) $cs);
        set_pengaturan('cadangan_minggu', (string) $cm);
        set_pengaturan('izinkan_sisipan', isset($_POST['izinkan_sisipan']) ? '1' : '0');
        foreach ($daftarTahun as $t) {
            if (tahun_sudah_dipakai($t)) continue;
            set_pengaturan("mulai_$t", $_POST["mulai_$t"]);
            set_pengaturan("nomor_awal_$t", (string) (int) $_POST["nomor_awal_$t"]);
            set_pengaturan("ditutup_$t", tambah_hari($_POST["mulai_$t"], -1));
        }
        catat_log('pengaturan');
        flash('Pengaturan disimpan.');
        redirect('pengaturan.php');
    }
}

$v = fn($k) => e($_POST[$k] ?? pengaturan($k));
layout_atas('Pengaturan', true);
?>
<h1>Pengaturan Penomoran</h1>
<?php if ($galat): ?><div class="alert alert-galat"><?= implode('<br>', array_map('e', $galat)) ?></div><?php endif; ?>
<form method="post">
<?= csrf_field() ?>
<div class="card">
  <h2>Format nomor</h2>
  <div class="grid2">
    <label>Kode universitas <input name="kode_universitas" value="<?= $v('kode_universitas') ?>" required></label>
    <label>Kode fakultas <input name="kode_fakultas" value="<?= $v('kode_fakultas') ?>" required></label>
  </div>
  <p class="muted">Hasil: <code>5979/<?= $v('kode_universitas') ?>/<?= $v('kode_fakultas') ?>/KL/<?= $tahunIni ?></code></p>
</div>

<div class="card">
  <h2>Nomor cadangan (spare) per hari</h2>
  <p class="muted">Setiap hari yang sudah lewat otomatis disimpankan sejumlah nomor kosong — baik ada permohonan maupun tidak — untuk melayani permohonan bertanggal mundur.
  Perubahan berlaku untuk hari-hari yang belum ditutup.</p>
  <div class="grid2">
    <label>Cadangan per hari kerja (Senin–Jumat) <input type="number" min="0" max="50" name="cadangan_hari_kerja" value="<?= $v('cadangan_hari_kerja') ?>"></label>
    <label>Cadangan hari Sabtu <input type="number" min="0" max="50" name="cadangan_sabtu" value="<?= e($_POST['cadangan_sabtu'] ?? pengaturan('cadangan_sabtu', pengaturan('cadangan_hari_kerja'))) ?>"></label>
    <label>Cadangan hari Minggu <input type="number" min="0" max="50" name="cadangan_minggu" value="<?= e($_POST['cadangan_minggu'] ?? pengaturan('cadangan_minggu', '0')) ?>"></label>
  </div>
  <label class="cek"><input type="checkbox" name="izinkan_sisipan" <?= pengaturan('izinkan_sisipan') === '1' ? 'checked' : '' ?>>
    Bila cadangan pada tanggal tsb habis, buat nomor sisipan (mis. <code>104.1</code>, <code>104.2</code>) agar urutan tetap sesuai tanggal</label>
</div>

<div class="card">
  <h2>Awal penomoran per tahun</h2>
  <p class="muted">Nomor urut dimulai ulang tiap tahun. Bila aplikasi mulai dipakai di tengah tahun, isi tanggal mulai dan nomor awal (lanjutan dari nomor manual terakhir + 1).
  Setelah nomor pertama tahun tsb terbit, isian ini dikunci.</p>
  <table class="tabel">
    <tr><th>Tahun</th><th>Tanggal mulai</th><th>Nomor awal</th><th></th></tr>
    <?php foreach ($daftarTahun as $t): $kunci = tahun_sudah_dipakai($t); ?>
    <tr>
      <td><b><?= $t ?></b></td>
      <td><input type="date" name="mulai_<?= $t ?>" value="<?= e($_POST["mulai_$t"] ?? mulai_tahun($t)) ?>" <?= $kunci ? 'disabled' : '' ?>></td>
      <td><input type="number" min="1" name="nomor_awal_<?= $t ?>" value="<?= e($_POST["nomor_awal_$t"] ?? (string) nomor_awal_tahun($t)) ?>" <?= $kunci ? 'disabled' : '' ?>></td>
      <td><?= $kunci ? '<span class="muted">terkunci (sudah ada nomor)</span>' : '' ?></td>
    </tr>
    <?php endforeach; ?>
  </table>
</div>
<div class="aksi"><button class="btn btn-utama">Simpan Pengaturan</button></div>
</form>
<?php layout_bawah();
