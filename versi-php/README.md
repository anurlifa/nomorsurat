# Penomoran Surat Keluar Fakultas Teknik

Aplikasi web untuk mencatat dan menerbitkan nomor surat keluar Fakultas Teknik
(undangan rapat, sertifikat, surat tugas, surat keterangan, dll.).

Format nomor: `nomorUrut/071073/FT/jenisSurat/tahun` — contoh `5979/071073/FT/KL/2026`.

## Alur

1. **Pemohon** (mahasiswa/dosen/tendik) membuka halaman utama, mengisi nama, status, prodi
   (Teknik Informatika / Teknik Industri), tanggal surat, jenis surat, keperluan, tujuan surat,
   dan *atas nama* (untuk surat tugas). Pemohon mendapat **kode lacak** untuk cek status di `cek.php`.
2. **Admin/Dekan** memeriksa permohonan: dapat **menyetujui** (nomor langsung terbit),
   **mengubah** isian lalu menyetujui, atau **menolak** dengan alasan (terlihat oleh pemohon).
   Sebelum menyetujui, sistem menampilkan pratinjau nomor yang akan didapat.
3. Admin/Dekan juga dapat **membuat nomor langsung** tanpa permohonan (menu *Buat Nomor*).
4. Nomor yang salah dapat **dibatalkan**; nomornya kembali menjadi cadangan dan bisa dipakai ulang.

## Aturan penomoran otomatis & nomor cadangan

- Nomor urut berjalan per tahun dan selalu naik mengikuti tanggal surat.
- Setiap hari yang sudah lewat **otomatis disimpankan sejumlah nomor cadangan** (default 3 per
  hari kerja, 0 untuk Sabtu/Minggu — bisa diubah di *Pengaturan*), **baik ada permohonan maupun tidak**.
- Surat bertanggal **hari ini** → nomor berikutnya.
- Surat bertanggal **mundur** (mis. 15 Des meminta surat tugas tanggal 8 Agt) → sistem mencari
  nomor cadangan yang masih kosong: pada tanggal itu dulu, lalu di bulan yang sama, lalu yang
  terdekat — selama urutan nomor tetap konsisten dengan tanggal.
- Jika cadangan sudah habis, dibuat **nomor sisipan** (mis. `5985.1/071073/FT/AK.Vf/2026`, lalu `5985.2`, dst.).
  Fitur ini dapat dimatikan di *Pengaturan*.
- Surat bertanggal **yang akan datang** belum bisa diberi nomor; permohonannya tetap tersimpan
  dan dapat disetujui pada/sesudah tanggal tersebut.
- Menu **Peta Nomor** memperlihatkan per tanggal nomor yang terpakai dan cadangan yang masih kosong.

Logika lengkapnya ada di `src/penomoran.php`.

## Menu admin

| Menu | Admin | Dekan |
|---|---|---|
| Dasbor, Permohonan (setujui/ubah/tolak/batalkan), Buat Nomor, Buku Agenda (+ unduh CSV/Excel), Peta Nomor | ✔ | ✔ |
| Jenis Surat (kode), Pengguna, Pengaturan | ✔ | – |

## Instalasi

Kebutuhan: PHP ≥ 8.1 dengan ekstensi `pdo_sqlite` dan `mbstring`. Tidak perlu Composer maupun MySQL.

```bash
php -S localhost:8000 -t public
```

Buka `http://localhost:8000` (pemohon) dan `http://localhost:8000/admin/` (admin).

Untuk server (Apache/Nginx): arahkan *document root* ke folder `public/`, dan pastikan folder
`data/` dapat ditulis oleh web server (database SQLite dibuat otomatis di `data/nomorsurat.sqlite`).

**Login awal:** `admin` / `admin123` — segera ganti melalui menu nama pengguna (Ganti Password).

## Setelah instalasi

1. **Pengaturan → Awal penomoran tahun ini**: isi tanggal mulai dan nomor awal
   (mis. lanjutan dari nomor manual terakhir + 1). Terkunci setelah nomor pertama terbit.
   Tahun berikutnya otomatis mulai 1 Januari dari nomor 1.
2. **Jenis Surat**: sudah berisi 42 kode resmi fakultas (`src/kode_surat.php`); dapat ditambah/diubah/dinonaktifkan dari menu ini.
3. **Pengguna**: tambahkan akun dekan/admin lain.

## Pengujian

```bash
php tests/test_penomoran.php
```
