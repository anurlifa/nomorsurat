<?php
// Konfigurasi aplikasi Penomoran Surat Keluar Fakultas Teknik
return [
    'app_name'      => 'Penomoran Surat Keluar Fakultas Teknik',
    // Lokasi file database SQLite (folder data/ harus dapat ditulis web server)
    'db_path'       => __DIR__ . '/data/nomorsurat.sqlite',
    'timezone'      => 'Asia/Jakarta',
    // Akun admin awal (dibuat otomatis saat database pertama kali dibuat).
    // SEGERA ganti password setelah login pertama.
    'admin_awal'    => ['username' => 'admin', 'password' => 'admin123', 'nama' => 'Admin Fakultas'],
];
