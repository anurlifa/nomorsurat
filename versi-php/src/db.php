<?php
/**
 * Koneksi database + pembuatan skema otomatis.
 */

function app_config(): array
{
    static $cfg = null;
    if ($cfg === null) {
        $cfg = require __DIR__ . '/../config.php';
        date_default_timezone_set($cfg['timezone']);
    }
    return $cfg;
}

function db(?string $path = null): PDO
{
    static $pdo = null;
    if ($path !== null) {           // dipakai oleh pengujian untuk DB terpisah
        $pdo = null;
    }
    if ($pdo === null) {
        $cfg  = app_config();
        $path = $path ?? $cfg['db_path'];
        $baru = !file_exists($path) || filesize($path) === 0;
        $pdo  = new PDO('sqlite:' . $path);
        $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
        $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA busy_timeout = 5000');
        // Waktu mengikuti zona waktu aplikasi (bukan zona waktu server).
        $pdo->sqliteCreateFunction('sekarang', fn() => date('Y-m-d H:i:s'), 0);
        migrasi($pdo);
        if ($baru) {
            seed($pdo, $cfg);
        }
    }
    return $pdo;
}

function migrasi(PDO $pdo): void
{
    $pdo->exec(<<<SQL
    CREATE TABLE IF NOT EXISTS pengguna (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        nama TEXT NOT NULL,
        peran TEXT NOT NULL CHECK (peran IN ('admin','dekan')),
        dibuat_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS jenis_surat (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kode TEXT NOT NULL UNIQUE,
        nama TEXT NOT NULL,
        keterangan TEXT NOT NULL DEFAULT '',
        bidang TEXT NOT NULL DEFAULT '',
        urutan INTEGER NOT NULL DEFAULT 0,
        aktif INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS pengaturan (
        kunci TEXT PRIMARY KEY,
        nilai TEXT NOT NULL
    );

    -- Setiap baris = satu nomor urut dalam satu tahun.
    -- status 'cadangan' = nomor yang disimpan (spare) untuk tanggal tsb,
    -- status 'terpakai' = sudah diberikan ke sebuah surat.
    CREATE TABLE IF NOT EXISTS slot_nomor (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tahun INTEGER NOT NULL,
        nomor_urut INTEGER NOT NULL,
        sisipan TEXT NOT NULL DEFAULT '',
        tanggal TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('cadangan','terpakai')),
        surat_id INTEGER,
        UNIQUE (tahun, nomor_urut, sisipan)
    );
    CREATE INDEX IF NOT EXISTS idx_slot_tgl ON slot_nomor (tahun, tanggal, status);

    -- Permohonan maupun surat yang dibuat langsung oleh admin/dekan.
    CREATE TABLE IF NOT EXISTS surat (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        kode_lacak TEXT NOT NULL UNIQUE,
        sumber TEXT NOT NULL CHECK (sumber IN ('permohonan','langsung')),
        nama_pemohon TEXT NOT NULL,
        status_pemohon TEXT NOT NULL,
        kontak TEXT NOT NULL DEFAULT '',
        prodi TEXT NOT NULL,
        tanggal_surat TEXT NOT NULL,
        jenis_id INTEGER NOT NULL REFERENCES jenis_surat(id),
        keperluan TEXT NOT NULL,
        tujuan TEXT NOT NULL,
        atas_nama TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL CHECK (status IN ('menunggu','disetujui','ditolak','dibatalkan')),
        catatan_admin TEXT NOT NULL DEFAULT '',
        nomor_surat TEXT,
        slot_id INTEGER REFERENCES slot_nomor(id),
        diproses_oleh INTEGER REFERENCES pengguna(id),
        diproses_at TEXT,
        dibuat_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
    );
    CREATE INDEX IF NOT EXISTS idx_surat_status ON surat (status);

    CREATE TABLE IF NOT EXISTS log_aktivitas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        waktu TEXT NOT NULL DEFAULT (datetime('now','localtime')),
        pengguna_id INTEGER,
        surat_id INTEGER,
        aksi TEXT NOT NULL,
        detail TEXT NOT NULL DEFAULT ''
    );
    SQL);

    // Database lama: tambahkan kolom yang belum ada.
    $kolom = array_column($pdo->query('PRAGMA table_info(jenis_surat)')->fetchAll(), 'name');
    if (!in_array('bidang', $kolom, true)) {
        $pdo->exec("ALTER TABLE jenis_surat ADD COLUMN bidang TEXT NOT NULL DEFAULT ''");
    }
    if (!in_array('urutan', $kolom, true)) {
        $pdo->exec('ALTER TABLE jenis_surat ADD COLUMN urutan INTEGER NOT NULL DEFAULT 0');
    }
    pasang_kode_surat($pdo);
}

/**
 * Pasang daftar kode jenis surat resmi (src/kode_surat.php) satu kali per versi daftar.
 * Kode yang sudah ada diperbarui uraiannya; kode lain di luar daftar dinonaktifkan
 * (tidak dihapus, agar riwayat surat tetap utuh).
 */
function pasang_kode_surat(PDO $pdo): void
{
    $versi = '2026-12-kode-ft-2';
    $st = $pdo->prepare("SELECT nilai FROM pengaturan WHERE kunci = 'versi_kode_surat'");
    $st->execute();
    if ($st->fetchColumn() === $versi) {
        return;
    }
    $daftar = require __DIR__ . '/kode_surat.php';
    $pdo->exec('UPDATE jenis_surat SET aktif = 0');
    $up = $pdo->prepare(
        'INSERT INTO jenis_surat (kode, nama, keterangan, bidang, urutan, aktif) VALUES (?,?,?,?,?,1)
         ON CONFLICT(kode) DO UPDATE SET nama = excluded.nama, keterangan = excluded.keterangan,
             bidang = excluded.bidang, urutan = excluded.urutan, aktif = 1'
    );
    foreach ($daftar as $i => [$kode, $uraian, $contoh, $bidang]) {
        $up->execute([$kode, $uraian, $contoh, $bidang, $i + 1]);
    }
    $pdo->prepare("INSERT INTO pengaturan (kunci, nilai) VALUES ('versi_kode_surat', ?)
                   ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai")->execute([$versi]);
}

function seed(PDO $pdo, array $cfg): void
{
    $a = $cfg['admin_awal'];
    $st = $pdo->prepare('INSERT OR IGNORE INTO pengguna (username, password_hash, nama, peran) VALUES (?,?,?,?)');
    $st->execute([$a['username'], password_hash($a['password'], PASSWORD_DEFAULT), $a['nama'], 'admin']);

    $default = [
        'kode_universitas'   => '071073',
        'kode_fakultas'      => 'FT',
        'cadangan_hari_kerja' => '3',   // nomor yang disimpan untuk tiap hari Senin–Jumat
        'cadangan_sabtu'     => '3',    // nomor yang disimpan untuk hari Sabtu
        'cadangan_minggu'    => '0',    // nomor yang disimpan untuk hari Minggu
        'izinkan_sisipan'    => '1',    // bila cadangan habis, pakai nomor sisipan (mis. 120.1)
        // Penomoran tahun berjalan dimulai sejak aplikasi dipasang (dapat diubah di Pengaturan
        // selama belum ada nomor terbit). Tahun berikutnya otomatis mulai 1 Januari, nomor 1.
        'mulai_' . date('Y') => date('Y-m-d'),
    ];
    $st = $pdo->prepare('INSERT OR IGNORE INTO pengaturan (kunci, nilai) VALUES (?,?)');
    foreach ($default as $k => $v) {
        $st->execute([$k, $v]);
    }
}

function pengaturan(string $kunci, ?string $default = null): ?string
{
    $st = db()->prepare('SELECT nilai FROM pengaturan WHERE kunci = ?');
    $st->execute([$kunci]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}

function set_pengaturan(string $kunci, string $nilai): void
{
    db()->prepare('INSERT INTO pengaturan (kunci, nilai) VALUES (?,?) ON CONFLICT(kunci) DO UPDATE SET nilai = excluded.nilai')
        ->execute([$kunci, $nilai]);
}

function catat_log(string $aksi, ?int $suratId = null, string $detail = ''): void
{
    $uid = $_SESSION['pengguna']['id'] ?? null;
    db()->prepare('INSERT INTO log_aktivitas (pengguna_id, surat_id, aksi, detail, waktu) VALUES (?,?,?,?,sekarang())')
        ->execute([$uid, $suratId, $aksi, $detail]);
}
