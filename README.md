# SAMPAI

**Sistem Pelacakan Penyaluran Bansos dari gudang sampai ke tangan warga.**
Prototipe Makassar Hackathon 2026 (tema E-Governance) oleh Tim Rahasia Negara. Seluruh data adalah data simulasi Kota Makassar.

SAMPAI melengkapi sistem bansos nasional: **Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai.** Setiap paket punya kode acak tanpa NIK, setiap perpindahan tangan dipindai dengan titik GPS dan waktu WITA, dan kejanggalan terdeteksi otomatis.

## Hubungan dengan Perlinsos Digital

> "Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai."

- **Perlinsos Digital (Kemensos)** mengurus pendaftaran penerima, verifikasi kelayakan, verifikasi wajah, dan sanggah kelayakan.
- **SAMPAI** mengurus tahap penyaluran: mengimpor daftar penerima layak dari Perlinsos (pada prototipe ini lewat endpoint simulasi `/api/perlinsos-mock`, produksi lewat SPLP), melengkapi alamat pengantaran, menerbitkan paket ber-QR, mencatat serah terima gudang sampai tangan warga, mendeteksi kejanggalan dengan keputusan petugas (Human-in-the-Loop), serta menindaklanjuti sanggah penyaluran (*paket belum sampai*, *isi paket tidak sesuai*, dan *penerima sudah pindah domisili*).
- Halaman sanggah warga mengarahkan pendaftaran baru atau usulan warga layak langsung ke `https://perlinsos.kemensos.go.id/`.

| Antarmuka | Rute | Untuk |
| :-- | :-- | :-- |
| Aplikasi Petugas (PWA) | `/petugas` | Petugas Gudang, Petugas Kelurahan, Agen Perlinsos |
| Dashboard Dinsos | `/dinsos` | Admin Dinas Sosial |
| Halaman Warga | `/warga` | Warga penerima (simulasi kanal Lontara+) |
| Mobile Petugas (Expo Go) | `mobile/` (port `8081`) | Petugas Gudang, Petugas Kelurahan, Agen Perlinsos |
| Mobile Warga (Expo Go) | `mobile-warga/` (port `8082`) | Cek status, Scan QR, Lupa kode?, Asisten, Sanggah, Privasi, Tampilan Sederhana + TTS |

Dokumen terkait: [PRD](docs/prd.md) · [Rencana & keputusan](PLAN.md) · [Arah desain](DESIGN.md) · [Panduan agen](readme2.md)

## Menjalankan

Butuh Node.js 20 atau lebih baru.

```bash
npm install
npm run dev
```

Buka http://localhost:3000. Tanpa konfigurasi apa pun aplikasi berjalan di **Mode Demo lokal**: 2.000 paket simulasi dibuat di IndexedDB peramban. Buka Dashboard Dinsos di tab lain untuk melihat perubahan dari tab petugas secara langsung.

| Perintah | Fungsi |
| :-- | :-- |
| `npm run dev` | Server pengembangan |
| `npm run dev:hp` | Server pengembangan dengan HTTPS, untuk uji kamera dan GPS dari HP |
| `npm run build && npm start` | Build produksi (service worker PWA aktif di mode ini) |
| `npm run check` | Lint, typecheck, unit test, cek kata terlarang |
| `npm run db:setup` | Buat database MySQL, tabel, trigger, akun demo, dan 2.000 paket simulasi beserta lokasi rumah fiktif (`-- --reset` untuk membuat ulang; wajib sekali bila database dibuat sebelum fitur lokasi rumah) |

### Aplikasi Mobile di Expo Go (1 server backend, 2 app terpisah)

Kedua aplikasi mobile sama-sama terhubung ke **1 server backend Next.js + MySQL** di port **`3005`**, sehingga data selalu sinkron tanpa duplikasi database.

1. **Terminal 1 (Backend API + Web, port `3005`):**
   ```powershell
   npx next dev -H 0.0.0.0 -p 3005
   ```
   Pastikan **MySQL** (Laragon/XAMPP) sudah status **Running**. Cek alamat IPv4 Windows dengan `ipconfig` (contoh `192.168.1.7`).

2. **Terminal 2 (`SAMPAI Petugas`, port `8081`):**
   ```powershell
   cd mobile
   npm install
   npx expo login
   npm start
   ```

3. **Terminal 3 (`SAMPAI Warga`, port `8082`):**
   ```powershell
   cd mobile-warga
   npm install
   npm start
   ```

4. Buka **Expo Go** di Android/iOS (pastikan satu jaringan Wi-Fi dengan laptop). Di bagian pengaturan server pada masing-masing app, isi:
   ```text
   http://<IP-laptop>:3005
   ```
   lalu ketuk **Uji koneksi server** hingga tampil status hijau *(MySQL aktif)*.

### Uji dari HP di jaringan yang sama

1. Sambungkan HP ke Wi-Fi yang sama dengan laptop. Cari IP laptop dengan `ipconfig` (baris IPv4, mis. `192.168.1.35`). Bila Windows menanyakan izin jaringan untuk Node.js, izinkan di jaringan privat.
2. `npm run dev`, lalu buka `http://<IP-laptop>:3000` di HP. Halaman warga, Dinsos, login, dan input kode manual berjalan.
3. Kamera (scan QR), GPS, dan PWA hanya diizinkan peramban di alamat aman. Untuk menguji itu, hentikan `npm run dev` lalu jalankan `npm run dev:hp` dan buka `https://<IP-laptop>:3000`. Sertifikatnya buatan lokal, jadi HP menampilkan peringatan; pilih lanjutkan.

Alamat jaringan lokal (`192.168.*`, `10.*`, `172.*`) sudah diizinkan lewat `allowedDevOrigins` di `next.config.ts`.

## Alur demo 3 menit

1. **Gudang ke kelurahan.** `/petugas/login`, masuk cepat sebagai Petugas Gudang, scan atau ketik `PKT-7F3K-21`, konfirmasi. Keluar, masuk sebagai Petugas Kelurahan (Kel. Mangasa), scan paket yang sama.
2. **Antar ke rumah lansia.** Masuk sebagai Agen Perlinsos, scan `PKT-7F3K-21` untuk mengambil paket. Paket muncul paling atas di daftar antar (prioritas lansia). Buka "Antar & bukti": verifikasi wajah (simulasi), ambil foto, kirim.
3. **Dashboard Dinsos.** Di tab lain masuk sebagai Admin Dinsos. Angka tersalurkan naik dari 85,6% ke 85,7% begitu bukti terkirim. Klik peringatan klaster 12 paket di satu titik GPS (Kel. Tallo).
4. **Warga.** `/warga/asisten`, tanyakan `PKT-7F3K-21`, lalu coba "Ajukan sanggah". Cek status tanpa kode: 4 digit simulasi `4821` + Kel. Mangasa.

Sesi login Mode Demo berlaku per tab, jadi tab petugas dan tab Dinsos bisa dibuka bersamaan. Tombol "Atur ulang data demo" di halaman awal membuat ulang data simulasi.

## Menyambungkan MySQL dan Gemini

Data utama disimpan di **MySQL 8** (atau MariaDB 10.6+). Peramban tidak pernah terhubung langsung ke database: semua baca dan tulis lewat Route Handler Next.js yang memeriksa sesi dan peran.

1. Jalankan MySQL. Dengan Laragon: buka Laragon lalu klik **Start All** (bawaan: user `root` tanpa kata sandi di port 3306).
2. Salin `.env.example` menjadi `.env.local`, isi `DATABASE_URL`, `AUTH_SECRET` (minimal 32 karakter acak), `LOOKUP_SALT` (minimal 16 karakter acak), `DEMO_PASSWORD`, dan `GEMINI_API_KEY`.
3. `npm run db:setup` membuat database `sampai`, semua tabel, trigger append-only, akun demo per peran (email `<uid>@sampai.test`, misalnya `agen.mangasa.01@sampai.test`, kata sandi `DEMO_PASSWORD`), dan 2.000 paket simulasi. `-- --reset` membuat ulang dari awal.
4. `npm run dev`. Halaman awal menampilkan pilihan sumber data **Server MySQL** atau **Mode Demo lokal**, sehingga Mode Demo tetap tersedia sebagai cadangan saat pitching.

Tanpa `GEMINI_API_KEY`, fitur AI memakai aturan cadangan dan diberi label "mode tanpa Gemini". Model bawaan `gemini-3.5-flash-lite` (model 2.5 tidak tersedia untuk akun AI Studio baru).

Selama `DEMO_QUICK_LOGIN=1`, lokasi serah terima memakai lokasi simulasi di dekat titik tujuan (presentasi biasanya tidak dilakukan di Makassar); petugas tetap bisa beralih ke GPS perangkat. Bila `DEMO_QUICK_LOGIN` dimatikan, GPS perangkat menjadi bawaan.

### Deploy

Vercel Hobby tetap bisa dipakai, tetapi butuh MySQL yang bisa diakses dari internet (misalnya MySQL dari penyedia hosting atau layanan MySQL terkelola). Isi environment variable yang sama dengan `.env.local`, jalankan `npm run db:setup` sekali ke database tersebut, lalu matikan `DEMO_QUICK_LOGIN` setelah masa pitching.

## Arsitektur singkat

- **Next.js 15 (App Router) + TypeScript + Tailwind v4.** Satu basis kode untuk PWA mobile dan dashboard desktop. Token desain dari `DESIGN.md`.
- **Lapisan data** `src/lib/data`: satu kontrak `DataSource` dengan dua implementasi, `LocalDemoSource` (IndexedDB + BroadcastChannel) dan `ServerSource` (Route Handler + MySQL, sinkronisasi bertahap tiap 3 detik memakai kolom `seq`). Aturan serah terima dipakai bersama di `src/lib/domain/actions.ts`, sehingga server menolak transisi yang tidak sah walau permintaan dikirim di luar aplikasi.
- **Aturan domain** `src/lib/domain`: state machine status paket, terlambat lebih dari 24 jam per tahap, klaster GPS (minimal 5 paket, radius 15 m, 60 menit, kecuali posko), foto meragukan, lokasi jauh dari rumah, penyelesaian terlalu cepat.
- **Route Handler** `src/app/api`: `ai/cek-foto` (Gemini multimodal), `ai/ringkas`, `ai/laporan`, `ai/chat` (function calling terbatas), `auth/*` (scrypt + token HMAC per tab), `data` (sinkronisasi), `paket/aksi`, `paket/cek-foto`, `paket`, `anomali`, `sanggah/[id]`, `akses`, `foto`, `warga/status`, `warga/sanggah`, `status`.
- **Peta:** Leaflet + OpenStreetMap tanpa billing; otomatis memakai Google Maps bila `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` diisi, dan kembali ke Leaflet sendiri bila Google gagal (kunci ditolak, kuota habis, skrip diblokir). Kunci Google perlu Maps JavaScript API, Places API (New), dan Geocoding API, dibatasi per domain.
- **Lokasi rumah penerima** (tabel `recipient_locations`): dipilih di Layar 17 (`/dinsos/penerima`) dengan peta pin tengah, GPS dengan akurasi, pencarian alamat (bila ada kunci Google), atau tombol panah. Pin di luar Kota Makassar atau lebih dari 1 km dari pusat kelurahan wajib dikonfirmasi; server memvalidasi ulang. Lokasi ditandai terverifikasi bila bukti terima diambil dalam 50 m dari pin.
- **Rute antar** (`/petugas/rute`, khusus Agen Perlinsos): urutan nearest-neighbor dari posisi petugas, bisa diubah dengan tombol naik/turun, peta hanya berisi titik bernomor (tanpa garis), tautan Navigasi ke Google Maps per titik.
- **Batas jarak bukti terima:** bukti terima ditolak bila posisi kurir lebih dari 100 m dari pin rumah penerima (diperiksa di server dan di form). Lokasi simulasi di form hanya tersedia saat Masuk cepat (mode demo) aktif.
- **Offline:** antrean IndexedDB untuk serah terima, bukti terima, dan jadwal ulang, dengan tombol "Sinkronkan sekarang" dan sakelar simulasi sinyal terputus. Service worker menyimpan halaman yang pernah dibuka.

## Pelindungan data pribadi

- Tidak ada NIK di QR, di database, atau di peramban. Cek status dengan 4 digit memakai hash bergaram (salt di server).
- Nama penerima hanya disimpan tersamar (`S*** (RT 03)`). Formulir penerima simulasi tidak punya kolom NIK.
- Foto wajah tidak pernah diambil atau disimpan; hanya hasil verifikasi simulasi.
- Akses berbasis peran di server: pelaku setiap serah terima diambil dari sesi login, bukan dari isi permintaan. Trigger MySQL menolak UPDATE dan DELETE pada `handover_logs` dan `access_logs`. Foto bukti hanya untuk Admin Dinsos, dan setiap pembukaan foto dicatat oleh server.
- Setiap akses Admin Dinsos ke foto bukti, jejak paket, sanggah, dan laporan tercatat di Log akses data.
- Lokasi rumah hanya dikirim server ke Admin Dinsos dan ke agen yang sedang memegang paketnya (sampai akhir hari paket diterima). Petugas gudang, petugas kelurahan, dan halaman warga tidak menerimanya. Peta ringkasan Dinsos membulatkan titik ke kotak ±200 m. Setiap pembukaan lokasi tercatat di Log akses data. GPS petugas hanya diambil saat halaman rute atau bukti terima dibuka.
- Halaman privasi warga: `/warga/privasi`.

## Aksesibilitas

Target WCAG 2.2 AA: kontras warna AA, target sentuh minimal 48 px, label pada setiap kontrol, navigasi keyboard penuh dengan tautan "Lewati ke konten", pengumuman `aria-live` untuk hasil scan dan perubahan angka dashboard, text-to-speech bahasa Indonesia di halaman warga, dan Mode Tampilan Sederhana untuk lansia.

## Batasan prototipe

- Integrasi Dukcapil (SPLP), DTSEN, Lontara+, dan Bulog/PT Pos disimulasikan.
- Verifikasi wajah adalah simulasi; tidak ada pencocokan biometrik sungguhan.
- Mode Demo menyimpan data di peramban, sehingga log di mode ini tidak tahan ubah seperti di MySQL.
- Pembaruan dashboard di mode MySQL memakai polling bertahap tiap 3 detik, bukan push.
- Bukan layanan resmi pemerintah.
