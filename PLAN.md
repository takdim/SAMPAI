# Rencana Implementasi SAMPAI

Sumber: `prd.md` (v1.0), 17 layar Stitch + `sampai_design_system.md` + logo, skill `antislop` + `antislop-ui`.
Status: **disetujui dengan penyesuaian (18 Des 2026). Tahap 0 sampai 9 selesai dikerjakan; lihat bagian Hasil verifikasi.**

---

## Perubahan 19 Des 2026: Penyelarasan dengan Perlinsos Digital

Posisi produk: **"Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai."**
1. **"Sasaran tervalidasi" → "Daftar penerima dari Perlinsos (data simulasi)"**: tidak ada logika cek kelayakan di SAMPAI. Ditambah fitur **Impor daftar penerima layak** (`/api/perlinsos-mock`, komentar produksi lewat SPLP, tanpa NIK) yang otomatis membuat paket + QR per penerima.
2. **"Usulkan warga layak" → arahkan ke Perlinsos**: tidak ada tabel `citizen_reports` maupun tipe `usulan_warga_layak` (repo memakai `disputes`). Halaman `/warga/sanggah` menampilkan kartu informasi dengan tombol **"Buka Perlinsos"** ke `https://perlinsos.kemensos.go.id/` (tab baru, label aksesibel) dan catatan bantuan Agen Perlinsos RT/RW. Kategori sanggah penyaluran: *Paket belum sampai*, *Isi paket tidak sesuai*, dan *Penerima sudah pindah domisili* (`PINDAH_DOMISILI`).
3. **Layar 17 "Input Data Warga" → "Data Alamat Pengantaran"**: hanya melengkapi lokasi rumah & patokan penerima yang sudah ada di daftar Perlinsos (tanpa kolom NIK dan tanpa kolom kelayakan/kondisi ekonomi). Tersedia untuk Admin Dinsos (`/dinsos/penerima`) dan Petugas Kelurahan (`/petugas/alamat`). Indikator *Alamat lengkap* / *Alamat belum diisi*; paket hanya bisa masuk status `DALAM_PENGANTARAN` bila lokasi rumah sudah diisi.

---

## Perubahan 18 Des 2026: Firebase diganti MySQL

Atas permintaan tim, Firebase dihapus seluruhnya dan diganti **MySQL** (lokal: Laragon MySQL 8). Konsekuensinya:
- Login: akun di tabel `users`, kata sandi hash scrypt, token HMAC per tab (pengganti Firebase Auth).
- Aturan akses: ditegakkan Route Handler + state machine domain di server (pengganti Security Rules). Trigger MySQL menolak UPDATE/DELETE pada `handover_logs` dan `access_logs`.
- Real-time: sinkronisasi bertahap tiap 3 detik berdasarkan kolom `seq` (pengganti `onSnapshot`).
- Seed MySQL memakai 2.000 paket (tidak ada lagi kuota tulis harian), sama dengan Mode Demo.
- Deploy ke Vercel butuh MySQL yang bisa diakses dari internet.

Bagian di bawah ini adalah keputusan awal; poin tentang Firebase/Spark tidak berlaku lagi.

## Keputusan final

| # | Keputusan |
| :-- | :-- |
| D1 | Mulai dengan **Mode Demo lokal**, tetapi integrasi asli (Firebase Auth + Firestore, Gemini) disiapkan sejak awal. Mode Demo tetap tersedia sebagai cadangan saat pitching (bisa dipilih saat runtime). |
| D2 | Gemini dipanggil lewat **Next.js Route Handler** (key hanya di server). Deploy ke **Vercel Hobby**. Firebase **hanya Auth + Firestore (paket Spark)**. Tidak memakai layanan apa pun yang butuh paket Blaze (tanpa Cloud Functions, tanpa Cloud Storage, tanpa App Hosting). |
| D3 | Layar 17 hanya input **data simulasi**, **tanpa kolom NIK**, berlabel "Data simulasi". |
| D4 | Skill dipasang khusus di project ini (`.claude/skills/`). **Hanya `antislop` + `antislop-ui`**; `find-skills` **tidak** dipasang. Isi antislop dibaca dulu sebelum dipakai. |

### Konsekuensi teknis dari paket Spark
- **Foto bukti terima** tidak disimpan di Cloud Storage (butuh Blaze). Foto dikompres di perangkat (maks. ±640 px, JPEG) lalu disimpan di koleksi terpisah `proof_photos/{packageId}` yang hanya bisa dibaca Admin Dinsos.
- **Penanda terlambat** dihitung saat data dibaca (tanpa scheduler/Cloud Functions): paket dianggap terlambat bila lebih dari 24 jam di satu tahap setelah `KELUAR_GUDANG`.
- **Deteksi anomali** berjalan di sisi aplikasi (aturan deterministik) dan hasilnya disimpan oleh sesi Admin Dinsos.
- **Akses publik warga** (cek status, sanggah, chatbot) lewat Route Handler dengan Firebase Admin SDK (service account di env server Vercel), sehingga koleksi Firestore tidak perlu dibuka untuk publik.

### Data seed
- **Mode Demo lokal: 2.000 paket.**
- **Firestore: ±300 paket** (agar total tulis jauh di bawah kuota harian Spark 20.000 tulis/hari).
- Seluruh angka dashboard **dihitung dari data**, tidak ada angka yang ditulis mati.

### Aturan bahasa
- Kata berikut **tidak dipakai** di UI, kode, komentar, maupun data seed: "hilang", "tertahan", "diselundupkan", "wakil", "OTP". Dicek otomatis dengan `npm run check:kata`.
- Penerima tidak di rumah → satu-satunya aksi adalah **"Jadwalkan ulang"** (tidak ada opsi penerimaan oleh orang lain).

---

## Dua keunggulan wajib

### K1 — Aksesibilitas (WCAG 2.2 AA)
- Kontras warna lulus AA (amber `#FFC233` hanya sebagai latar dengan teks gelap, tidak sebagai warna teks).
- Semua tombol ikon punya `aria-label`; status tidak hanya dibedakan dengan warna (selalu ada teks/ikon).
- Navigasi keyboard penuh: tautan "Lewati ke konten", urutan fokus logis, cincin fokus terlihat, dialog bisa ditutup dengan Esc.
- Target sentuh minimal **48 px** (aksi utama petugas 56 px).
- Pengumuman perubahan penting lewat `aria-live` (hasil scan, sinkronisasi, status paket).
- **Text-to-speech** (Web Speech API, `id-ID`) di halaman warga: tombol "Bacakan" pada status paket dan jawaban asisten.
- **Mode Tampilan Sederhana untuk lansia**: huruf lebih besar, satu kolom, langkah sedikit, kontras tinggi; tersimpan di perangkat.
- Menghormati `prefers-reduced-motion`.
- Target **Lighthouse Accessibility ≥ 95** di halaman utama tiap modul.

### K2 — Pelindungan data pribadi (UU PDP No. 27/2022)
- **Data minimum**: tidak ada NIK di mana pun. Untuk cek status dengan 4 digit, yang disimpan hanya hash dari (4 digit + kelurahan + salt server).
- **Nama disamarkan** sejak data dibuat (`S*** (RT 03)`); nama lengkap tidak disimpan.
- **QR hanya berisi kode acak** `PKT-XXXX-XX`.
- **Security Rules berbasis peran** (users/{uid}.role): `handover_logs` & `access_logs` append-only, foto bukti hanya untuk Admin Dinsos, tidak ada akses baca publik ke koleksi.
- **Audit log akses data**: setiap kali Admin Dinsos membuka foto bukti, jejak paket, detail sanggah, atau mengunduh laporan, tercatat di `access_logs` dan bisa dilihat di Dashboard.
- **Halaman Privasi untuk warga** (`/warga/privasi`): data apa yang dikumpulkan, yang tidak, tujuan, lama simpan, dan cara mengajukan keberatan.
- **Foto wajah tidak disimpan**: verifikasi wajah hanya simulasi di perangkat; yang tersimpan hanya hasil (cocok/tidak + skor), bukan gambar.

---

## Tahapan kerja (satu commit kecil per tahap)

1. **Persiapan** — git, `.gitignore`, PLAN.md.
2. **Skill & arahan desain** — pasang `antislop` + `antislop-ui`, baca isinya, `DESIGN.md` dari design system Stitch, `readme2.md` (aturan project), referensi Stitch di `design/stitch/`.
3. **Fondasi** — Next.js (App Router) + TypeScript + Tailwind; token warna/tipografi/radius/motion dari `DESIGN.md`; font via `next/font`; manifest + service worker PWA.
4. **Domain & data** — tipe & state machine status paket, util WITA / angka Indonesia / penyamaran / kode paket, aturan terlambat & anomali (≥ 5 paket, radius 15 m, 60 menit), seed deterministik Makassar, `Repository` dengan adapter `LocalDemoRepo` (IndexedDB + BroadcastChannel) dan `FirebaseRepo` (Auth + Firestore `onSnapshot`).
5. **PWA Petugas** — login + ganti peran cepat (layar 9), gudang & cetak batch QR (12), scan + konfirmasi serah terima berantai (2), daftar antar prioritas (1), bukti terima (3), jadwal ulang (10), riwayat + antrean offline + Sinkronkan Sekarang (11).
6. **Dashboard Dinsos** — ringkasan KPI + progres kelurahan + peta (4), investigasi anomali (5), paket terlambat (13), kotak masuk sanggah (14), laporan CSV/PDF (15), input penerima simulasi (17), log akses data.
7. **Halaman Warga** — cek status (6) + TTS, sanggah (7), asisten AI (8), mode tampilan sederhana (16), halaman privasi.
8. **AI & Firebase** — Route Handler: cek foto (Gemini multimodal), ringkasan anomali, chat dengan function calling terbatas, status/sanggah warga; fallback deterministik berlabel jelas bila tanpa key; `firestore.rules`, `firebase.json`, `.env.example`, skrip seed Firestore (±300 paket + akun demo per peran).
9. **Verifikasi** — unit test (state machine, anomali, format, penyamaran), `next build`, cek kata terlarang, uji alur demo PRD §11 di browser (390 px & 1280 px, keyboard), Lighthouse Accessibility ≥ 95, checklist antislop-ui.

## Peta

Leaflet + tile OpenStreetMap sebagai bawaan (tanpa billing; tile CARTO kini meminta API key sehingga tidak dipakai). Google Maps dipakai otomatis bila `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` diisi, dan seluruh peta kembali ke Leaflet bila Google gagal dimuat atau kunci ditolak (`useGoogleMaps` di `src/lib/google-maps.ts`).

### Lokasi rumah penerima & rute antar (18 Des 2026)

Diadaptasi dari spesifikasi fitur (Firestore → MySQL, Security Rules → pemeriksaan peran di Route Handler):

1. **Pemilih lokasi** di Layar 17: pin tetap di tengah, peta yang digeser (jari, tetikus, panah, +/−). GPS dengan akurasi (minta rapikan bila > 30 m), pencarian alamat Places dibatasi Kota Makassar dengan session token, reverse geocoding saat peta berhenti (jeda 600 ms; tanpa Google: "Lokasi dipilih: lat, lng"). Patokan, kelurahan, RT/RW (dropdown) di bawah peta. "Simpan lokasi" mengunci pin dan menampilkan ringkasan.
2. **Validasi & akses:** lokasi wajib; di luar Makassar atau > 1 km dari pusat kelurahan perlu konfirmasi (diperiksa ulang di server). `recipient_locations` hanya dikirim ke Admin Dinsos dan agen pemegang paket; setiap pembukaan dicatat (`LIHAT_LOKASI_PENERIMA`). Peta ringkasan dikaburkan ±200 m. `lokasi_diverifikasi` menjadi true bila bukti terima ≤ 50 m dari pin.
3. **Rute antar** `/petugas/rute`: nearest-neighbor, urutan manual disimpan per petugas per hari, peta hanya titik bernomor (garis rute dihapus atas permintaan), tautan navigasi roda dua, titik hijau setelah diterima. Bukti terima ditolak bila kurir lebih dari 100 m dari pin rumah (`checkDeliveryDistance`, server + Mode Demo + form).
4. **Aksesibilitas:** peta bukan satu-satunya cara (GPS + kolom alamat; daftar rute lengkap tanpa peta), `aria-live` untuk alamat dan perubahan urutan, fokus keyboard dipindah ke bagian yang baru muncul, kontrol zoom 48 px.
5. **Seed v4:** semua penerima punya lokasi dan patokan fiktif berlabel simulasi. Skema berubah: jalankan `npm run db:setup -- --reset`.

Catatan: kunci Google belum diisi, sehingga jalur Google (pencarian, geocoding) baru diuji sampai kondisi gagal/kunci ditolak; jalur Leaflet diuji penuh.

## Penerapan antislop-ui terhadap desain Stitch

- Ikon sparkle (`auto_awesome`) untuk AI → ikon fungsional + teks "Analisis Gemini".
- Tidak ada animasi berulang tanpa pemicu; klaster anomali ditandai warna + label, bukan denyut terus-menerus.
- KPI hanya dari data; tidak ada delta tanpa periode pembanding.
- Semua tombol berfungsi; yang belum ada diberi label "Segera hadir".
- Gambar placeholder Stitch diganti logo & aset lokal berukuran tetap.
- State kosong / memuat / galat menyebut penyebab + langkah berikutnya.
- Badge pill hanya untuk status nyata.
- Kata "tertahan" pada desain Stitch diganti ("lebih dari 24 jam di satu tahap").

## Hasil verifikasi (18 Des 2026)

- `npm run check`: lint, typecheck, 20 unit test, cek kata terlarang lulus. `next build` lulus.
- Alur demo PRD §11 dijalankan di build produksi (Mode Demo): Gudang, Kelurahan, Agen (scan), bukti terima (verifikasi wajah simulasi, foto, GPS), lalu tab Dinsos berubah 85,6% ke 85,7% tanpa muat ulang dan diumumkan lewat aria-live.
- Antrean offline: jadwal ulang saat sinyal disimulasikan terputus masuk antrean, terkirim otomatis saat online.
- Asisten warga (mode tanpa Gemini): function calling ke data lokal berjalan, hanya data tersamar.
- Lighthouse Accessibility 100 di 7 halaman publik (/, /petugas/login, /warga, /warga/sanggah, /warga/asisten, /warga/privasi, /dinsos). Best Practices 96 karena favicon 404 (sudah diperbaiki setelah pengukuran).
- axe-core di halaman Dinsos (ringkasan, kejanggalan, terlambat, sanggah): temuan kontras sudah diperbaiki.

**Belum terverifikasi:** mode Firebase dan Gemini (menunggu .env.local), pemindaian QR dengan kamera sungguhan, axe-core pada halaman Petugas yang perlu login.

## Hasil verifikasi mode MySQL (18 Des 2026)

- 31 uji API lulus terhadap MySQL lokal (Laragon MySQL 8.0.30): urutan serah terima, penolakan transisi tidak sah (lompat tahap, kelurahan lain, wajah tidak cocok), token palsu/tanpa token, peran tanpa wewenang, login kata sandi, foto bukti hanya Dinsos dan tercatat di log akses oleh server, cek status warga (kode & 4 digit) tanpa hash/koordinat, sanggah warga, trigger menolak UPDATE/DELETE log, skema tanpa kolom NIK.
- Browser: serah terima gudang dan bukti terima agen lewat UI; dashboard Dinsos di tab lain berubah dalam 5 detik dan mengumumkan lewat aria-live.
- Gemini (gemini-3.5-flash-lite): pemeriksaan foto di server menandai foto yang bukan bukti serah terima; ringkasan kejanggalan, ringkasan laporan, dan asisten dengan function calling berjalan.
- Perbaikan dari pengujian: service worker tidak lagi meng-cache chunk tanpa hash (sebelumnya menyajikan kode lama), sinkronisasi langsung saat tab kembali terlihat, pengumuman hanya untuk bukti terima setelah dashboard dibuka, coba ulang Gemini untuk galat sementara, lokasi simulasi bawaan di lingkungan demo.
