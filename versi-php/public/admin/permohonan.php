<?php
require __DIR__ . '/../../src/bootstrap.php';
$u = wajib_login();
$pdo = db();

function ambil_surat(int $id): ?array
{
    $st = db()->prepare('SELECT s.*, j.kode AS kode_jenis, j.nama AS nama_jenis, p.nama AS nama_pemroses
        FROM surat s JOIN jenis_surat j ON j.id = s.jenis_id LEFT JOIN pengguna p ON p.id = s.diproses_oleh WHERE s.id = ?');
    $st->execute([$id]);
    return $st->fetch() ?: null;
}

$id = (int) ($_GET['id'] ?? 0);

// ---------------------------------------------------------------- DAFTAR
if (!$id) {
    $status = $_GET['status'] ?? 'menunggu';
    $q = trim($_GET['q'] ?? '');
    $sql = 'SELECT s.*, j.kode AS kode_jenis FROM surat s JOIN jenis_surat j ON j.id = s.jenis_id WHERE 1=1';
    $p = [];
    if ($status !== 'semua') { $sql .= ' AND s.status = ?'; $p[] = $status; }
    if ($q !== '') {
        $sql .= ' AND (s.nama_pemohon LIKE ? OR s.keperluan LIKE ? OR s.tujuan LIKE ? OR s.nomor_surat LIKE ? OR s.kode_lacak LIKE ?)';
        array_push($p, "%$q%", "%$q%", "%$q%", "%$q%", "%$q%");
    }
    $sql .= ' ORDER BY s.dibuat_at DESC LIMIT 300';
    $st = $pdo->prepare($sql); $st->execute($p);
    $daftar = $st->fetchAll();

    layout_atas('Permohonan', true); ?>
    <h1>Permohonan Nomor Surat</h1>
    <form class="card inline-form" method="get">
      <label>Status
        <select name="status">
          <?php foreach (['menunggu' => 'Menunggu', 'disetujui' => 'Disetujui', 'ditolak' => 'Ditolak', 'dibatalkan' => 'Dibatalkan', 'semua' => 'Semua'] as $k => $v): ?>
          <option value="<?= $k ?>" <?= $status === $k ? 'selected' : '' ?>><?= $v ?></option>
          <?php endforeach; ?>
        </select>
      </label>
      <label>Cari <input name="q" value="<?= e($q) ?>" placeholder="nama, keperluan, nomor, kode lacak"></label>
      <button class="btn">Tampilkan</button>
    </form>
    <div class="card">
    <?php if (!$daftar): ?><p class="muted">Tidak ada data.</p><?php else: ?>
    <table class="tabel">
      <tr><th>Diajukan</th><th>Pemohon</th><th>Prodi</th><th>Tgl surat</th><th>Jenis</th><th>Keperluan</th><th>Status</th><th>Nomor</th><th></th></tr>
      <?php foreach ($daftar as $s): ?>
      <tr>
        <td><?= e($s['dibuat_at']) ?><?= $s['sumber'] === 'langsung' ? '<br><small class="muted">dibuat langsung</small>' : '' ?></td>
        <td><?= e($s['nama_pemohon']) ?></td>
        <td><?= e($s['prodi']) ?></td>
        <td><?= tgl_indo($s['tanggal_surat']) ?></td>
        <td><?= e($s['kode_jenis']) ?></td>
        <td><?= e(mb_strimwidth($s['keperluan'], 0, 60, '…')) ?></td>
        <td><?= label_status($s['status']) ?></td>
        <td><?= e($s['nomor_surat'] ?? '') ?></td>
        <td><a class="btn btn-kecil" href="?id=<?= (int) $s['id'] ?>">Buka</a></td>
      </tr>
      <?php endforeach; ?>
    </table>
    <?php endif; ?>
    </div>
    <?php layout_bawah();
    exit;
}

// ---------------------------------------------------------------- DETAIL
$s = ambil_surat($id);
if (!$s) { http_response_code(404); exit('Data tidak ditemukan.'); }
$galat = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    $aksi = $_POST['aksi'] ?? '';
    try {
        if (in_array($aksi, ['simpan', 'setujui'], true) && in_array($s['status'], ['menunggu', 'disetujui'], true)) {
            [$d, $galat] = ambil_isian_surat();
            if ($s['status'] === 'disetujui' && $d['tanggal_surat'] !== $s['tanggal_surat']) {
                $galat[] = 'Tanggal surat yang sudah bernomor tidak dapat diubah. Batalkan nomor terlebih dahulu, lalu terbitkan ulang.';
            }
            if (!$galat) {
                transaksi(function (PDO $pdo) use ($d, $id, $s, $aksi, $u) {
                    $pdo->prepare('UPDATE surat SET nama_pemohon=?, status_pemohon=?, kontak=?, prodi=?, tanggal_surat=?, jenis_id=?, keperluan=?, tujuan=?, atas_nama=?, catatan_admin=? WHERE id=?')
                        ->execute([$d['nama_pemohon'], $d['status_pemohon'], $d['kontak'], $d['prodi'], $d['tanggal_surat'], $d['jenis_id'], $d['keperluan'], $d['tujuan'], $d['atas_nama'], trim($_POST['catatan_admin'] ?? ''), $id]);
                    catat_log('ubah_data', $id);
                    if ($s['status'] === 'disetujui') {
                        perbarui_teks_nomor($id);
                    }
                    if ($aksi === 'setujui' && $s['status'] === 'menunggu') {
                        terbitkan_nomor($id, $u['id']);
                    }
                });
                $baru = ambil_surat($id);
                flash($aksi === 'setujui'
                    ? 'Permohonan disetujui. Nomor surat: <b>' . e($baru['nomor_surat']) . '</b>'
                    : 'Perubahan disimpan.');
                redirect('permohonan.php?id=' . $id);
            }
        } elseif ($aksi === 'tolak' && $s['status'] === 'menunggu') {
            $alasan = trim($_POST['catatan_admin'] ?? '');
            if ($alasan === '') {
                $galat[] = 'Isi alasan penolakan pada kolom catatan admin.';
            } else {
                $pdo->prepare("UPDATE surat SET status='ditolak', catatan_admin=?, diproses_oleh=?, diproses_at=sekarang() WHERE id=?")
                    ->execute([$alasan, $u['id'], $id]);
                catat_log('tolak', $id, $alasan);
                flash('Permohonan ditolak.');
                redirect('permohonan.php?id=' . $id);
            }
        } elseif ($aksi === 'batalkan' && $s['status'] === 'disetujui') {
            transaksi(function (PDO $pdo) use ($s, $id) {
                if ($s['slot_id']) lepas_nomor((int) $s['slot_id']);
                $pdo->prepare("UPDATE surat SET status='dibatalkan', slot_id=NULL, catatan_admin=? WHERE id=?")
                    ->execute([trim(($s['catatan_admin'] ? $s['catatan_admin'] . "\n" : '') . 'Nomor ' . $s['nomor_surat'] . ' dibatalkan & dikembalikan ke cadangan.'), $id]);
                catat_log('batalkan', $id, (string) $s['nomor_surat']);
            });
            flash('Nomor ' . e($s['nomor_surat']) . ' dibatalkan dan dikembalikan menjadi nomor cadangan.');
            redirect('permohonan.php?id=' . $id);
        } elseif ($aksi === 'buka_kembali' && in_array($s['status'], ['ditolak', 'dibatalkan'], true)) {
            $pdo->prepare("UPDATE surat SET status='menunggu', nomor_surat=NULL, slot_id=NULL WHERE id=?")->execute([$id]);
            catat_log('buka_kembali', $id);
            flash('Permohonan dibuka kembali dan berstatus menunggu.');
            redirect('permohonan.php?id=' . $id);
        }
    } catch (PenomoranException $ex) {
        $galat[] = $ex->getMessage();
    }
    $s = array_merge($s, $_POST);
}

$pratinjau = null;
if ($s['status'] === 'menunggu' && valid_tanggal($s['tanggal_surat'])) {
    try {
        $pratinjau = pratinjau_nomor($s['tanggal_surat'], $s['kode_jenis']);
    } catch (PenomoranException $ex) {
        $pratinjau = ['galat' => $ex->getMessage()];
    }
}
$st = $pdo->prepare('SELECT l.*, p.nama FROM log_aktivitas l LEFT JOIN pengguna p ON p.id = l.pengguna_id WHERE surat_id = ? ORDER BY l.id DESC');
$st->execute([$id]);
$log = $st->fetchAll();

layout_atas('Detail Permohonan', true);
?>
<p><a href="permohonan.php">← Daftar permohonan</a></p>
<div class="baris-judul">
  <h1><?= $s['sumber'] === 'langsung' ? 'Surat (dibuat langsung)' : 'Permohonan' ?> <span class="kode"><?= e($s['kode_lacak']) ?></span></h1>
  <?= label_status($s['status']) ?>
</div>

<?php if ($galat): ?><div class="alert alert-galat"><?= implode('<br>', array_map('e', $galat)) ?></div><?php endif; ?>

<?php if ($s['status'] === 'disetujui'): ?>
  <div class="card"><div class="muted">Nomor surat</div><div class="nomor-besar"><?= e($s['nomor_surat']) ?></div>
  <small class="muted">Diterbitkan oleh <?= e($s['nama_pemroses'] ?? '-') ?> pada <?= e($s['diproses_at']) ?></small></div>
<?php elseif ($pratinjau): ?>
  <div class="card <?= isset($pratinjau['galat']) ? 'card-peringatan' : 'card-info' ?>">
    <?php if (isset($pratinjau['galat'])): ?>
      <b>Belum dapat diberi nomor:</b> <?= e($pratinjau['galat']) ?>
    <?php else: ?>
      Bila disetujui sekarang, nomor yang akan diterbitkan: <b><?= e($pratinjau['nomor_surat']) ?></b>
      <small class="muted">(<?= ['baru' => 'nomor berikutnya', 'cadangan' => 'nomor cadangan pada tanggal tsb', 'cadangan-terdekat' => 'nomor cadangan terdekat yang masih urut', 'sisipan' => 'nomor sisipan, karena cadangan sudah habis'][$pratinjau['cara']] ?>)</small>
    <?php endif; ?>
  </div>
<?php endif; ?>

<div class="card">
  <form method="post">
    <?= csrf_field() ?>
    <?php if (in_array($s['status'], ['menunggu', 'disetujui'], true)): ?>
      <?php form_isian_surat($s, false); ?>
      <label>Catatan admin (alasan penolakan / catatan perubahan — terlihat oleh pemohon)
        <textarea name="catatan_admin" rows="2"><?= e($s['catatan_admin']) ?></textarea>
      </label>
      <div class="aksi">
        <?php if ($s['status'] === 'menunggu'): ?>
          <button class="btn btn-utama" name="aksi" value="setujui">✔ Simpan &amp; Setujui (terbitkan nomor)</button>
          <button class="btn" name="aksi" value="simpan">Simpan perubahan saja</button>
          <button class="btn btn-bahaya" name="aksi" value="tolak" onclick="return confirm('Tolak permohonan ini? Pastikan alasan sudah diisi di catatan admin.')">✘ Tolak</button>
        <?php else: ?>
          <button class="btn btn-utama" name="aksi" value="simpan">Simpan perubahan</button>
          <button class="btn btn-bahaya" name="aksi" value="batalkan" formnovalidate onclick="return confirm('Batalkan nomor ini? Nomor akan dikembalikan menjadi cadangan.')">Batalkan nomor</button>
        <?php endif; ?>
      </div>
    <?php else: ?>
      <dl class="detail">
        <dt>Pemohon</dt><dd><?= e($s['nama_pemohon']) ?> (<?= e($s['status_pemohon']) ?>) <?= e($s['kontak']) ?></dd>
        <dt>Prodi</dt><dd><?= e($s['prodi']) ?></dd>
        <dt>Tanggal surat</dt><dd><?= tgl_indo($s['tanggal_surat']) ?></dd>
        <dt>Jenis</dt><dd><?= e($s['kode_jenis'] . ' — ' . $s['nama_jenis']) ?></dd>
        <dt>Keperluan</dt><dd><?= nl2br(e($s['keperluan'])) ?></dd>
        <dt>Ditujukan kepada</dt><dd><?= e($s['tujuan']) ?></dd>
        <dt>Atas nama</dt><dd><?= e($s['atas_nama'] ?: '-') ?></dd>
        <dt>Catatan admin</dt><dd><?= nl2br(e($s['catatan_admin'] ?: '-')) ?></dd>
      </dl>
      <div class="aksi"><button class="btn" name="aksi" value="buka_kembali">Buka kembali permohonan</button></div>
    <?php endif; ?>
  </form>
</div>

<?php if ($log): ?>
<div class="card">
  <h2>Riwayat</h2>
  <table class="tabel">
    <?php foreach ($log as $l): ?>
    <tr><td><?= e($l['waktu']) ?></td><td><?= e($l['nama'] ?? 'Pemohon') ?></td><td><?= e($l['aksi']) ?></td><td><?= e($l['detail']) ?></td></tr>
    <?php endforeach; ?>
  </table>
</div>
<?php endif; ?>
<?php layout_bawah();
