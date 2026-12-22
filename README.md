# Penomoran Surat Keluar Fakultas Teknik

Aplikasi web untuk mencatat dan menerbitkan nomor surat keluar Fakultas Teknik
(undangan rapat, sertifikat, surat tugas, dll.). Format nomor:
`nomorUrut/071073/FT/kodeJenis/tahun`, contoh `5979/071073/FT/KL/2026`.

- **Tampilan** (`index.html`, `cek.html`, `admin.html`, `assets/`) → di-hosting gratis di **GitHub Pages (github.io)**.
- **Data & logika penomoran** (`apps-script/Code.gs`) → berjalan di **Google Apps Script**, data tersimpan di **Google Sheets**.

> Folder `versi-php/` berisi versi alternatif (PHP + SQLite) bila kelak fakultas memakai hosting PHP sendiri.

---

## Cara pemasangan (±15 menit, sekali saja)

### Langkah 1 — Siapkan Google Sheet + Apps Script
1. Masuk ke Google dengan **akun fakultas** (data akan tersimpan di Google Drive akun ini).
2. Buka <https://sheets.new> untuk membuat Google Sheet baru. Beri nama, mis. **Penomoran Surat FT**.
3. Di menu Sheet: **Ekstensi → Apps Script**.
4. Hapus isi `Code.gs` yang ada, lalu **tempel seluruh isi file [`apps-script/Code.gs`](apps-script/Code.gs)** dari repo ini. Klik 💾 **Simpan**.
5. Di bagian atas editor, pilih fungsi **`pasang`** pada daftar fungsi, lalu klik **▶ Jalankan**.
   - Muncul permintaan izin → **Tinjau izin** → pilih akun → **Lanjutan** → **Buka (tidak aman)** → **Izinkan**.
     (Peringatan ini wajar karena skrip dibuat sendiri, bukan dari Google.)
   - Setelah selesai, Sheet Anda berisi tab: Pengaturan, JenisSurat (42 kode), Surat, SlotNomor, Pengguna, Log.

### Langkah 2 — Terbitkan sebagai Web App
1. Di editor Apps Script klik **Terapkan → Deployment baru**.
2. Klik ⚙ di samping "Pilih jenis" → **Aplikasi web**.
3. Isi:
   - **Jalankan sebagai:** *Saya*
   - **Yang memiliki akses:** *Siapa saja* (wajib, agar github.io bisa mengakses)
4. Klik **Terapkan**, lalu **salin URL Aplikasi web** (berakhiran `/exec`).

### Langkah 3 — Hubungkan github.io dengan Web App
1. Di repo GitHub, buka file **`assets/config.js`** → klik ✏️ (Edit).
2. Ganti `TEMPEL_URL_WEB_APP_DI_SINI` dengan URL dari Langkah 2, contoh:
   ```js
   window.API_URL = 'https://script.google.com/macros/s/AKfycbx..../exec';
   ```
3. **Commit changes**.
4. Pastikan GitHub Pages aktif: **Settings → Pages → Source: Deploy from a branch**,
   pilih branch yang berisi file-file ini dan folder **/(root)** → **Save**.
5. Tunggu 1–2 menit, lalu buka `https://<username>.github.io/<nama-repo>/`.

### Langkah 4 — Pengaturan awal
1. Buka `.../admin.html` → masuk dengan **admin / admin123** → segera **ganti password** (klik nama Anda di menu atas).
2. **Pengaturan → Awal penomoran tahun ini**: isi tanggal mulai dan **nomor awal**
   (nomor surat manual terakhir + 1). Wajib sebelum nomor pertama terbit; setelah itu terkunci.
3. **Pengguna**: buat akun untuk Dekan.
4. Bagikan alamat halaman utama ke mahasiswa, dosen, dan tendik.

### Bila `Code.gs` diperbarui di kemudian hari
Tempel ulang isinya di editor Apps Script → **Simpan** → **Terapkan → Kelola deployment** → ✏️ →
Versi: **Versi baru** → **Terapkan**. URL tetap sama, `config.js` tidak perlu diubah.

---

## Alur penggunaan
1. **Pemohon** mengisi formulir (nama, status, prodi, tanggal surat, keperluan, tujuan, atas nama)
   dan mendapat **kode lacak** untuk cek status & melihat nomor di halaman *Cek Status*.
   Pemohon **tidak memilih jenis surat**: sistem menebaknya dari kata-kata di keperluan
   (kata kunci tiap jenis dapat diatur di menu *Jenis Surat*), lalu admin memastikannya saat memeriksa.
2. **Admin/Dekan** memeriksa: **setujui** (nomor langsung terbit), **ubah** lalu setujui, atau **tolak** dengan alasan.
3. Admin/Dekan dapat **membuat nomor langsung** tanpa permohonan, dan **membatalkan** nomor (nomor kembali jadi cadangan).
4. **Buku Agenda** dapat diunduh sebagai CSV (Excel). Seluruh data juga dapat dilihat langsung di Google Sheet.

## Aturan penomoran
- Nomor urut berjalan per tahun dan selalu naik mengikuti tanggal surat.
- Setiap hari yang sudah lewat otomatis **disimpankan nomor cadangan** (default 3 per hari kerja,
  0 untuk Sabtu/Minggu), baik hari itu ada permohonan maupun tidak.
- Surat bertanggal **hari ini** → nomor berikutnya.
- Surat bertanggal **mundur** → nomor cadangan kosong pada tanggal itu, lalu di bulan yang sama,
  lalu yang terdekat — selama urutan nomor tetap sesuai tanggal.
- Cadangan habis → **nomor sisipan** `5985.1`, `5985.2`, dst.
- Tanggal **yang akan datang** belum dapat diberi nomor (disetujui pada/sesudah tanggal tsb).
- **Peta Nomor** menampilkan nomor terpakai & cadangan per tanggal.

## Catatan penting
- **Jangan mengubah/menghapus baris di tab `SlotNomor` dan `Surat` secara manual** — gunakan aplikasi.
- **Format surat (template)**: menu *Format Surat* untuk mengunggah template Word (.docx). Bagian yang perlu diisi ditulis dalam kurung siku, mis. `[NAMA DOSEN DAN GELAR]`; `[A/B]` menjadi pilihan. `[NOMOR]`, `[TAHUN]`, `[NOMOR SURAT]`, `[TANGGAL SURAT]`, `[NAMA PRODI]`, `[KEPERLUAN]`, `[TUJUAN]`, `[ATAS NAMA]`, `[NAMA PEMOHON]` terisi otomatis. Pemohon memilih format & mengisi datanya di formulir; setelah nomor terbit admin mengklik **Buat Dokumen Word** di halaman surat. Dokumen diunduh dan arsipnya disimpan di Google Drive (folder *Penomoran Surat FT/Arsip Surat*). Setelah memperbarui `Code.gs`, jalankan **`izinkanDrive`** sekali dari editor. Contoh template: `tests/contoh/Template Surat Tugas HaKI.docx`.
- **Nomor manual**: di *Buat Nomor* dan saat menyetujui permohonan ada bagian "Nomor manual (opsional)" untuk memilih nomor kosong (termasuk bekas surat yang dibatalkan, dari tanggal mana pun) atau mengetik nomor sendiri (mis. `6001` atau `5985.1`). Surat yang sudah bernomor dapat diganti nomornya lewat "Ganti nomor surat ini"; nomor lama menjadi nomor kosong.
- **Nomor yang dibatalkan** menjadi nomor kosong dan dapat dipakai surat lain dengan jenis & tanggal berbeda: otomatis untuk surat bertanggal sama/berdekatan (urutan tanggal tetap terjaga), atau lewat nomor manual untuk tanggal mana pun.
- **Tanggal merah** diambil dari kalender Google "Hari libur di Indonesia" ke tab `TanggalMerah` (Pengaturan → Tanggal merah). Tanggal merah tidak diberi nomor cadangan, ditandai di Peta Nomor dan dilewati saat menghitung hari kerja berikutnya. Setelah memperbarui `Code.gs`, jalankan fungsi **`izinkanKalender`** sekali dari editor Apps Script untuk memberi izin membaca Google Calendar. Periksa daftarnya dengan SKB libur nasional & cuti bersama; tambahkan atau nonaktifkan tanggal bila perlu.
- **Salah mengisi tanggal mulai / nomor awal** padahal sudah ada nomor terbit? Gunakan **Pengaturan → Reset penomoran**: semua nomor tahun tsb dihapus dan penomoran dimulai lagi dari tanggal & nomor awal baru. Surat yang sudah bernomor dapat dikembalikan ke status *menunggu* (untuk disetujui ulang) atau dihapus seluruhnya.
- Agar cepat, data **Pengaturan** dan **JenisSurat** disimpan sementara (cache) di server selama 10 menit. Perubahan lewat aplikasi langsung berlaku; perubahan yang diketik langsung di Google Sheet baru terlihat paling lambat 10 menit kemudian.
- Browser menyimpan salinan daftar jenis surat (per hari) dan halaman yang terakhir dibuka, sehingga halaman tampil seketika lalu diperbarui di latar belakang (muncul tanda "Memperbarui data…" di pojok kanan bawah).
  Kode jenis surat sebaiknya juga diubah lewat menu *Jenis Surat*.
- Cadangan data: **File → Buat salinan** pada Google Sheet secara berkala.
- Respons pertama bisa butuh 2–5 detik (Apps Script "bangun" dulu); berikutnya lebih cepat.

## Pengujian (untuk pengembang)
```bash
node tests/test-api.js          # uji logika & API dengan tiruan Google Sheets
node tests/server-lokal.js 8100 # jalankan aplikasi lengkap secara lokal di http://127.0.0.1:8100
```
