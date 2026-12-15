<?php
require __DIR__ . '/../../src/bootstrap.php';
$u = wajib_login();
$galat = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    $st = db()->prepare('SELECT password_hash FROM pengguna WHERE id = ?'); $st->execute([$u['id']]);
    if (!password_verify($_POST['lama'] ?? '', (string) $st->fetchColumn())) $galat = 'Password lama salah.';
    elseif (strlen($_POST['baru'] ?? '') < 8) $galat = 'Password baru minimal 8 karakter.';
    elseif (($_POST['baru'] ?? '') !== ($_POST['ulang'] ?? '')) $galat = 'Konfirmasi password tidak sama.';
    else {
        db()->prepare('UPDATE pengguna SET password_hash = ? WHERE id = ?')->execute([password_hash($_POST['baru'], PASSWORD_DEFAULT), $u['id']]);
        catat_log('ganti_password');
        flash('Password berhasil diganti.'); redirect('index.php');
    }
}
layout_atas('Akun Saya', true);
?>
<div class="card kecil">
  <h1>Ganti Password</h1>
  <?php if ($galat): ?><div class="alert alert-galat"><?= e($galat) ?></div><?php endif; ?>
  <form method="post"><?= csrf_field() ?>
    <label>Password lama <input type="password" name="lama" required></label>
    <label>Password baru <input type="password" name="baru" required minlength="8"></label>
    <label>Ulangi password baru <input type="password" name="ulang" required minlength="8"></label>
    <div class="aksi"><button class="btn btn-utama">Simpan</button></div>
  </form>
</div>
<?php layout_bawah();
