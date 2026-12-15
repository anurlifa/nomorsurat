<?php
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/penomoran.php';
app_config();

const DAFTAR_PRODI = ['Teknik Informatika', 'Teknik Industri'];
const DAFTAR_STATUS_PEMOHON = ['Mahasiswa', 'Dosen', 'Tendik'];
const NAMA_BULAN = [1 => 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

if (PHP_SAPI !== 'cli' && session_status() === PHP_SESSION_NONE) {
    session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax']);
    session_start();
}

function e(?string $s): string
{
    return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8');
}

function tgl_indo(?string $tgl): string
{
    if (!$tgl) return '-';
    $d = new DateTimeImmutable($tgl);
    return $d->format('j') . ' ' . NAMA_BULAN[(int) $d->format('n')] . ' ' . $d->format('Y');
}

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(16));
    }
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . csrf_token() . '">';
}

function cek_csrf(): void
{
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && !hash_equals(csrf_token(), $_POST['csrf'] ?? '')) {
        http_response_code(400);
        exit('Sesi formulir kedaluwarsa. Silakan muat ulang halaman.');
    }
}

function flash(?string $pesan = null, string $jenis = 'sukses'): ?array
{
    if ($pesan !== null) {
        $_SESSION['flash'] = ['pesan' => $pesan, 'jenis' => $jenis];
        return null;
    }
    $f = $_SESSION['flash'] ?? null;
    unset($_SESSION['flash']);
    return $f;
}

function redirect(string $url): never
{
    header('Location: ' . $url);
    exit;
}

function pengguna(): ?array
{
    return $_SESSION['pengguna'] ?? null;
}

function wajib_login(): array
{
    $u = pengguna();
    if (!$u) {
        redirect('login.php');
    }
    return $u;
}

function wajib_admin(): array
{
    $u = wajib_login();
    if ($u['peran'] !== 'admin') {
        http_response_code(403);
        exit('Halaman ini hanya untuk admin.');
    }
    return $u;
}

function kode_lacak_baru(): string
{
    $huruf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    do {
        $k = '';
        for ($i = 0; $i < 8; $i++) $k .= $huruf[random_int(0, strlen($huruf) - 1)];
        $st = db()->prepare('SELECT 1 FROM surat WHERE kode_lacak = ?');
        $st->execute([$k]);
    } while ($st->fetchColumn());
    return $k;
}

function daftar_jenis(bool $aktifSaja = true): array
{
    return db()->query('SELECT * FROM jenis_surat' . ($aktifSaja ? ' WHERE aktif = 1' : '') . ' ORDER BY urutan, kode')->fetchAll();
}

function label_status(string $s): string
{
    $map = ['menunggu' => 'Menunggu', 'disetujui' => 'Disetujui', 'ditolak' => 'Ditolak', 'dibatalkan' => 'Dibatalkan'];
    return '<span class="badge badge-' . e($s) . '">' . e($map[$s] ?? $s) . '</span>';
}

/** Validasi & ambil data isian surat dari $_POST. Mengembalikan [data, daftarGalat]. */
function ambil_isian_surat(bool $denganKontak = true): array
{
    $d = [
        'nama_pemohon'   => trim($_POST['nama_pemohon'] ?? ''),
        'status_pemohon' => trim($_POST['status_pemohon'] ?? ''),
        'kontak'         => trim($_POST['kontak'] ?? ''),
        'prodi'          => trim($_POST['prodi'] ?? ''),
        'tanggal_surat'  => trim($_POST['tanggal_surat'] ?? ''),
        'jenis_id'       => (int) ($_POST['jenis_id'] ?? 0),
        'keperluan'      => trim($_POST['keperluan'] ?? ''),
        'tujuan'         => trim($_POST['tujuan'] ?? ''),
        'atas_nama'      => trim($_POST['atas_nama'] ?? ''),
    ];
    $g = [];
    if ($d['nama_pemohon'] === '') $g[] = 'Nama pemohon wajib diisi.';
    if (!in_array($d['status_pemohon'], DAFTAR_STATUS_PEMOHON, true)) $g[] = 'Pilih status pemohon.';
    if (!in_array($d['prodi'], DAFTAR_PRODI, true)) $g[] = 'Pilih program studi.';
    if (!valid_tanggal($d['tanggal_surat'])) $g[] = 'Tanggal surat tidak valid.';
    $st = db()->prepare('SELECT kode FROM jenis_surat WHERE id = ?');
    $st->execute([$d['jenis_id']]);
    if (!$st->fetchColumn()) $g[] = 'Pilih jenis surat.';
    if ($d['keperluan'] === '') $g[] = 'Keperluan / perihal surat wajib diisi.';
    if ($d['tujuan'] === '') $g[] = 'Tujuan surat (ditujukan kepada) wajib diisi.';
    foreach ($d as $k => $v) {
        if (is_string($v) && mb_strlen($v) > 500) $g[] = 'Isian terlalu panjang.';
    }
    return [$d, array_unique($g)];
}

function layout_atas(string $judul, bool $admin = false): void
{
    $cfg = app_config();
    $u = pengguna();
    $f = flash();
    $aset = $admin ? '../assets' : 'assets';
    ?><!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($judul) ?> — <?= e($cfg['app_name']) ?></title>
<link rel="stylesheet" href="<?= $aset ?>/style.css">
</head>
<body>
<header class="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="index.php"><span class="logo">FT</span> <span><?= e($cfg['app_name']) ?></span></a>
    <nav>
    <?php if ($admin && $u): ?>
      <a href="index.php">Dasbor</a>
      <a href="permohonan.php">Permohonan</a>
      <a href="buat.php">Buat Nomor</a>
      <a href="arsip.php">Buku Agenda</a>
      <a href="peta.php">Peta Nomor</a>
      <?php if ($u['peran'] === 'admin'): ?>
      <a href="jenis.php">Jenis Surat</a>
      <a href="pengguna.php">Pengguna</a>
      <a href="pengaturan.php">Pengaturan</a>
      <?php endif; ?>
      <a href="akun.php" class="muted"><?= e($u['nama']) ?></a>
      <a href="logout.php" class="muted">Keluar</a>
    <?php elseif (!$admin): ?>
      <a href="index.php">Ajukan Nomor</a>
      <a href="cek.php">Cek Status</a>
      <a href="admin/">Masuk Admin</a>
    <?php endif; ?>
    </nav>
  </div>
</header>
<main class="wrap">
<?php if ($f): ?><div class="alert alert-<?= e($f['jenis']) ?>"><?= $f['pesan'] ?></div><?php endif;
}

function layout_bawah(): void
{
    ?></main>
<footer class="wrap foot">Fakultas Teknik · Sistem Penomoran Surat Keluar</footer>
</body>
</html><?php
}

/** Kolom formulir surat yang dipakai di halaman publik & admin. */
function form_isian_surat(array $d, bool $publik = true): void
{
    $jenis = daftar_jenis();
    ?>
    <div class="grid2">
      <label>Nama pemohon *
        <input name="nama_pemohon" required maxlength="150" value="<?= e($d['nama_pemohon'] ?? '') ?>">
      </label>
      <label>Status pemohon *
        <select name="status_pemohon" required>
          <option value="">— pilih —</option>
          <?php foreach (DAFTAR_STATUS_PEMOHON as $s): ?>
          <option <?= ($d['status_pemohon'] ?? '') === $s ? 'selected' : '' ?>><?= e($s) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <label>Program studi *
        <select name="prodi" required>
          <option value="">— pilih —</option>
          <?php foreach (DAFTAR_PRODI as $p): ?>
          <option <?= ($d['prodi'] ?? '') === $p ? 'selected' : '' ?>><?= e($p) ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <label>Kontak (No. HP / email)
        <input name="kontak" maxlength="150" value="<?= e($d['kontak'] ?? '') ?>" placeholder="opsional">
      </label>
      <label>Tanggal surat *
        <input type="date" name="tanggal_surat" required value="<?= e($d['tanggal_surat'] ?? hari_ini()) ?>">
        <small>Tanggal yang tertera pada surat. Boleh tanggal yang sudah lewat.</small>
      </label>
      <label>Jenis surat *
        <select name="jenis_id" required id="jenis_id">
          <option value="">— pilih —</option>
          <?php $grup = null; foreach ($jenis as $j): ?>
            <?php if ($j['bidang'] !== $grup): ?>
              <?= $grup !== null ? '</optgroup>' : '' ?><optgroup label="<?= e($j['bidang'] ?: 'Lainnya') ?>">
            <?php $grup = $j['bidang']; endif; ?>
          <option value="<?= (int) $j['id'] ?>" <?= (int) ($d['jenis_id'] ?? 0) === (int) $j['id'] ? 'selected' : '' ?>><?= e($j['kode'] . ' — ' . $j['nama'] . ($j['keterangan'] ? ' (mis. ' . $j['keterangan'] . ')' : '')) ?></option>
          <?php endforeach; ?>
          <?= $grup !== null ? '</optgroup>' : '' ?>
        </select>
        <small>Pilih sesuai keperluan surat. Kode ini menjadi bagian nomor, mis. …/FT/<b>KL</b>/2026.</small>
      </label>
    </div>
    <label>Keperluan / perihal surat *
      <textarea name="keperluan" required rows="2" maxlength="500" placeholder="mis. Undangan rapat koordinasi kurikulum"><?= e($d['keperluan'] ?? '') ?></textarea>
    </label>
    <div class="grid2">
      <label>Ditujukan kepada / untuk *
        <input name="tujuan" required maxlength="300" value="<?= e($d['tujuan'] ?? '') ?>" placeholder="mis. Seluruh dosen Teknik Industri">
      </label>
      <label>Atas nama (khusus surat tugas)
        <input name="atas_nama" maxlength="300" value="<?= e($d['atas_nama'] ?? '') ?>" placeholder="nama yang ditugaskan">
      </label>
    </div>
    <?php
}
