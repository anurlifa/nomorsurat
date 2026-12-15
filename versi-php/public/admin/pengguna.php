<?php
require __DIR__ . '/../../src/bootstrap.php';
$saya = wajib_admin();
$pdo = db();
$galat = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    $aksi = $_POST['aksi'] ?? '';
    if ($aksi === 'tambah') {
        $un = trim($_POST['username'] ?? ''); $nama = trim($_POST['nama'] ?? '');
        $peran = $_POST['peran'] ?? ''; $pw = $_POST['password'] ?? '';
        if (!preg_match('/^[a-zA-Z0-9._]{3,30}$/', $un) || $nama === '' || !in_array($peran, ['admin', 'dekan'], true) || strlen($pw) < 8) {
            $galat = 'Username 3–30 karakter (huruf/angka/titik/garis bawah), nama wajib, password minimal 8 karakter.';
        } else {
            try {
                $pdo->prepare('INSERT INTO pengguna (username, password_hash, nama, peran) VALUES (?,?,?,?)')->execute([$un, password_hash($pw, PASSWORD_DEFAULT), $nama, $peran]);
                catat_log('tambah_pengguna', null, $un);
                flash('Pengguna ditambahkan.'); redirect('pengguna.php');
            } catch (PDOException $ex) { $galat = 'Username sudah dipakai.'; }
        }
    } elseif ($aksi === 'reset') {
        $id = (int) $_POST['id']; $pw = $_POST['password'] ?? '';
        if (strlen($pw) < 8) { $galat = 'Password minimal 8 karakter.'; }
        else {
            $pdo->prepare('UPDATE pengguna SET password_hash = ? WHERE id = ?')->execute([password_hash($pw, PASSWORD_DEFAULT), $id]);
            catat_log('reset_password', null, (string) $id);
            flash('Password diperbarui.'); redirect('pengguna.php');
        }
    } elseif ($aksi === 'hapus') {
        $id = (int) $_POST['id'];
        if ($id === $saya['id']) { $galat = 'Tidak dapat menghapus akun sendiri.'; }
        else {
            $pdo->prepare('DELETE FROM pengguna WHERE id = ?')->execute([$id]);
            $pdo->prepare('UPDATE surat SET diproses_oleh = NULL WHERE diproses_oleh = ?')->execute([$id]);
            catat_log('hapus_pengguna', null, (string) $id);
            flash('Pengguna dihapus.'); redirect('pengguna.php');
        }
    }
}
$daftar = $pdo->query('SELECT * FROM pengguna ORDER BY peran, nama')->fetchAll();

layout_atas('Pengguna', true);
?>
<h1>Pengguna (Admin &amp; Dekan)</h1>
<p class="muted">Admin: mengelola semua menu. Dekan: memeriksa, menyetujui, mengubah, menolak permohonan dan membuat nomor langsung.</p>
<?php if ($galat): ?><div class="alert alert-galat"><?= e($galat) ?></div><?php endif; ?>
<div class="card">
  <h2>Tambah pengguna</h2>
  <form method="post" class="inline-form">
    <?= csrf_field() ?><input type="hidden" name="aksi" value="tambah">
    <label>Username <input name="username" required></label>
    <label>Nama lengkap <input name="nama" required></label>
    <label>Peran <select name="peran"><option value="admin">Admin</option><option value="dekan">Dekan</option></select></label>
    <label>Password <input type="password" name="password" required minlength="8"></label>
    <button class="btn btn-utama">Tambah</button>
  </form>
</div>
<div class="card">
  <table class="tabel">
    <tr><th>Username</th><th>Nama</th><th>Peran</th><th>Atur ulang password</th><th></th></tr>
    <?php foreach ($daftar as $p): ?>
    <tr><td><?= e($p['username']) ?></td><td><?= e($p['nama']) ?></td><td><?= e(ucfirst($p['peran'])) ?></td>
      <td><form method="post" class="inline-form"><?= csrf_field() ?><input type="hidden" name="aksi" value="reset"><input type="hidden" name="id" value="<?= (int) $p['id'] ?>"><input type="password" name="password" placeholder="password baru" minlength="8" required><button class="btn btn-kecil">Simpan</button></form></td>
      <td><?php if ((int) $p['id'] !== $saya['id']): ?><form method="post" onsubmit="return confirm('Hapus pengguna ini?')"><?= csrf_field() ?><input type="hidden" name="aksi" value="hapus"><input type="hidden" name="id" value="<?= (int) $p['id'] ?>"><button class="btn btn-kecil btn-bahaya">Hapus</button></form><?php endif; ?></td></tr>
    <?php endforeach; ?>
  </table>
</div>
<?php layout_bawah();
