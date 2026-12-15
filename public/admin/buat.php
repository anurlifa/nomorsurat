<?php
require __DIR__ . '/../../src/bootstrap.php';
$u = wajib_login();

$d = ['nama_pemohon' => $u['nama'], 'status_pemohon' => 'Tendik'];
$galat = [];
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    cek_csrf();
    [$d, $galat] = ambil_isian_surat();
    if (!$galat) {
        try {
            $nomor = transaksi(function (PDO $pdo) use ($d, $u) {
                $pdo->prepare("INSERT INTO surat (kode_lacak, sumber, nama_pemohon, status_pemohon, kontak, prodi, tanggal_surat, jenis_id, keperluan, tujuan, atas_nama, status, catatan_admin, dibuat_at)
                               VALUES (?,?,?,?,?,?,?,?,?,?,?,'menunggu',?,sekarang())")
                    ->execute([kode_lacak_baru(), 'langsung', $d['nama_pemohon'], $d['status_pemohon'], $d['kontak'], $d['prodi'], $d['tanggal_surat'], $d['jenis_id'], $d['keperluan'], $d['tujuan'], $d['atas_nama'], trim($_POST['catatan_admin'] ?? '')]);
                $id = (int) $pdo->lastInsertId();
                catat_log('buat_langsung', $id);
                return [$id, terbitkan_nomor($id, $u['id'])];
            });
            flash('Nomor surat berhasil dibuat: <b>' . e($nomor[1]) . '</b>');
            redirect('permohonan.php?id=' . $nomor[0]);
        } catch (PenomoranException $ex) {
            $galat[] = $ex->getMessage();
        }
    }
}

layout_atas('Buat Nomor Langsung', true);
?>
<h1>Buat Nomor Surat Langsung</h1>
<p class="muted">Nomor langsung diterbitkan tanpa melalui permohonan. Untuk tanggal mundur, sistem otomatis memakai nomor cadangan yang masih kosong pada tanggal/bulan tersebut.</p>
<div class="card">
  <?php if ($galat): ?><div class="alert alert-galat"><?= implode('<br>', array_map('e', $galat)) ?></div><?php endif; ?>
  <form method="post">
    <?= csrf_field() ?>
    <?php form_isian_surat($d, false); ?>
    <label>Catatan (opsional) <textarea name="catatan_admin" rows="2"><?= e($_POST['catatan_admin'] ?? '') ?></textarea></label>
    <div class="aksi"><button class="btn btn-utama">Terbitkan Nomor</button></div>
  </form>
</div>
<?php layout_bawah();
