<?php
/**
 * LOGIKA PENOMORAN SURAT
 * ======================
 * Format: {nomorUrut}/{kodeUniversitas}/{kodeFakultas}/{kodeJenis}/{tahun}
 * contoh : 5979/071073/FT/KL/2026
 *
 * Nomor urut berjalan per tahun dan selalu naik mengikuti tanggal surat.
 *
 * Cara kerja "nomor cadangan" (spare):
 *  - Setiap kali satu hari berlalu ("ditutup"), sistem otomatis menyimpan
 *    sejumlah nomor cadangan untuk hari itu (jumlahnya diatur di Pengaturan),
 *    BAIK hari itu ada permohonan maupun tidak.
 *    Contoh: 7 Agt dipakai nomor 101–103, lalu dicadangkan 104–106 utk 7 Agt;
 *            8 Agt tidak ada surat, tetap dicadangkan 107–109 untuk 8 Agt.
 *  - Penutupan hari dilakukan otomatis tepat sebelum nomor baru dibuat,
 *    sehingga hari-hari tanpa permohonan pun tetap mendapat cadangan.
 *  - Surat bertanggal hari ini  → nomor berikutnya (terbesar + 1).
 *  - Surat bertanggal mundur    → dicari nomor cadangan yang masih kosong:
 *        1) cadangan pada tanggal yang sama,
 *        2) cadangan lain di bulan yang sama,
 *        3) cadangan terdekat,
 *    dengan syarat urutan nomor tetap konsisten dengan tanggal (tidak lebih
 *    kecil dari nomor terpakai pada tanggal sebelumnya dan tidak lebih besar
 *    dari nomor terpakai pada tanggal sesudahnya).
 *  - Bila cadangan sudah habis, (opsional) dibuat nomor sisipan, mis. 104.A.
 */

class PenomoranException extends RuntimeException {}

function hari_ini(): string
{
    return date('Y-m-d');
}

function tambah_hari(string $tgl, int $n): string
{
    return (new DateTimeImmutable($tgl))->modify(($n >= 0 ? '+' : '') . $n . ' day')->format('Y-m-d');
}

function valid_tanggal(string $tgl): bool
{
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $tgl);
    return $d !== false && $d->format('Y-m-d') === $tgl;
}

/** Jalankan fungsi dalam transaksi tulis (BEGIN IMMEDIATE) agar aman dari request bersamaan. */
function transaksi(callable $fn)
{
    static $kedalaman = 0;   // PDO::inTransaction() tidak mengenali BEGIN IMMEDIATE manual
    $pdo = db();
    if ($kedalaman > 0) {
        $kedalaman++;
        try { return $fn($pdo); } finally { $kedalaman--; }
    }
    $pdo->exec('BEGIN IMMEDIATE');
    $kedalaman = 1;
    try {
        $hasil = $fn($pdo);
        $pdo->exec('COMMIT');
        return $hasil;
    } catch (Throwable $e) {
        $pdo->exec('ROLLBACK');
        throw $e;
    } finally {
        $kedalaman = 0;
    }
}

/** Tanggal mulai penomoran untuk suatu tahun (default 1 Januari). */
function mulai_tahun(int $tahun): string
{
    return pengaturan("mulai_$tahun", sprintf('%04d-01-01', $tahun));
}

/** Nomor urut pertama untuk suatu tahun (default 1). */
function nomor_awal_tahun(int $tahun): int
{
    return max(1, (int) pengaturan("nomor_awal_$tahun", '1'));
}

function tahun_sudah_dipakai(int $tahun): bool
{
    $st = db()->prepare('SELECT 1 FROM slot_nomor WHERE tahun = ? LIMIT 1');
    $st->execute([$tahun]);
    return (bool) $st->fetchColumn();
}

function jumlah_cadangan_untuk(string $tgl): int
{
    $dow = (int) (new DateTimeImmutable($tgl))->format('N'); // 6 = Sabtu, 7 = Minggu
    $kunci = $dow >= 6 ? 'cadangan_akhir_pekan' : 'cadangan_hari_kerja';
    return max(0, (int) pengaturan($kunci, '0'));
}

function nomor_berikutnya(int $tahun): int
{
    $st = db()->prepare('SELECT MAX(nomor_urut) FROM slot_nomor WHERE tahun = ?');
    $st->execute([$tahun]);
    $max = $st->fetchColumn();
    return $max === null || $max === false ? nomor_awal_tahun($tahun) : ((int) $max + 1);
}

/**
 * Tutup semua hari yang sudah lewat (s.d. kemarin) pada tahun tsb,
 * dengan menyimpan nomor cadangan untuk setiap hari.
 */
function tutup_hari_lewat(int $tahun, ?string $hariIni = null): void
{
    $hariIni  = $hariIni ?? hari_ini();
    $akhirThn = sprintf('%04d-12-31', $tahun);
    $sampai   = min(tambah_hari($hariIni, -1), $akhirThn);
    $mulai    = mulai_tahun($tahun);
    $terakhir = pengaturan("ditutup_$tahun", tambah_hari($mulai, -1));

    if ($sampai <= $terakhir || $sampai < $mulai) {
        return;
    }

    $pdo = db();
    $ins = $pdo->prepare("INSERT INTO slot_nomor (tahun, nomor_urut, tanggal, status) VALUES (?,?,?,'cadangan')");
    $no  = nomor_berikutnya($tahun);
    for ($d = tambah_hari($terakhir, 1); $d <= $sampai; $d = tambah_hari($d, 1)) {
        $n = jumlah_cadangan_untuk($d);
        for ($i = 0; $i < $n; $i++) {
            $ins->execute([$tahun, $no++, $d]);
        }
    }
    set_pengaturan("ditutup_$tahun", $sampai);
}

/**
 * Ambil nomor urut untuk tanggal surat tertentu.
 * Harus dipanggil di dalam transaksi().
 *
 * @return array{slot_id:int, nomor_urut:int, sisipan:string, tanggal:string, cara:string}
 */
function alokasi_nomor(string $tanggal, ?int $suratId, ?string $hariIni = null): array
{
    $hariIni = $hariIni ?? hari_ini();
    if (!valid_tanggal($tanggal)) {
        throw new PenomoranException('Format tanggal tidak valid.');
    }
    if ($tanggal > $hariIni) {
        throw new PenomoranException('Nomor untuk tanggal yang akan datang belum dapat dibuat. Proses pada tanggal tersebut atau sesudahnya.');
    }
    $tahun = (int) substr($tanggal, 0, 4);
    if ($tanggal < mulai_tahun($tahun)) {
        throw new PenomoranException('Tanggal surat lebih awal dari tanggal mulai penomoran tahun ' . $tahun . ' (' . mulai_tahun($tahun) . ').');
    }

    $pdo = db();
    tutup_hari_lewat($tahun, $hariIni);

    // --- 1. Surat bertanggal hari ini: nomor berikutnya -----------------
    if ($tanggal === $hariIni) {
        $no = nomor_berikutnya($tahun);
        $pdo->prepare("INSERT INTO slot_nomor (tahun, nomor_urut, tanggal, status, surat_id) VALUES (?,?,?,'terpakai',?)")
            ->execute([$tahun, $no, $tanggal, $suratId]);
        return ['slot_id' => (int) $pdo->lastInsertId(), 'nomor_urut' => $no, 'sisipan' => '', 'tanggal' => $tanggal, 'cara' => 'baru'];
    }

    // --- 2. Surat bertanggal mundur: cari cadangan yang kosong -----------
    $st = $pdo->prepare("SELECT MAX(nomor_urut) FROM slot_nomor WHERE tahun = ? AND status = 'terpakai' AND tanggal < ?");
    $st->execute([$tahun, $tanggal]);
    $bawah = $st->fetchColumn();
    $bawah = $bawah === null ? PHP_INT_MIN : (int) $bawah;

    $st = $pdo->prepare("SELECT MIN(nomor_urut) FROM slot_nomor WHERE tahun = ? AND status = 'terpakai' AND tanggal > ?");
    $st->execute([$tahun, $tanggal]);
    $atas = $st->fetchColumn();
    $atas = $atas === null ? PHP_INT_MAX : (int) $atas;

    $bulan = substr($tanggal, 0, 7);
    $st = $pdo->prepare(
        "SELECT id, nomor_urut, tanggal FROM slot_nomor
         WHERE tahun = :t AND status = 'cadangan' AND sisipan = ''
           AND nomor_urut > :bawah AND nomor_urut < :atas
         ORDER BY (tanggal = :tgl) DESC,
                  (substr(tanggal,1,7) = :bln) DESC,
                  ABS(julianday(tanggal) - julianday(:tgl)) ASC,
                  nomor_urut ASC
         LIMIT 1"
    );
    $st->execute([':t' => $tahun, ':bawah' => $bawah, ':atas' => $atas, ':tgl' => $tanggal, ':bln' => $bulan]);
    $slot = $st->fetch();

    if ($slot) {
        $pdo->prepare("UPDATE slot_nomor SET status = 'terpakai', tanggal = ?, surat_id = ? WHERE id = ?")
            ->execute([$tanggal, $suratId, $slot['id']]);
        return [
            'slot_id'    => (int) $slot['id'],
            'nomor_urut' => (int) $slot['nomor_urut'],
            'sisipan'    => '',
            'tanggal'    => $tanggal,
            'cara'       => $slot['tanggal'] === $tanggal ? 'cadangan' : 'cadangan-terdekat',
        ];
    }

    // --- 3. Cadangan habis: nomor sisipan (opsional) ---------------------
    if (pengaturan('izinkan_sisipan', '1') !== '1') {
        throw new PenomoranException('Nomor cadangan untuk tanggal ' . $tanggal . ' sudah habis. Aktifkan nomor sisipan di Pengaturan atau gunakan tanggal lain.');
    }
    $st = $pdo->prepare("SELECT MAX(nomor_urut) FROM slot_nomor WHERE tahun = ? AND tanggal <= ? AND nomor_urut < ?");
    $st->execute([$tahun, $tanggal, $atas]);
    $dasar = $st->fetchColumn();
    if ($dasar === null || $dasar === false) {
        throw new PenomoranException('Tidak ada nomor kosong sebelum tanggal ' . $tanggal . ' dan nomor sisipan tidak dapat dibuat.');
    }
    $dasar = (int) $dasar;
    $st = $pdo->prepare("SELECT sisipan FROM slot_nomor WHERE tahun = ? AND nomor_urut = ? AND sisipan <> ''");
    $st->execute([$tahun, $dasar]);
    $terpakai = $st->fetchAll(PDO::FETCH_COLUMN);
    $huruf = null;
    foreach (range('A', 'Z') as $h) {
        if (!in_array($h, $terpakai, true)) { $huruf = $h; break; }
    }
    if ($huruf === null) {
        throw new PenomoranException('Nomor sisipan untuk nomor ' . $dasar . ' sudah habis (A–Z).');
    }
    $pdo->prepare("INSERT INTO slot_nomor (tahun, nomor_urut, sisipan, tanggal, status, surat_id) VALUES (?,?,?,?,'terpakai',?)")
        ->execute([$tahun, $dasar, $huruf, $tanggal, $suratId]);
    return ['slot_id' => (int) $pdo->lastInsertId(), 'nomor_urut' => $dasar, 'sisipan' => $huruf, 'tanggal' => $tanggal, 'cara' => 'sisipan'];
}

/** Kembalikan nomor ke cadangan (dipakai saat surat dibatalkan). */
function lepas_nomor(int $slotId): void
{
    $pdo = db();
    $st = $pdo->prepare('SELECT * FROM slot_nomor WHERE id = ?');
    $st->execute([$slotId]);
    $slot = $st->fetch();
    if (!$slot) {
        return;
    }
    if ($slot['sisipan'] !== '') {
        $pdo->prepare('DELETE FROM slot_nomor WHERE id = ?')->execute([$slotId]);
    } else {
        $pdo->prepare("UPDATE slot_nomor SET status = 'cadangan', surat_id = NULL WHERE id = ?")->execute([$slotId]);
    }
}

function format_nomor(int $nomorUrut, string $sisipan, string $kodeJenis, int $tahun): string
{
    $no = $nomorUrut . ($sisipan !== '' ? '.' . $sisipan : '');
    return sprintf('%s/%s/%s/%s/%d', $no, pengaturan('kode_universitas', '071073'), pengaturan('kode_fakultas', 'FT'), $kodeJenis, $tahun);
}

/**
 * Pratinjau nomor yang akan didapat untuk tanggal tertentu tanpa menyimpan apa pun.
 */
function pratinjau_nomor(string $tanggal, string $kodeJenis): array
{
    $batal = new class extends Exception { public array $hasil = []; };
    try {
        transaksi(function () use ($tanggal, $kodeJenis, $batal) {
            $a = alokasi_nomor($tanggal, null);
            $a['nomor_surat'] = format_nomor($a['nomor_urut'], $a['sisipan'], $kodeJenis, (int) substr($tanggal, 0, 4));
            $batal->hasil = $a;
            throw $batal;   // paksa ROLLBACK: pratinjau tidak menyimpan apa pun
        });
    } catch (Exception $e) {
        if ($e !== $batal) throw $e;
    }
    return $batal->hasil;
}

/**
 * Terbitkan nomor untuk surat (permohonan yang disetujui / surat langsung).
 */
function terbitkan_nomor(int $suratId, int $penggunaId): string
{
    return transaksi(function (PDO $pdo) use ($suratId, $penggunaId) {
        $st = $pdo->prepare('SELECT s.*, j.kode AS kode_jenis FROM surat s JOIN jenis_surat j ON j.id = s.jenis_id WHERE s.id = ?');
        $st->execute([$suratId]);
        $s = $st->fetch();
        if (!$s) {
            throw new PenomoranException('Data surat tidak ditemukan.');
        }
        if ($s['nomor_surat']) {
            throw new PenomoranException('Surat ini sudah memiliki nomor.');
        }
        $a = alokasi_nomor($s['tanggal_surat'], $suratId);
        $nomor = format_nomor($a['nomor_urut'], $a['sisipan'], $s['kode_jenis'], (int) substr($s['tanggal_surat'], 0, 4));
        $pdo->prepare("UPDATE surat SET status = 'disetujui', nomor_surat = ?, slot_id = ?, diproses_oleh = ?, diproses_at = sekarang() WHERE id = ?")
            ->execute([$nomor, $a['slot_id'], $penggunaId, $suratId]);
        catat_log('terbitkan_nomor', $suratId, $nomor . ' (' . $a['cara'] . ')');
        return $nomor;
    });
}

/** Susun ulang teks nomor surat (mis. setelah jenis surat diubah). */
function perbarui_teks_nomor(int $suratId): void
{
    $pdo = db();
    $st = $pdo->prepare('SELECT s.tanggal_surat, j.kode, n.nomor_urut, n.sisipan FROM surat s
        JOIN jenis_surat j ON j.id = s.jenis_id JOIN slot_nomor n ON n.id = s.slot_id WHERE s.id = ?');
    $st->execute([$suratId]);
    if ($r = $st->fetch()) {
        $pdo->prepare('UPDATE surat SET nomor_surat = ? WHERE id = ?')
            ->execute([format_nomor((int) $r['nomor_urut'], $r['sisipan'], $r['kode'], (int) substr($r['tanggal_surat'], 0, 4)), $suratId]);
    }
}
