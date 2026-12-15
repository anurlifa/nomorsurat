<?php
require __DIR__ . '/../../src/bootstrap.php';
wajib_admin();
$pdo = db();
$galat = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    $id = (int) ($_POST['id'] ?? 0);
    $kode = strtoupper(trim($_POST['kode'] ?? ''));
    $nama = trim($_POST['nama'] ?? '');
    $ket = trim($_POST['keterangan'] ?? '');
    $aktif = isset($_POST['aktif']) ? 1 : 0;
    if (!preg_match('/^[A-Z0-9.\-]{1,15}$/', $kode) || $nama === '') {
        $galat = 'Kode (huruf/angka, tanpa spasi & garis miring) dan nama wajib diisi.';
    } else {
        try {
            if ($id) {
                $pdo->prepare('UPDATE jenis_surat SET kode=?, nama=?, keterangan=?, aktif=? WHERE id=?')->execute([$kode, $nama, $ket, $aktif, $id]);
            } else {
                $pdo->prepare('INSERT INTO jenis_surat (kode, nama, keterangan, aktif) VALUES (?,?,?,?)')->execute([$kode, $nama, $ket, $aktif]);
            }
            catat_log('jenis_surat', null, "$kode - $nama");
            flash('Jenis surat disimpan.');
            redirect('jenis.php');
        } catch (PDOException $ex) {
            $galat = 'Kode ' . $kode . ' sudah digunakan.';
        }
    }
}

$edit = null;
if (isset($_GET['edit'])) {
    $st = $pdo->prepare('SELECT * FROM jenis_surat WHERE id = ?'); $st->execute([(int) $_GET['edit']]);
    $edit = $st->fetch() ?: null;
}
$daftar = $pdo->query('SELECT j.*, (SELECT COUNT(*) FROM surat s WHERE s.jenis_id = j.id) AS dipakai FROM jenis_surat j ORDER BY kode')->fetchAll();

layout_atas('Jenis Surat', true);
?>
<h1>Jenis Surat &amp; Kode</h1>
<p class="muted">Kode jenis surat menjadi bagian ke-4 nomor surat, mis. <code>5979/071073/FT/<b>KL</b>/2026</code>. Jenis yang dinonaktifkan tidak muncul di formulir permohonan. Mengubah kode tidak mengubah nomor surat yang sudah terbit.</p>
<div class="card">
  <h2><?= $edit ? 'Ubah jenis surat' : 'Tambah jenis surat' ?></h2>
  <?php if ($galat): ?><div class="alert alert-galat"><?= e($galat) ?></div><?php endif; ?>
  <form method="post" class="inline-form">
    <?= csrf_field() ?>
    <input type="hidden" name="id" value="<?= (int) ($edit['id'] ?? 0) ?>">
    <label>Kode <input name="kode" required maxlength="15" value="<?= e($edit['kode'] ?? '') ?>" style="width:7em;text-transform:uppercase"></label>
    <label>Nama <input name="nama" required value="<?= e($edit['nama'] ?? '') ?>"></label>
    <label>Keterangan / contoh penggunaan <input name="keterangan" value="<?= e($edit['keterangan'] ?? '') ?>" style="min-width:18em"></label>
    <label class="cek"><input type="checkbox" name="aktif" <?= ($edit['aktif'] ?? 1) ? 'checked' : '' ?>> Aktif</label>
    <button class="btn btn-utama">Simpan</button>
    <?php if ($edit): ?><a href="jenis.php">batal</a><?php endif; ?>
  </form>
</div>
<div class="card">
  <table class="tabel">
    <tr><th>Kode</th><th>Nama</th><th>Keterangan</th><th>Status</th><th>Dipakai</th><th></th></tr>
    <?php foreach ($daftar as $j): ?>
    <tr><td><b><?= e($j['kode']) ?></b></td><td><?= e($j['nama']) ?></td><td><?= e($j['keterangan']) ?></td><td><?= $j['aktif'] ? 'Aktif' : '<span class="muted">Nonaktif</span>' ?></td><td><?= (int) $j['dipakai'] ?></td>
      <td><a class="btn btn-kecil" href="?edit=<?= (int) $j['id'] ?>">Ubah</a></td></tr>
    <?php endforeach; ?>
  </table>
</div>
<?php layout_bawah();
