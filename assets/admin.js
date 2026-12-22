// Halaman admin/dekan (aplikasi satu halaman dengan rute #hash).
const isi = document.getElementById('isi');
const nav = document.getElementById('nav');
let SAYA = JSON.parse(localStorage.getItem('ns_pengguna') || 'null');
let INFO = null;

const MENU = [
  ['dasbor', 'Dasbor'], ['permohonan', 'Permohonan'], ['buat', 'Buat Nomor'], ['agenda', 'Buku Agenda'], ['peta', 'Peta Nomor'],
  ['jenis', 'Jenis Surat', 'admin'], ['format', 'Format Surat', 'admin'], ['pengguna', 'Pengguna', 'admin'], ['pengaturan', 'Pengaturan', 'admin'],
];
const CARA = {
  baru: 'nomor berikutnya', cadangan: 'nomor cadangan pada tanggal tsb',
  'cadangan-terdekat': 'nomor cadangan terdekat yang masih urut', sisipan: 'nomor sisipan, karena cadangan sudah habis',
};

function flash(pesan, jenis = 'sukses') { sessionStorage.setItem('ns_flash', JSON.stringify({ pesan, jenis })); }
function ambilFlash() {
  const f = JSON.parse(sessionStorage.getItem('ns_flash') || 'null');
  sessionStorage.removeItem('ns_flash');
  return f ? alertHtml(f.pesan, f.jenis) : '';
}
function kodeJenis(s) { return s.kode_jenis ? esc(s.kode_jenis) : '<i class="muted">belum</i>'; }

/** Saran jenis surat otomatis saat keperluan diketik (selama admin belum memilih sendiri). */
function pasangTebakJenis(form) {
  const sel = form.querySelector('[name=jenis_id]'), ket = form.querySelector('[name=keperluan]');
  const saran = document.getElementById('saran-jenis');
  if (!sel || !ket) return;
  let manual = false, waktu = null;
  sel.addEventListener('change', () => { manual = true; });
  ket.addEventListener('input', () => {
    clearTimeout(waktu);
    // Dihitung langsung di browser (tanpa server) memakai kata kunci dari INFO.jenis.
    waktu = setTimeout(() => {
      if (manual || ket.value.trim().length < 4) return;
      const t = tebakJenis(ket.value + ' ' + ((form.querySelector('[name=tujuan]') || {}).value || ''), INFO.jenis);
      if (t) { sel.value = String(t.jenis.id); saran.textContent = 'Saran otomatis: ' + t.jenis.kode + ' — ' + t.jenis.uraian + ' (kata cocok: ' + t.cocok.join(', ') + '). Ubah bila kurang tepat.'; }
      else saran.textContent = 'Tidak ada kata kunci yang cocok — pilih jenis surat secara manual.';
    }, 250);
  });
}

/** Bagian "Nomor manual" (opsional): ketik nomor sendiri atau pilih dari nomor kosong. */
function htmlNomorManual(judul = 'Nomor manual (opsional)', terbuka = false) {
  return `<details class="nomor-manual"${terbuka ? ' open' : ''}><summary>${judul}</summary>
    <p class="muted">Kosongkan agar nomor dipilih otomatis. Bisa memilih <b>nomor kosong</b> mana pun — termasuk nomor bekas surat yang dibatalkan,
    walaupun berbeda tanggal &amp; jenis surat — atau mengetik nomor baru, mis. <code>6001</code> atau sisipan <code>5985.1</code>.</p>
    <label>Nomor <input name="nomor_manual" inputmode="decimal" pattern="\\d+(\\.\\d+)?" placeholder="kosongkan = otomatis" autocomplete="off" style="max-width:12em"></label>
    <div class="daftar-kosong muted">Memuat nomor kosong…</div></details>`;
}
function pasangNomorManual(wadah, ambilTahun) {
  const det = wadah.querySelector('details.nomor-manual');
  if (!det) return;
  const input = det.querySelector('[name=nomor_manual]'), daftar = det.querySelector('.daftar-kosong');
  let dimuat = '';
  const muat = async () => {
    const tahun = ambilTahun();
    if (!det.open || dimuat === tahun) return;
    dimuat = tahun;
    daftar.textContent = 'Memuat nomor kosong…';
    try {
      const k = await api('nomorKosong', { tahun });
      daftar.innerHTML = `<div>Nomor terakhir ${esc(tahun)}: <b>${k.terakhir}</b>. Klik nomor kosong untuk memakainya:</div>
        <div class="peta-nomor">${k.kosong.length ? k.kosong.map((x) => `<button type="button" class="chip chip-cadangan${x.catatan ? ' chip-bekas' : ''}" data-no="${esc(x.nomor)}"
          title="${esc(tglIndo(x.tanggal) + (x.catatan ? ' — ' + x.catatan : ''))}">${esc(x.nomor)}</button>`).join('') : '<i>Tidak ada nomor kosong.</i>'}</div>
        <small>Arahkan kursor ke nomor untuk melihat tanggalnya. Nomor berwarna <span class="chip chip-cadangan chip-bekas">kuning</span> = bekas surat yang dibatalkan / diganti nomornya.</small>`;
      daftar.querySelectorAll('[data-no]').forEach((b) => { b.onclick = () => { input.value = b.dataset.no; input.focus(); }; });
    } catch (e) { daftar.textContent = e.message; dimuat = ''; }
  };
  det.addEventListener('toggle', muat);
  const tg = wadah.querySelector('[name=tanggal_surat]');
  if (tg) tg.addEventListener('change', () => { if (dimuat && dimuat !== ambilTahun()) { dimuat = ''; muat(); } });
  muat();
}

/** Tanda kecil "memperbarui…" saat halaman yang tampil dari salinan sedang dimuat ulang dari server. */
function tandaSegar(aktif) {
  let el = document.getElementById('tanda-segar');
  if (!el) { el = Object.assign(document.createElement('div'), { id: 'tanda-segar', className: 'tanda-segar', textContent: 'Memperbarui data…' }); document.body.appendChild(el); }
  el.classList.toggle('tampil', !!aktif);
}

function pergi(hash) { if (location.hash === hash) rute(); else location.hash = hash; }
function rangkum(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n) + '…' : s; }

function gambarNav() {
  if (!SAYA) { nav.innerHTML = '<a href="index.html">← Halaman pemohon</a>'; return; }
  const aktif = (location.hash.slice(1) || 'dasbor').split(/[/?]/)[0];
  nav.innerHTML = MENU.filter((m) => !m[2] || SAYA.peran === 'admin')
    .map((m) => `<a href="#${m[0]}" class="${aktif === m[0] ? 'aktif' : ''}">${m[1]}</a>`).join('') +
    `<a href="#akun" class="muted">${esc(SAYA.nama)}</a><a href="#" id="keluar" class="muted">Keluar</a>`;
  document.getElementById('keluar').onclick = async (e) => {
    e.preventDefault();
    try { await api('logout'); } catch (_) { /* abaikan */ }
    keluar();
  };
}
function keluar(pesan) {
  localStorage.removeItem('ns_token'); localStorage.removeItem('ns_pengguna'); SAYA = null;
  if (pesan) flash(pesan, 'info');
  pergi('#login');
}

async function rute() {
  gambarNav();
  const [hal, arg] = (location.hash.slice(1) || 'dasbor').split('/');
  if (!SAYA && hal !== 'login') return pergi('#login');
  if (SAYA && hal === 'login') return pergi('#dasbor');
  const halaman = { login: halLogin, dasbor: halDasbor, permohonan: halDaftar, surat: halSurat, buat: halBuat, agenda: halAgenda,
    peta: halPeta, jenis: halJenis, format: halFormat, pengguna: halPengguna, pengaturan: halPengaturan, akun: halAkun }[hal.split('?')[0]] || halDasbor;
  isi.innerHTML = '<div class="memuat">Memuat…</div>';
  try {
    if (SAYA && !INFO) {
      INFO = infoTersimpan();
      // Salinan hari ini dipakai langsung, lalu diperbarui diam-diam sekali per pembukaan halaman.
      if (INFO) ambilInfo().then((i) => { INFO = i; }).catch(() => {});
      else INFO = await ambilInfo();
    }
    await halaman(arg, new URLSearchParams(hal.split('?')[1] || ''));
  } catch (e) {
    if (e.kode === 'SESI') return keluar(e.message);
    isi.innerHTML = alertHtml(esc(e.message));
  }
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', rute);

/** Pasang penanganan submit form dengan tampilan galat. */
function saatKirim(form, fn) {
  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const tombol = ev.submitter || form.querySelector('button');
    const kotak = form.querySelector('.galat-form') || form.insertAdjacentElement('afterbegin', Object.assign(document.createElement('div'), { className: 'galat-form' }));
    kotak.innerHTML = '';
    try {
      await sibuk(tombol, () => fn(dataForm(form), tombol ? tombol.value : ''));
    } catch (e) {
      if (e.kode === 'SESI') return keluar(e.message);
      kotak.innerHTML = alertHtml(esc(e.message));
      kotak.scrollIntoView({ block: 'center' });
    }
  });
}

// ---------------------------------------------------------------- LOGIN
async function halLogin() {
  isi.innerHTML = `<div class="card kecil"><h1>Masuk Admin / Dekan</h1>${ambilFlash()}
    <form id="f"><label>Username <input name="username" required autofocus></label>
    <label>Password <input type="password" name="password" required></label>
    <div class="aksi"><button class="btn btn-utama">Masuk</button> <a href="index.html">← Halaman pemohon</a></div></form></div>`;
  saatKirim(document.getElementById('f'), async (d) => {
    const r = await api('login', d);
    if (r.info) INFO = simpanInfo(r.info); // server mengirim info sekaligus saat login (hemat satu permintaan)
    localStorage.setItem('ns_token', r.token);
    localStorage.setItem('ns_pengguna', JSON.stringify(r.pengguna));
    SAYA = r.pengguna;
    pergi('#dasbor');
  });
}

// ---------------------------------------------------------------- DASBOR
async function halDasbor() {
  const fl = ambilFlash();
  await muatCepat('dasbor', {}, (d) => gambarDasbor(d, fl), tandaSegar);
}
function gambarDasbor(d, fl) {
  isi.innerHTML = `<h1>Dasbor</h1>${fl}
  ${d.belum_mulai && SAYA.peran === 'admin' ? alertHtml(`Belum ada nomor yang diterbitkan pada tahun ${d.tahun}. Periksa <a href="#pengaturan">tanggal mulai &amp; nomor awal</a> penomoran tahun ini sebelum menerbitkan nomor pertama (saat ini mulai <b>${tglIndo(d.mulai)}</b> dari nomor <b>${d.nomor_awal}</b>).`, 'info') : ''}
  <div class="stat-grid">
    <div class="stat"><span>${d.menunggu.length}</span>Permohonan menunggu</div>
    <div class="stat"><span>${d.terpakai}</span>Nomor terpakai ${d.tahun}</div>
    <div class="stat"><span>${d.cadangan}</span>Nomor cadangan tersedia</div>
    <div class="stat"><span>${d.terakhir || '-'}</span>Nomor urut terakhir</div>
  </div>
  <div class="card"><div class="baris-judul"><h2>Permohonan menunggu</h2><a class="btn" href="#buat">+ Buat nomor langsung</a></div>
  ${d.menunggu.length ? `<table class="tabel"><tr><th>Diajukan</th><th>Pemohon</th><th>Prodi</th><th>Tgl surat</th><th>Jenis</th><th>Keperluan</th><th></th></tr>
    ${d.menunggu.map((s) => `<tr><td>${esc(s.dibuat_at)}</td><td>${esc(s.nama_pemohon)}<br><small class="muted">${esc(s.status_pemohon)}</small></td>
      <td>${esc(s.prodi)}</td><td>${tglIndo(s.tanggal_surat)}${s.tanggal_surat > INFO.hari_ini ? '<br><small class="badge badge-menunggu">hari berikutnya</small>' : ''}</td>
      <td>${kodeJenis(s)}</td><td>${esc(rangkum(s.keperluan, 70))}</td>
      <td><a class="btn btn-kecil btn-utama" href="#surat/${s.id}">Periksa</a></td></tr>`).join('')}</table>`
    : '<p class="muted">Tidak ada permohonan yang menunggu.</p>'}</div>
  <div class="card"><h2>Nomor terbit terakhir</h2>
  ${d.terbaru.length ? `<table class="tabel"><tr><th>Nomor surat</th><th>Tgl surat</th><th>Keperluan</th><th>Pemohon</th></tr>
    ${d.terbaru.map((s) => `<tr><td><a href="#surat/${s.id}"><b>${esc(s.nomor_surat)}</b></a></td><td>${tglIndo(s.tanggal_surat)}</td><td>${esc(rangkum(s.keperluan, 70))}</td><td>${esc(s.nama_pemohon)}</td></tr>`).join('')}</table>`
    : '<p class="muted">Belum ada.</p>'}</div>`;
}

// ---------------------------------------------------------------- DAFTAR PERMOHONAN
async function halDaftar(_, q) {
  const status = q.get('status') || 'menunggu', cari = q.get('q') || '';
  await muatCepat('daftarSurat', { status, q: cari }, (list) => gambarDaftar(list, status, cari), tandaSegar);
}
function gambarDaftar(list, status, cari) {
  const pil = { menunggu: 'Menunggu', disetujui: 'Disetujui', ditolak: 'Ditolak', dibatalkan: 'Dibatalkan', semua: 'Semua' };
  isi.innerHTML = `<h1>Permohonan Nomor Surat</h1>
  <form class="card inline-form" id="f">
    <label>Status <select name="status">${Object.entries(pil).map(([k, v]) => `<option value="${k}" ${k === status ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
    <label>Cari <input name="q" value="${esc(cari)}" placeholder="nama, keperluan, nomor, kode lacak"></label>
    <button class="btn">Tampilkan</button></form>
  <div class="card">${list.length ? `<table class="tabel"><tr><th>Diajukan</th><th>Pemohon</th><th>Prodi</th><th>Tgl surat</th><th>Jenis</th><th>Keperluan</th><th>Status</th><th>Nomor</th><th></th></tr>
    ${list.map((s) => `<tr><td>${esc(s.dibuat_at)}${s.sumber === 'langsung' ? '<br><small class="muted">dibuat langsung</small>' : ''}</td>
      <td>${esc(s.nama_pemohon)}</td><td>${esc(s.prodi)}</td><td>${tglIndo(s.tanggal_surat)}</td><td>${kodeJenis(s)}</td>
      <td>${esc(rangkum(s.keperluan, 60))}</td><td>${labelStatus(s.status)}</td><td>${esc(s.nomor_surat)}</td>
      <td><a class="btn btn-kecil" href="#surat/${s.id}">Buka</a></td></tr>`).join('')}</table>` : '<p class="muted">Tidak ada data.</p>'}</div>`;
  document.getElementById('f').onsubmit = (e) => {
    e.preventDefault();
    const d = dataForm(e.target);
    pergi('#permohonan?' + new URLSearchParams(d));
  };
}

// ---------------------------------------------------------------- DETAIL SURAT
async function halSurat(id) {
  const { surat: s, pratinjau: p, log } = await api('detailSurat', { id });
  const bisaUbah = s.status === 'menunggu' || s.status === 'disetujui';
  isi.innerHTML = `<p><a href="#permohonan">← Daftar permohonan</a></p>${ambilFlash()}
  <div class="baris-judul"><h1>${s.sumber === 'langsung' ? 'Surat (dibuat langsung)' : 'Permohonan'} <span class="kode">${esc(s.kode_lacak)}</span></h1>${labelStatus(s.status)}</div>
  ${s.status === 'disetujui' ? `<div class="card"><div class="muted">Nomor surat</div><div class="nomor-besar">${esc(s.nomor_surat)}</div>
    <small class="muted">Diterbitkan oleh ${esc(s.diproses_oleh || '-')} pada ${esc(s.diproses_at)}</small>
    <form id="f-ganti">${htmlNomorManual('Ganti nomor surat ini')}<div class="aksi"><button class="btn">Ganti Nomor</button></div></form></div>` : ''}
  ${p ? (p.galat ? `<div class="card card-peringatan"><b>Belum dapat diberi nomor:</b> ${esc(p.galat)}</div>`
    : `<div class="card card-info">Bila disetujui sekarang, nomor yang akan diterbitkan: <b>${esc(p.nomor_surat)}</b> <small class="muted">(${CARA[p.cara]})</small></div>`) : ''}
  ${s.status === 'disetujui' && (INFO.template || []).length ? `<div class="card card-info" id="kartu-dokumen"><h2>Dokumen surat</h2>
    <p>Pilih <b>Format surat</b> dan lengkapi isiannya pada formulir di bawah, lalu klik <b>Buat Dokumen Word</b>. Isian ikut tersimpan.</p>
    <div class="aksi"><button type="button" class="btn btn-utama" id="buat-dokumen">📄 Buat Dokumen Word (.docx)</button>
    ${s.dokumen ? `<a class="btn" href="https://drive.google.com/file/d/${encodeURIComponent(s.dokumen)}/view" target="_blank" rel="noopener">Arsip terakhir di Google Drive</a>` : ''}</div>
    <div id="hasil-dokumen"></div></div>` : ''}
  <div class="card"><form id="f">
  ${bisaUbah ? `${formSuratHtml(INFO, s, { saran: s.status === 'menunggu' ? (s.jenis_saran || 'Periksa kembali jenis surat sebelum menyetujui.') : '' })}
    <label>Catatan admin (alasan penolakan / catatan perubahan — terlihat oleh pemohon)
      <textarea name="catatan_admin" rows="2">${esc(s.catatan_admin)}</textarea></label>
    ${s.status === 'menunggu' ? htmlNomorManual() : ''}
    <div class="aksi">${s.status === 'menunggu'
      ? `<button class="btn btn-utama" value="setujui">✔ Simpan &amp; Setujui (terbitkan nomor)</button>
         <button class="btn" value="simpan">Simpan perubahan saja</button>
         <button class="btn btn-bahaya" value="tolak" formnovalidate>✘ Tolak</button>`
      : `<button class="btn btn-utama" value="simpan">Simpan perubahan</button>
         <button class="btn btn-bahaya" value="batalkan" formnovalidate>Batalkan nomor</button>`}</div>`
    : `<dl class="detail">
      <dt>Pemohon</dt><dd>${esc(s.nama_pemohon)} (${esc(s.status_pemohon)}) ${esc(s.kontak)}</dd>
      <dt>Prodi</dt><dd>${esc(s.prodi)}</dd><dt>Tanggal surat</dt><dd>${tglIndo(s.tanggal_surat)}</dd>
      <dt>Jenis</dt><dd>${esc(s.kode_jenis + ' — ' + s.uraian_jenis)}</dd><dt>Keperluan</dt><dd>${esc(s.keperluan)}</dd>
      <dt>Ditujukan kepada</dt><dd>${esc(s.tujuan)}</dd><dt>Atas nama</dt><dd>${esc(s.atas_nama || '-')}</dd>
      <dt>Catatan admin</dt><dd>${esc(s.catatan_admin || '-').replace(/\n/g, '<br>')}</dd></dl>
      <div class="aksi"><button class="btn" value="buka">Buka kembali permohonan</button></div>`}
  </form></div>
  ${log.length ? `<div class="card"><h2>Riwayat</h2><table class="tabel">${log.map((l) => `<tr><td>${esc(l.waktu)}</td><td>${esc(l.pengguna)}</td><td>${esc(l.aksi)}</td><td>${esc(l.detail)}</td></tr>`).join('')}</table></div>` : ''}`;

  const thn = () => ((document.querySelector('#f [name=tanggal_surat]') || {}).value || s.tanggal_surat || INFO.hari_ini).slice(0, 4);
  pasangRiwayatIsian(document.getElementById('f'));
  const tDok = document.getElementById('buat-dokumen');
  if (tDok) tDok.onclick = async () => {
    const d = dataForm(document.getElementById('f'));
    const hasil = document.getElementById('hasil-dokumen');
    hasil.innerHTML = '';
    if (!d.template_id) {
      hasil.innerHTML = alertHtml('Pilih <b>Format surat</b> pada formulir di bawah lebih dulu.');
      document.querySelector('#f [name=template_id]').focus();
      return;
    }
    try {
      const h = await sibuk(tDok, () => api('buatDokumen', { id: s.id, template_id: Number(d.template_id), isian: d.isian || {} }));
      unduhBase64(h.base64, h.nama_file, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      hasil.innerHTML = `<p>✔ <b>${esc(h.nama_file)}</b> diunduh. <a href="${esc(h.url)}" target="_blank" rel="noopener">Buka arsip di Google Drive</a>.</p>`
        + (h.kosong.length ? `<p class="alert alert-galat">Isian berikut masih kosong di dokumen: <b>${h.kosong.map(esc).join(', ')}</b>. Lengkapi lalu klik Buat Dokumen lagi, atau isi langsung di Word.</p>` : '');
    } catch (e) {
      if (e.kode === 'SESI') return keluar(e.message);
      hasil.innerHTML = alertHtml(esc(e.message));
    }
  };
  if (s.status === 'menunggu') { pasangTebakJenis(document.getElementById('f')); pasangNomorManual(document.getElementById('f'), thn); }
  const fg = document.getElementById('f-ganti');
  if (fg) {
    pasangNomorManual(fg, () => s.tanggal_surat.slice(0, 4));
    saatKirim(fg, async (d) => {
      if (!d.nomor_manual) throw new Error('Isi atau pilih nomor baru.');
      if (!confirm(`Ganti nomor ${s.nomor_surat} menjadi nomor ${d.nomor_manual}? Nomor lama menjadi nomor kosong yang dapat dipakai surat lain.`)) return;
      const h = await api('gantiNomor', { id: s.id, nomor_manual: d.nomor_manual });
      flash(`Nomor diganti menjadi <b>${esc(h.nomor_surat)}</b>.`);
      pergi('#surat/' + s.id);
    });
  }
  saatKirim(document.getElementById('f'), async (d, aksi) => {
    if (aksi === 'tolak') {
      if (!d.catatan_admin) throw new Error('Isi alasan penolakan pada kolom catatan admin.');
      if (!confirm('Tolak permohonan ini?')) return;
      await api('tolak', { id: s.id, catatan: d.catatan_admin });
      flash('Permohonan ditolak.');
    } else if (aksi === 'batalkan') {
      if (!confirm('Batalkan nomor ini? Nomor menjadi nomor kosong yang dapat dipakai surat lain (jenis & tanggal apa pun).')) return;
      await api('batalkan', { id: s.id });
      flash(`Nomor ${esc(s.nomor_surat)} dibatalkan dan menjadi nomor kosong yang dapat dipakai surat lain.`);
    } else if (aksi === 'buka') {
      await api('bukaKembali', { id: s.id });
      flash('Permohonan dibuka kembali dan berstatus menunggu.');
    } else {
      if (aksi !== 'setujui') delete d.nomor_manual;
      const r = await api('simpanSurat', { id: s.id, data: d, setujui: aksi === 'setujui' });
      flash(aksi === 'setujui' ? `Permohonan disetujui. Nomor surat: <b>${esc(r.nomor_surat)}</b>` : 'Perubahan disimpan.');
    }
    pergi('#surat/' + s.id);
  });
}

// ---------------------------------------------------------------- BUAT LANGSUNG
async function halBuat() {
  isi.innerHTML = `<h1>Buat Nomor Surat Langsung</h1>
  <p class="muted">Nomor langsung diterbitkan tanpa melalui permohonan. Untuk tanggal mundur, sistem otomatis memakai nomor cadangan yang masih kosong pada tanggal/bulan tersebut.</p>
  <div class="card"><form id="f">${formSuratHtml(INFO, { nama_pemohon: SAYA.nama, status_pemohon: 'Tendik' })}
    <label>Catatan (opsional) <textarea name="catatan_admin" rows="2"></textarea></label>
    ${htmlNomorManual()}
    <div class="aksi"><button class="btn btn-utama">Terbitkan Nomor</button></div></form></div>`;
  pasangTebakJenis(document.getElementById('f'));
  pasangRiwayatIsian(document.getElementById('f'));
  pasangNomorManual(document.getElementById('f'), () => (document.querySelector('#f [name=tanggal_surat]').value || INFO.hari_ini).slice(0, 4));
  saatKirim(document.getElementById('f'), async (d) => {
    const r = await api('buatLangsung', { data: d });
    flash(`Nomor surat berhasil dibuat: <b>${esc(r.nomor_surat)}</b>` + (d.template_id ? ' — klik <b>Buat Dokumen Word</b> untuk mengunduh suratnya.' : ''));
    pergi('#surat/' + r.id);
  });
}

// ---------------------------------------------------------------- BUKU AGENDA
async function halAgenda(_, q) {
  const f = { tahun: q.get('tahun') || INFO.hari_ini.slice(0, 4), bulan: q.get('bulan') || '0', prodi: q.get('prodi') || '', jenis_id: q.get('jenis_id') || '0' };
  await muatCepat('agenda', f, (d) => gambarAgenda(d, f), tandaSegar);
}
function gambarAgenda(d, f) {
  const opsi = (list, val) => list.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`).join('');
  isi.innerHTML = `<h1>Buku Agenda Surat Keluar</h1>
  <form class="card inline-form" id="f">
    <label>Tahun <select name="tahun">${opsi(d.tahun_ada.map((t) => [t, t]), f.tahun)}</select></label>
    <label>Bulan <select name="bulan">${opsi([[0, 'Semua']].concat(NAMA_BULAN.slice(1).map((b, i) => [i + 1, b])), f.bulan)}</select></label>
    <label>Prodi <select name="prodi">${opsi([['', 'Semua']].concat(INFO.prodi.map((p) => [p, p])), f.prodi)}</select></label>
    <label>Jenis <select name="jenis_id">${opsi([[0, 'Semua']].concat(d.jenis.map((j) => [j.id, j.kode])), f.jenis_id)}</select></label>
    <button class="btn">Tampilkan</button>
    <button class="btn" type="button" id="csv">⬇ Unduh CSV (Excel)</button>
  </form>
  <div class="card"><p class="muted">${d.rows.length} surat</p>
  <table class="tabel"><tr><th>Nomor surat</th><th>Tanggal</th><th>Keperluan</th><th>Ditujukan kepada</th><th>Atas nama</th><th>Prodi</th><th>Pemohon</th></tr>
  ${d.rows.map((r) => `<tr><td><a href="#surat/${r.id}"><b>${esc(r.nomor_surat)}</b></a></td><td>${tglIndo(r.tanggal_surat)}</td><td>${esc(r.keperluan)}</td>
    <td>${esc(r.tujuan)}</td><td>${esc(r.atas_nama)}</td><td>${esc(r.prodi)}</td><td>${esc(r.nama_pemohon)}</td></tr>`).join('')}</table></div>`;
  document.getElementById('f').onsubmit = (e) => { e.preventDefault(); pergi('#agenda?' + new URLSearchParams(dataForm(e.target))); };
  document.getElementById('csv').onclick = () => {
    const sel = (v) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const baris = [['No. Urut', 'Nomor Surat', 'Tanggal Surat', 'Jenis', 'Keperluan/Perihal', 'Ditujukan Kepada', 'Atas Nama', 'Prodi', 'Pemohon', 'Status Pemohon', 'Sumber', 'Diterbitkan']]
      .concat(d.rows.map((r) => [r.nomor_urut + (r.sisipan ? '.' + r.sisipan : ''), r.nomor_surat, r.tanggal_surat, r.kode_jenis + ' - ' + r.uraian_jenis,
        r.keperluan, r.tujuan, r.atas_nama, r.prodi, r.nama_pemohon, r.status_pemohon, r.sumber, r.diproses_at]));
    const blob = new Blob(['﻿' + baris.map((b) => b.map(sel).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `buku-agenda-surat-keluar-${f.tahun}${Number(f.bulan) ? '-' + f.bulan : ''}.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
  };
}

// ---------------------------------------------------------------- PETA NOMOR
async function halPeta(_, q) {
  const tahun = Number(q.get('tahun')) || Number(INFO.hari_ini.slice(0, 4));
  const bulan = Number(q.get('bulan')) || Number(INFO.hari_ini.slice(5, 7));
  await muatCepat('peta', { tahun, bulan }, (list) => gambarPeta(list, tahun, bulan), tandaSegar);
}
function gambarPeta(data, tahun, bulan) {
  // server lama mengirim array; versi baru { nomor, libur }
  const list = Array.isArray(data) ? data : data.nomor;
  const libur = {};
  (Array.isArray(data) ? [] : data.libur || []).forEach((x) => { libur[x.tanggal] = x.nama; });
  const perHari = {};
  list.forEach((s) => { (perHari[s.tanggal] = perHari[s.tanggal] || []).push(s); });
  Object.keys(libur).forEach((t) => { perHari[t] = perHari[t] || []; });
  const pakai = list.filter((s) => s.status === 'terpakai').length;
  isi.innerHTML = `<h1>Peta Nomor — ${NAMA_BULAN[bulan]} ${tahun}</h1>
  <form class="card inline-form" id="f">
    <label>Bulan <select name="bulan">${NAMA_BULAN.slice(1).map((b, i) => `<option value="${i + 1}" ${i + 1 === bulan ? 'selected' : ''}>${b}</option>`).join('')}</select></label>
    <label>Tahun <input type="number" name="tahun" value="${tahun}" min="2000" max="2100" style="width:7em"></label>
    <button class="btn">Tampilkan</button>
    <span class="muted">Terpakai: <b>${pakai}</b> · Cadangan kosong: <b>${list.length - pakai}</b></span>
  </form>
  <p class="legenda"><span class="chip chip-terpakai">terpakai</span> <span class="chip chip-cadangan">cadangan (kosong)</span> <span class="chip chip-cadangan chip-bekas">kosong, bekas surat lain</span>
    <span class="tanda-libur">tanggal merah</span> — Nomor kosong dipakai otomatis untuk permohonan bertanggal mundur, atau dapat dipilih lewat <i>Nomor manual</i>. Tanggal merah tidak diberi cadangan.</p>
  <div class="card">${list.length ? '' : '<p class="muted">Belum ada nomor pada bulan ini.</p>'}
  ${Object.keys(perHari).sort().map((t) => `<div class="peta-hari${libur[t] ? ' hari-libur' : ''}"><div class="peta-tgl">${tglIndo(t)}<br><small class="muted">${hariDari(t)}</small></div>
    <div class="peta-isi">${libur[t] ? `<div class="tanda-libur">Tanggal merah: ${esc(libur[t])}</div>` : ''}${kelompokPeta(perHari[t]).map(barisPeta).join('')}</div></div>`).join('')}</div>`;
  document.getElementById('f').onsubmit = (e) => { e.preventDefault(); pergi('#peta?' + new URLSearchParams(dataForm(e.target))); };
}

/** Gabungkan nomor cadangan yang berurutan menjadi satu baris (mis. 5942–5981). */
function kelompokPeta(list) {
  const hasil = [];
  list.forEach((s) => {
    const akhir = hasil[hasil.length - 1];
    // nomor bekas dibatalkan ditampilkan sendiri-sendiri beserta keterangannya
    if (s.status !== 'terpakai' && !s.catatan && akhir && akhir.grup && !akhir.catatan) { akhir.sampai = s.nomor; akhir.jumlah++; return; }
    hasil.push(s.status !== 'terpakai' ? Object.assign({}, s, { grup: true, sampai: s.nomor, jumlah: 1 }) : s);
  });
  return hasil;
}

/** Satu nomor (atau sekelompok nomor cadangan) pada Peta Nomor beserta keterangannya. */
function barisPeta(s) {
  const x = s.surat;
  if (s.status === 'terpakai' && !x) { // server versi lama: hanya ada keterangan singkat
    return `<div class="peta-baris"><a class="chip chip-terpakai" href="#surat/${s.surat_id}">${esc(s.nomor)}</a><div class="peta-ket">${esc(s.keterangan)}</div></div>`;
  }
  if (s.grup) {
    const label = s.jumlah > 1 ? `${s.nomor}–${s.sampai}` : s.nomor;
    if (s.catatan) return `<div class="peta-baris"><span class="chip chip-cadangan chip-bekas">${esc(label)}</span><span class="muted">Kosong — ${esc(s.catatan)} (dibatalkan / diganti, dapat dipakai surat lain)</span></div>`;
    return `<div class="peta-baris"><span class="chip chip-cadangan">${esc(label)}</span><span class="muted">Cadangan — belum dipakai${s.jumlah > 1 ? ` (${s.jumlah} nomor)` : ''}</span></div>`;
  }
  const untuk = [x.tujuan && 'Kepada: ' + x.tujuan, x.atas_nama && 'a.n. ' + x.atas_nama].filter(Boolean).map(esc).join(' · ');
  const oleh = [x.nama_pemohon, x.prodi].filter(Boolean).map(esc).join(' · ');
  return `<div class="peta-baris"><a class="chip chip-terpakai" href="#surat/${s.surat_id}">${esc(s.nomor)}</a>
    <div class="peta-ket"><a href="#surat/${s.surat_id}"><b>${esc(x.nomor_surat)}</b></a>${x.kode_jenis ? ` <span class="muted" title="${esc(x.uraian_jenis)}">(${esc(x.kode_jenis)} — ${esc(x.uraian_jenis)})</span>` : ''}
      <div>${esc(x.keperluan)}${x.tanggal_surat && x.tanggal_surat !== s.tanggal ? ` <small class="badge badge-menunggu">tgl surat ${tglIndo(x.tanggal_surat)}</small>` : ''}</div>
      ${untuk || oleh ? `<small class="muted">${[untuk, oleh && 'Pemohon: ' + oleh].filter(Boolean).join(' · ')}</small>` : ''}</div></div>`;
}

// ---------------------------------------------------------------- JENIS SURAT
async function halJenis(id) {
  const list = await api('jenisDaftar');
  const j = list.find((x) => x.id === Number(id)) || { aktif: 1 };
  const bidang = [...new Set(list.map((x) => x.bidang))];
  isi.innerHTML = `<h1>Jenis Surat &amp; Kode</h1>${ambilFlash()}
  <p class="muted">Kode jenis surat menjadi bagian ke-4 nomor surat, mis. <code>5979/071073/FT/<b>KL</b>/2026</code>. Jenis yang dinonaktifkan tidak muncul di formulir permohonan. Mengubah kode tidak mengubah nomor surat yang sudah terbit.</p>
  <div class="card"><h2>${j.id ? 'Ubah jenis surat' : 'Tambah jenis surat'}</h2>
  <form id="f" class="inline-form"><input type="hidden" name="id" value="${j.id || ''}">
    <label>Kode <input name="kode" required maxlength="20" value="${esc(j.kode)}" style="width:8em" placeholder="mis. AK.IIa"></label>
    <label>Uraian <input name="uraian" required value="${esc(j.uraian)}" style="min-width:18em"></label>
    <label>Bidang <input name="bidang" list="daftar-bidang" value="${esc(j.bidang)}"></label>
    <datalist id="daftar-bidang">${bidang.map((b) => `<option value="${esc(b)}">`).join('')}</datalist>
    <label>Contoh penggunaan <input name="contoh" value="${esc(j.contoh)}" style="min-width:16em"></label>
    <label style="flex-basis:100%">Kata kunci penebak otomatis (pisahkan dengan koma)
      <textarea name="kata_kunci" rows="2" placeholder="mis. penguji, sidang skripsi, ujian akhir">${esc(j.kata_kunci)}</textarea>
      <small>Bila kata/frasa ini muncul di keperluan permohonan, jenis ini disarankan otomatis. Frasa beberapa kata berbobot lebih besar; tambahkan <code>*angka</code> untuk bobot khusus, mis. <code>undangan*3</code>.</small></label>
    <label class="cek"><input type="checkbox" name="aktif" ${j.aktif ? 'checked' : ''}> Aktif</label>
    <button class="btn btn-utama">Simpan</button> ${j.id ? '<a href="#jenis">batal</a>' : ''}
  </form></div>
  <div class="card"><h2>Urutan jenis surat</h2>
  <p class="muted">Seret baris lewat pegangan <b>⠿</b> (atau pakai tombol ▲▼) untuk mengatur urutan. Urutan ini dipakai pada pilihan jenis surat di formulir admin;
  jenis dengan bidang yang sama sebaiknya diletakkan berdekatan agar tergabung dalam satu kelompok.</p>
  <div class="aksi-urutan" id="aksi-urutan" hidden><span>Urutan berubah.</span> <button class="btn btn-utama btn-kecil" id="simpan-urutan">Simpan Urutan</button> <a href="#jenis" id="batal-urutan">batal</a></div>
  <table class="tabel tabel-urut"><thead><tr><th></th><th>No</th><th>Kode</th><th>Uraian</th><th>Contoh penggunaan</th><th>Kata kunci</th><th>Bidang</th><th>Status</th><th></th></tr></thead>
  <tbody id="daftar-jenis">${list.sort((a, b) => a.urutan - b.urutan).map((x) => `<tr data-id="${x.id}" class="${x.aktif ? '' : 'nonaktif'}">
    <td class="pegangan" draggable="true" title="Seret untuk memindahkan">⠿</td><td class="no-urut"></td><td><b>${esc(x.kode)}</b></td><td>${esc(x.uraian)}</td><td>${esc(x.contoh)}</td><td><small class="muted">${esc(rangkum(x.kata_kunci, 80))}</small></td><td>${esc(x.bidang)}</td>
    <td>${x.aktif ? 'Aktif' : '<span class="muted">Nonaktif</span>'}</td>
    <td class="nowrap"><button type="button" class="btn btn-kecil" data-geser="-1" title="Naik" aria-label="Naikkan ${esc(x.kode)}">▲</button><button type="button" class="btn btn-kecil" data-geser="1" title="Turun" aria-label="Turunkan ${esc(x.kode)}">▼</button>
    <a class="btn btn-kecil" href="#jenis/${x.id}">Ubah</a></td></tr>`).join('')}</tbody></table></div>`;
  pasangUrutJenis(list);
  saatKirim(document.getElementById('f'), async (d) => {
    await api('jenisSimpan', { data: Object.assign(d, { aktif: !!d.aktif }) });
    INFO = null; lupakanInfo();
    flash('Jenis surat disimpan.');
    pergi('#jenis');
  });
}

/** Seret-lepas (drag & drop) + tombol naik/turun untuk mengatur urutan jenis surat. */
function pasangUrutJenis(list) {
  const tbody = document.getElementById('daftar-jenis');
  const kotak = document.getElementById('aksi-urutan');
  const awal = list.map((x) => x.id).join(',');
  const urutan = () => [...tbody.children].map((tr) => Number(tr.dataset.id));
  const segarkan = () => {
    [...tbody.children].forEach((tr, i) => { tr.querySelector('.no-urut').textContent = i + 1; });
    kotak.hidden = urutan().join(',') === awal;
  };
  segarkan();
  let seret = null;
  tbody.addEventListener('dragstart', (e) => {
    seret = e.target.closest('tr');
    if (!seret) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', seret.dataset.id);
    e.dataTransfer.setDragImage(seret, 20, 20);
    setTimeout(() => seret && seret.classList.add('diseret'), 0);
  });
  tbody.addEventListener('dragover', (e) => {
    if (!seret) return;
    e.preventDefault();
    const tr = e.target.closest('tr');
    if (!tr || tr === seret) return;
    const k = tr.getBoundingClientRect();
    tbody.insertBefore(seret, e.clientY > k.top + k.height / 2 ? tr.nextSibling : tr);
  });
  tbody.addEventListener('drop', (e) => e.preventDefault());
  tbody.addEventListener('dragend', () => { if (seret) seret.classList.remove('diseret'); seret = null; segarkan(); });
  tbody.addEventListener('click', (e) => {
    const b = e.target.closest('[data-geser]');
    if (!b) return;
    const tr = b.closest('tr');
    if (b.dataset.geser === '-1' && tr.previousElementSibling) tbody.insertBefore(tr, tr.previousElementSibling);
    if (b.dataset.geser === '1' && tr.nextElementSibling) tbody.insertBefore(tr.nextElementSibling, tr);
    segarkan();
    b.focus();
  });
  document.getElementById('batal-urutan').onclick = (e) => { e.preventDefault(); rute(); };
  const tombol = document.getElementById('simpan-urutan');
  tombol.onclick = async () => {
    try {
      await sibuk(tombol, () => api('jenisUrutkan', { ids: urutan() }));
      INFO = null; lupakanInfo();
      flash('Urutan jenis surat disimpan.');
      rute();
    } catch (err) { alert(err.message); }
  };
}

function unduhBase64(b64, nama, tipe) {
  const bin = atob(b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([u8], { type: tipe })), download: nama });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
function bacaFileBase64(file) {
  return new Promise((ok, gagal) => {
    const fr = new FileReader();
    fr.onload = () => ok(String(fr.result).split(',')[1] || '');
    fr.onerror = () => gagal(new Error('File tidak dapat dibaca.'));
    fr.readAsDataURL(file);
  });
}

/**
 * Isian yang pernah dipakai: saran nama (datalist) & isi otomatis data lain (NIDN, pangkat, …)
 * saat nama yang sama dipilih lagi.
 */
let RIWAYAT_ISIAN = null;
function pasangRiwayatIsian(form) {
  if (!form) return;
  const muat = () => (RIWAYAT_ISIAN = RIWAYAT_ISIAN || api('isianRiwayat').catch(() => []));
  const kunciNama = (k) => /^NAMA(?! PRODI)/.test(k);
  form.addEventListener('focusin', async (e) => {
    const el = e.target;
    if (!el.dataset || !el.dataset.kunci || el.tagName !== 'INPUT') return;
    const k = el.dataset.kunci, id = 'riwayat-' + k.replace(/[^A-Z0-9]+/gi, '-');
    if (el.getAttribute('list')) return;
    const nilai = [...new Set((await muat()).map((x) => x[k]).filter(Boolean))].slice(0, 50);
    if (!nilai.length) return;
    let dl = document.getElementById(id);
    if (!dl) { dl = document.createElement('datalist'); dl.id = id; document.body.appendChild(dl); }
    dl.innerHTML = nilai.map((v) => `<option value="${esc(v)}">`).join('');
    el.setAttribute('list', id);
  });
  form.addEventListener('change', async (e) => {
    const el = e.target;
    if (!el.dataset || !kunciNama(el.dataset.kunci || '') || !el.value.trim()) return;
    const lama = (await muat()).find((x) => x[el.dataset.kunci] === el.value.trim());
    if (!lama) return;
    form.querySelectorAll('[data-kunci]').forEach((x) => {
      if (x !== el && !x.value.trim() && lama[x.dataset.kunci] && !kunciNama(x.dataset.kunci) && !/JUDUL|TEMPAT|TANGGAL|KEGIATAN/.test(x.dataset.kunci)) x.value = lama[x.dataset.kunci];
    });
  });
}

// ---------------------------------------------------------------- FORMAT SURAT (TEMPLATE)
const TIPE_ISIAN = { teks: 'Teks singkat', panjang: 'Teks panjang', pilihan: 'Pilihan', otomatis: 'Otomatis dari data surat' };
async function halFormat(id) {
  const [daftar, jenis] = await Promise.all([api('templateDaftar'), api('jenisDaftar')]);
  const t = daftar.find((x) => x.id === Number(id));
  const opsiJenis = (v) => `<option value="">— tidak ditentukan —</option>` + jenis.filter((j) => j.aktif || j.id === v).sort((a, b) => a.urutan - b.urutan)
    .map((j) => `<option value="${j.id}" ${j.id === v ? 'selected' : ''}>${esc(j.kode + ' — ' + j.uraian)}</option>`).join('');
  isi.innerHTML = `<h1>Format Surat (Template)</h1>${ambilFlash()}
  <p class="muted">Unggah template surat dalam format <b>Word (.docx)</b>. Tulis bagian yang perlu diisi di dalam <b>kurung siku</b>, mis. <code>[NAMA DOSEN DAN GELAR]</code>, <code>[NIDN DOSEN]</code>,
  <code>[HAK CIPTA/HAK PATEN]</code> (garis miring = pilihan). Penanda berikut terisi otomatis: <code>[NOMOR]</code>, <code>[TAHUN]</code>, <code>[NOMOR SURAT]</code>, <code>[TANGGAL SURAT]</code>,
  <code>[NAMA PRODI]</code>, <code>[KEPERLUAN]</code>, <code>[TUJUAN]</code>, <code>[ATAS NAMA]</code>, <code>[NAMA PEMOHON]</code>, <code>[KODE JENIS]</code>. Kop, gaya huruf &amp; tata letak tetap seperti template.</p>
  ${t ? `<div class="card"><h2>Ubah: ${esc(t.nama)}</h2><form id="f-ubah">
    <div class="grid2"><label>Nama format * <input name="nama" required maxlength="150" value="${esc(t.nama)}"></label>
    <label>Jenis surat (kode nomor) <select name="jenis_id">${opsiJenis(t.jenis_id)}</select>
      <small>Bila diisi, permohonan dengan format ini otomatis memakai jenis tersebut.</small></label></div>
    <label class="cek"><input type="checkbox" name="aktif" ${t.aktif ? 'checked' : ''}> Aktif (tampil di formulir permohonan)</label>
    <h3>Isian</h3>
    <table class="tabel"><tr><th>Penanda di template</th><th>Label di formulir</th><th>Tipe</th><th>Pilihan (pisahkan dengan /)</th></tr>
    ${t.isian_semua.map((f, i) => `<tr><td><code>[${esc(f.kunci)}]</code></td>
      <td><input name="label_${i}" value="${esc(f.label)}" maxlength="100"></td>
      <td><select name="tipe_${i}">${Object.keys(TIPE_ISIAN).map((k) => `<option value="${k}" ${f.tipe === k ? 'selected' : ''}>${TIPE_ISIAN[k]}</option>`).join('')}</select></td>
      <td><input name="pilihan_${i}" value="${esc(f.pilihan.join(' / '))}" placeholder="hanya untuk tipe Pilihan"></td></tr>`).join('')}</table>
    <label>Ganti file template (opsional) <input type="file" name="berkas" accept=".docx">
      <small>Penanda dibaca ulang; pengaturan isian dengan penanda yang sama dipertahankan.</small></label>
    <div class="aksi"><button class="btn btn-utama">Simpan</button> <button type="button" class="btn" id="unduh-tpl">Unduh template</button> <a href="#format">batal</a></div>
  </form></div>` : `<div class="card"><h2>Tambah format surat</h2><form id="f-baru">
    <div class="grid2"><label>Nama format * <input name="nama" required maxlength="150" placeholder="mis. Surat Tugas HaKI / Paten"></label>
    <label>Jenis surat (kode nomor) <select name="jenis_id">${opsiJenis(0)}</select></label></div>
    <label>File template (.docx) * <input type="file" name="berkas" accept=".docx" required></label>
    <div class="aksi"><button class="btn btn-utama">Unggah</button></div></form></div>`}
  <div class="card"><h2>Daftar format surat</h2>
  ${daftar.length ? `<table class="tabel"><tr><th>Nama</th><th>Jenis</th><th>Isian</th><th>Status</th><th></th></tr>
    ${daftar.map((x) => `<tr class="${x.aktif ? '' : 'nonaktif'}"><td><b>${esc(x.nama)}</b></td>
      <td>${esc((jenis.find((j) => j.id === x.jenis_id) || {}).kode || '-')}</td>
      <td><small class="muted">${esc(x.isian_semua.map((f) => f.label + (f.otomatis ? ' (otomatis)' : '')).join(', '))}</small></td>
      <td>${x.aktif ? 'Aktif' : '<span class="muted">Nonaktif</span>'}</td><td><a class="btn btn-kecil" href="#format/${x.id}">Ubah</a></td></tr>`).join('')}</table>`
    : '<p class="muted">Belum ada format surat.</p>'}</div>`;
  const segarkan = () => { INFO = null; lupakanInfo(); };
  const fb = document.getElementById('f-baru');
  if (fb) saatKirim(fb, async (d) => {
    const file = fb.berkas.files[0];
    if (!file) throw new Error('Pilih file template (.docx).');
    const h = await api('templateSimpan', { data: { nama: d.nama, jenis_id: Number(d.jenis_id) || '', file_nama: file.name, file_base64: await bacaFileBase64(file) } });
    segarkan();
    flash('Template diunggah. Periksa label &amp; tipe setiap isian di bawah.');
    pergi('#format/' + h.id);
  });
  const fu = document.getElementById('f-ubah');
  if (fu) {
    saatKirim(fu, async (d) => {
      const file = fu.berkas.files[0];
      const data = { id: t.id, nama: d.nama, jenis_id: Number(d.jenis_id) || '', aktif: !!d.aktif,
        isian: t.isian_semua.map((f, i) => ({ kunci: f.kunci, label: d['label_' + i], tipe: d['tipe_' + i], pilihan: d['pilihan_' + i] })) };
      if (file) Object.assign(data, { file_nama: file.name, file_base64: await bacaFileBase64(file) });
      await api('templateSimpan', { data });
      segarkan();
      flash('Format surat disimpan.');
      pergi('#format/' + t.id);
    });
    document.getElementById('unduh-tpl').onclick = async (e) => {
      try { const h = await sibuk(e.target, () => api('templateUnduh', { id: t.id })); unduhBase64(h.base64, h.nama_file, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'); }
      catch (err) { alert(err.message); }
    };
  }
}

// ---------------------------------------------------------------- PENGGUNA
async function halPengguna() {
  const list = await api('penggunaDaftar');
  isi.innerHTML = `<h1>Pengguna (Admin &amp; Dekan)</h1>${ambilFlash()}
  <p class="muted">Admin: mengelola semua menu. Dekan: memeriksa, menyetujui, mengubah, menolak permohonan dan membuat nomor langsung.</p>
  <div class="card"><h2>Tambah pengguna</h2><form id="f" class="inline-form">
    <label>Username <input name="username" required></label><label>Nama lengkap <input name="nama" required></label>
    <label>Peran <select name="peran"><option value="admin">Admin</option><option value="dekan">Dekan</option></select></label>
    <label>Password <input type="password" name="password" required minlength="8"></label>
    <button class="btn btn-utama">Tambah</button></form></div>
  <div class="card"><table class="tabel"><tr><th>Username</th><th>Nama</th><th>Peran</th><th>Atur ulang password</th><th></th></tr>
  ${list.map((p) => `<tr><td>${esc(p.username)}</td><td>${esc(p.nama)}</td><td>${p.peran === 'admin' ? 'Admin' : 'Dekan'}</td>
    <td><form class="inline-form f-reset" data-id="${p.id}"><input type="password" name="password" placeholder="password baru" minlength="8" required><button class="btn btn-kecil">Simpan</button></form></td>
    <td>${p.id !== SAYA.id ? `<button class="btn btn-kecil btn-bahaya" data-hapus="${p.id}">Hapus</button>` : ''}</td></tr>`).join('')}</table></div>`;
  saatKirim(document.getElementById('f'), async (d) => { await api('penggunaTambah', { data: d }); flash('Pengguna ditambahkan.'); pergi('#pengguna'); });
  document.querySelectorAll('.f-reset').forEach((f) => saatKirim(f, async (d) => {
    await api('penggunaReset', { id: Number(f.dataset.id), password: d.password }); flash('Password diperbarui.'); pergi('#pengguna');
  }));
  document.querySelectorAll('[data-hapus]').forEach((b) => b.onclick = async () => {
    if (!confirm('Hapus pengguna ini?')) return;
    try { await sibuk(b, () => api('penggunaHapus', { id: Number(b.dataset.hapus) })); flash('Pengguna dihapus.'); pergi('#pengguna'); }
    catch (e) { alert(e.message); }
  });
}

// ---------------------------------------------------------------- PENGATURAN
async function halPengaturan(_, q) {
  const p = await api('pengaturanAmbil');
  isi.innerHTML = `<h1>Pengaturan Penomoran</h1>${ambilFlash()}<form id="f">
  <div class="card"><h2>Format nomor</h2><div class="grid2">
    <label>Kode universitas <input name="kode_universitas" value="${esc(p.kode_universitas)}" required></label>
    <label>Kode fakultas <input name="kode_fakultas" value="${esc(p.kode_fakultas)}" required></label></div>
    <p class="muted">Hasil: <code>5979/${esc(p.kode_universitas)}/${esc(p.kode_fakultas)}/KL/${p.tahun[0].tahun}</code></p></div>
  <div class="card"><h2>Nomor cadangan (spare) per hari</h2>
    <p class="muted">Setiap hari yang sudah lewat otomatis disimpankan sejumlah nomor kosong — baik ada permohonan maupun tidak — untuk melayani permohonan bertanggal mundur. Perubahan berlaku untuk hari-hari yang belum ditutup.</p>
    <div class="grid2">
      <label>Cadangan per hari kerja (Senin–Jumat) <input type="number" min="0" max="50" name="cadangan_hari_kerja" value="${esc(p.cadangan_hari_kerja)}"></label>
      <label>Cadangan hari Sabtu <input type="number" min="0" max="50" name="cadangan_sabtu" value="${esc(p.cadangan_sabtu)}"></label>
      <label>Cadangan hari Minggu <input type="number" min="0" max="50" name="cadangan_minggu" value="${esc(p.cadangan_minggu)}"></label></div>
    <label class="cek"><input type="checkbox" name="izinkan_sisipan" ${p.izinkan_sisipan ? 'checked' : ''}>
      Bila cadangan pada tanggal tsb habis, buat nomor sisipan (mis. <code>104.1</code>, <code>104.2</code>) agar urutan tetap sesuai tanggal</label>
    <label class="cek"><input type="checkbox" name="izinkan_besok" ${p.izinkan_besok ? 'checked' : ''}>
      Izinkan surat bertanggal <b>hari kerja berikutnya</b> (mis. Kamis → Jumat, Sabtu → Senin). Hari dengan jatah cadangan 0 dianggap libur dan dilewati.
      Saat nomor untuk hari berikutnya terbit, cadangan hari ini disisihkan lebih dulu agar urutan tetap sesuai tanggal.</label></div>
  <div class="card"><h2>Awal penomoran per tahun</h2>
    <p class="muted">Nomor urut dimulai ulang tiap tahun. Bila aplikasi mulai dipakai di tengah tahun, isi tanggal mulai dan nomor awal (lanjutan dari nomor manual terakhir + 1).
    Setelah nomor pertama tahun tsb terbit, keduanya hanya dapat <b>dimundurkan</b>: nomor awal diubah menjadi lebih kecil dari nomor terkecil yang sudah ada,
    dan tanggal mulai menjadi lebih awal (bersamaan dengan menurunkan nomor awal). Nomor di sela otomatis menjadi nomor cadangan — dibagi ke tanggal-tanggal
    yang ditambahkan sesuai jatah cadangan harian, sisanya pada tanggal mulai sebelumnya.</p>
    <table class="tabel"><tr><th>Tahun</th><th>Tanggal mulai</th><th>Nomor awal</th><th></th></tr>
    ${p.tahun.map((t) => `<tr><td><b>${t.tahun}</b></td>
      <td><input type="date" name="mulai_${t.tahun}" value="${esc(t.mulai)}" min="${t.tahun}-01-01" max="${t.terkunci ? esc(t.mulai) : t.tahun + '-12-31'}"></td>
      <td><input type="number" min="1" ${t.terkunci ? (t.nomor_terkecil > 1 ? `max="${t.nomor_terkecil - 1}"` : 'readonly') : ''} name="nomor_awal_${t.tahun}" value="${t.nomor_awal}"></td>
      <td>${t.terkunci ? `<span class="muted">Sudah ada nomor (terkecil: <b>${t.nomor_terkecil}</b>). ${t.nomor_terkecil > 1 ? `Nomor awal hanya dapat diubah menjadi ≤ ${t.nomor_terkecil - 1}` : 'Nomor awal sudah 1 sehingga tidak dapat diturunkan lagi'}; tanggal mulai hanya dapat dibuat lebih awal dari ${tglIndo(t.mulai)}.</span>` : ''}</td></tr>`).join('')}</table></div>
  <div class="aksi"><button class="btn btn-utama">Simpan Pengaturan</button></div></form>
  <div class="card" id="tanggal-merah"><h2>Tanggal merah</h2><div class="memuat">Memuat…</div></div>
  ${p.tahun.some((t) => t.terkunci) ? `<div class="card zona-bahaya"><h2>Reset penomoran</h2>
    <p>Gunakan bila tanggal mulai / nomor awal terlanjur salah padahal sudah ada nomor yang terbit. Semua nomor tahun yang dipilih
    (terpakai maupun cadangan) <b>dihapus</b>, lalu penomoran dimulai lagi dari tanggal mulai &amp; nomor awal baru di bawah.</p>
    <form id="f-reset">
      <div class="grid2">
        <label>Tahun <select name="tahun">${p.tahun.filter((t) => t.terkunci).map((t) => `<option value="${t.tahun}">${t.tahun} — ${t.terpakai} nomor terpakai</option>`).join('')}</select></label>
        <label>Tanggal mulai baru <input type="date" name="mulai" required></label>
        <label>Nomor awal baru <input type="number" name="nomor_awal" min="1" required placeholder="mis. 5980"></label>
      </div>
      <fieldset class="pilihan"><legend>Surat yang sudah bernomor pada tahun tsb</legend>
        <label class="cek"><input type="radio" name="mode" value="menunggu" checked> <span><b>Kembalikan ke status "menunggu"</b> tanpa nomor — data surat tetap ada dan dapat disetujui ulang untuk mendapat nomor baru.</span></label>
        <label class="cek"><input type="radio" name="mode" value="hapus"> <span><b>Hapus semua surat &amp; permohonan</b> bertanggal tahun tsb (mis. bila semuanya hanya data uji coba).</span></label>
      </fieldset>
      <label>Ketik <code id="teks-konfirmasi">RESET ${p.tahun.find((t) => t.terkunci).tahun}</code> untuk konfirmasi <input name="konfirmasi" required autocomplete="off"></label>
      <div class="aksi"><button class="btn btn-bahaya">Reset Penomoran</button></div>
    </form></div>` : ''}`;
  pasangTanggalMerah(document.getElementById('tanggal-merah'), Number(q.get('libur')) || p.tahun[0].tahun, p.tahun.map((t) => t.tahun));
  const fr = document.getElementById('f-reset');
  if (fr) {
    fr.tahun.onchange = () => {
      document.getElementById('teks-konfirmasi').textContent = 'RESET ' + fr.tahun.value;
      fr.mulai.min = fr.tahun.value + '-01-01'; fr.mulai.max = fr.tahun.value + '-12-31';
    };
    fr.tahun.onchange();
    saatKirim(fr, async (d) => {
      if (String(d.konfirmasi).trim().toUpperCase() !== 'RESET ' + d.tahun) throw new Error('Ketik RESET ' + d.tahun + ' pada kolom konfirmasi.');
      const t = p.tahun.find((x) => String(x.tahun) === d.tahun);
      const akibat = d.mode === 'hapus' ? 'SEMUA surat & permohonan bertanggal ' + d.tahun + ' akan DIHAPUS.'
        : t.terpakai + ' surat bernomor akan dikembalikan ke status menunggu tanpa nomor.';
      if (!confirm(`Reset penomoran ${d.tahun}?\n\nSemua nomor ${d.tahun} dihapus. ${akibat}\nPenomoran dimulai lagi ${tglIndo(d.mulai)} dari nomor ${d.nomor_awal}.\n\nTindakan ini tidak dapat dibatalkan.`)) return;
      const h = await api('resetPenomoran', { tahun: Number(d.tahun), mulai: d.mulai, nomor_awal: Number(d.nomor_awal), mode: d.mode, konfirmasi: d.konfirmasi });
      INFO = null; lupakanInfo();
      flash(`Penomoran ${d.tahun} direset: ${h.nomor_dihapus} nomor dihapus, ${h.surat} surat ${h.mode === 'hapus' ? 'dihapus' : 'dikembalikan ke status menunggu'}. Penomoran dimulai ${tglIndo(d.mulai)} dari nomor ${d.nomor_awal}.`);
      pergi('#pengaturan');
    });
  }
  saatKirim(document.getElementById('f'), async (d) => {
    for (const t of p.tahun.filter((x) => x.terkunci)) {
      const baru = Number(d['nomor_awal_' + t.tahun]), mulai = d['mulai_' + t.tahun] || t.mulai;
      const ubahMulai = mulai !== t.mulai, ubahNomor = baru !== t.nomor_awal;
      if (ubahMulai && !ubahNomor) throw new Error(`Untuk membuat tanggal mulai ${t.tahun} lebih awal, turunkan juga nomor awalnya agar tersedia nomor bagi tanggal-tanggal yang ditambahkan.`);
      if (!ubahNomor || baru >= t.nomor_terkecil) continue;
      const tempat = ubahMulai ? `dibagi ke tanggal ${tglIndo(mulai)} s.d. sebelum ${tglIndo(t.mulai)} sesuai jatah cadangan harian (sisanya pada ${tglIndo(t.mulai)})` : `pada ${tglIndo(t.mulai)}`;
      if (!confirm(`Ubah awal penomoran ${t.tahun}: nomor awal ${baru}${ubahMulai ? `, tanggal mulai ${tglIndo(mulai)}` : ''}?\n\nNomor ${baru}–${t.nomor_terkecil - 1} akan ditambahkan sebagai nomor cadangan, ${tempat}. Perubahan ini tidak dapat dibatalkan.`)) return;
    }
    await api('pengaturanSimpan', { data: {
      kode_universitas: d.kode_universitas, kode_fakultas: d.kode_fakultas,
      cadangan_hari_kerja: Number(d.cadangan_hari_kerja), cadangan_sabtu: Number(d.cadangan_sabtu), cadangan_minggu: Number(d.cadangan_minggu),
      izinkan_sisipan: !!d.izinkan_sisipan, izinkan_besok: !!d.izinkan_besok,
      tahun: p.tahun.map((t) => ({ tahun: t.tahun, mulai: d['mulai_' + t.tahun] || t.mulai, nomor_awal: Number(d['nomor_awal_' + t.tahun]) })),
    } });
    INFO = null; lupakanInfo();
    flash('Pengaturan disimpan.');
    pergi('#pengaturan');
  });
}

/** Kartu Tanggal merah di Pengaturan: daftar dari Google Calendar + tambahan manual. */
async function pasangTanggalMerah(kartu, tahun, pilihanTahun) {
  const muat = async () => {
    let d;
    try { d = await api('liburDaftar', { tahun }); } catch (e) { kartu.innerHTML = '<h2>Tanggal merah</h2>' + alertHtml(esc(e.message)); return; }
    kartu.innerHTML = `<h2>Tanggal merah ${tahun}</h2>
    <p class="muted">Tanggal merah (libur nasional &amp; cuti bersama) <b>tidak diberi nomor cadangan</b>, ditandai merah di Peta Nomor, dan dilewati saat menghitung
    "hari kerja berikutnya". Daftar diambil dari kalender <i>Hari libur di Indonesia</i> milik Google; hari peringatan yang bukan libur ikut tercantum tetapi nonaktif.
    Periksa kembali dengan SKB libur nasional &amp; cuti bersama, lalu centang/hapus centang bila perlu. Perubahan berlaku untuk hari yang belum diberi cadangan.</p>
    <div class="inline-form">
      <label>Tahun <select id="libur-tahun">${pilihanTahun.map((t) => `<option ${t === tahun ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      <button class="btn" type="button" id="libur-sinkron">⟳ Ambil dari Google Calendar</button>
      <span class="muted">${d.sinkron ? 'Terakhir diambil: ' + esc(d.sinkron) : 'Belum pernah diambil.'}</span>
    </div>
    ${d.rows.length ? `<table class="tabel"><tr><th>Libur?</th><th>Tanggal</th><th>Keterangan</th><th>Sumber</th><th></th></tr>
      ${d.rows.map((x) => `<tr class="${x.aktif ? '' : 'libur-nonaktif'}"><td><input type="checkbox" data-libur="${x.baris}" data-tgl="${esc(x.tanggal)}" ${x.aktif ? 'checked' : ''} aria-label="Tanggal merah ${esc(x.tanggal)}"></td>
        <td>${tglIndo(x.tanggal)} <small class="muted">${hariDari(x.tanggal)}</small></td><td>${esc(x.nama)}</td><td>${x.sumber === 'manual' ? 'Manual' : 'Google'}</td>
        <td>${x.sumber === 'manual' ? `<button class="btn btn-kecil btn-bahaya" type="button" data-hapus-libur="${x.baris}" data-tgl="${esc(x.tanggal)}">Hapus</button>` : ''}</td></tr>`).join('')}</table>`
      : '<p class="muted">Belum ada data tanggal merah untuk tahun ini. Klik "Ambil dari Google Calendar" atau tambahkan manual.</p>'}
    <form class="inline-form" id="f-libur"><label>Tambah tanggal merah <input type="date" name="tanggal" required min="${tahun}-01-01" max="${tahun}-12-31"></label>
      <label>Keterangan <input name="nama" required placeholder="mis. Cuti bersama / libur fakultas" maxlength="100"></label>
      <button class="btn">Tambah</button></form>`;
    kartu.querySelector('#libur-tahun').onchange = (e) => { tahun = Number(e.target.value); muat(); };
    const tSinkron = kartu.querySelector('#libur-sinkron');
    tSinkron.onclick = async () => {
      try { const h = await sibuk(tSinkron, () => api('liburSinkron', { tahun })); INFO = null; lupakanInfo(); alert(h.pesan); muat(); } catch (e) { alert(e.message); }
    };
    kartu.querySelectorAll('[data-libur]').forEach((c) => { c.onchange = async () => {
      c.disabled = true;
      try { await api('liburSimpan', { baris: Number(c.dataset.libur), tanggal: c.dataset.tgl, aktif: c.checked }); INFO = null; lupakanInfo(); muat(); }
      catch (e) { alert(e.message); c.checked = !c.checked; c.disabled = false; }
    }; });
    kartu.querySelectorAll('[data-hapus-libur]').forEach((b) => { b.onclick = async () => {
      if (!confirm('Hapus tanggal merah ini?')) return;
      try { await sibuk(b, () => api('liburSimpan', { baris: Number(b.dataset.hapusLibur), tanggal: b.dataset.tgl, hapus: true })); INFO = null; lupakanInfo(); muat(); } catch (e) { alert(e.message); }
    }; });
    saatKirim(kartu.querySelector('#f-libur'), async (f) => { await api('liburSimpan', { tanggal: f.tanggal, nama: f.nama }); INFO = null; lupakanInfo(); muat(); });
  };
  muat();
}

// ---------------------------------------------------------------- AKUN
async function halAkun() {
  isi.innerHTML = `<div class="card kecil"><h1>Ganti Password</h1><form id="f">
    <label>Password lama <input type="password" name="lama" required></label>
    <label>Password baru <input type="password" name="baru" required minlength="8"></label>
    <label>Ulangi password baru <input type="password" name="ulang" required minlength="8"></label>
    <div class="aksi"><button class="btn btn-utama">Simpan</button></div></form></div>`;
  saatKirim(document.getElementById('f'), async (d) => {
    if (d.baru !== d.ulang) throw new Error('Konfirmasi password tidak sama.');
    await api('gantiPassword', { lama: d.lama, baru: d.baru });
    flash('Password berhasil diganti.');
    pergi('#dasbor');
  });
}

rute();
