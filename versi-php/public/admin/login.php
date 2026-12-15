<?php
require __DIR__ . '/../../src/bootstrap.php';

$galat = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    $st = db()->prepare('SELECT * FROM pengguna WHERE username = ?');
    $st->execute([trim($_POST['username'] ?? '')]);
    $u = $st->fetch();
    if ($u && password_verify($_POST['password'] ?? '', $u['password_hash'])) {
        session_regenerate_id(true);
        $_SESSION['pengguna'] = ['id' => (int) $u['id'], 'username' => $u['username'], 'nama' => $u['nama'], 'peran' => $u['peran']];
        catat_log('login');
        redirect('index.php');
    }
    $galat = 'Username atau password salah.';
}
layout_atas('Masuk', true);
?>
<div class="card kecil">
  <h1>Masuk Admin / Dekan</h1>
  <?php if ($galat): ?><div class="alert alert-galat"><?= e($galat) ?></div><?php endif; ?>
  <form method="post">
    <?= csrf_field() ?>
    <label>Username <input name="username" required autofocus></label>
    <label>Password <input type="password" name="password" required></label>
    <div class="aksi"><button class="btn btn-utama">Masuk</button> <a href="../">← Halaman pemohon</a></div>
  </form>
</div>
<?php layout_bawah();
