# STATUS pengembangan SAMPAI

Audit 19 Des 2026, commit `1b5df54` (main, sama dengan GitHub). Audit ini tidak menambah fitur.

Lingkungan uji: Windows 11, Node 26, Laragon MySQL 8.0.30, build produksi Next.js di `localhost:3010` (salinan kerja terpisah agar `.next` server pengembangan tidak terganggu), peramban Chromium bawaan aplikasi Claude dengan lebar 375 px (ponsel) dan 1280 px (desktop).

## Hasil pemeriksaan otomatis

| Pemeriksaan | Hasil |
| :-- | :-- |
| `npm ci` (web) | Lulus. `npm ci` di `mobile/` lulus setelah diulang sekali (koneksi registry putus di unduhan pertama) |
| Lint (`eslint`) | Lulus, 0 masalah |
| Type-check web (`tsc --noEmit`) | Lulus |
| Type-check mobile (`mobile/`, `tsc --noEmit`) | Lulus |
| Unit test (`vitest`) | 40 dari 40 lulus (4 berkas: auth, domain, location, seed) |
| Cek kata terlarang + em dash (`npm run check:kata`) | Lulus di 128 berkas (`src`, `scripts`, `public`, README). Folder `mobile/` tidak ikut dicek skrip, jadi dicek manual dengan grep: bersih |
| Build produksi (`next build`) | Lulus, 37 halaman |
| `expo-doctor` (mobile) | 2 peringatan: properti `splash` di `app.json` ditolak skema Expo; peer dependency `expo-font` belum terpasang |
| Lighthouse Accessibility | 100 di 7 halaman publik: `/`, `/petugas/login`, `/warga`, `/warga/asisten`, `/warga/sanggah`, `/warga/privasi`, `/dinsos` (gerbang login) |
| Rahasia ter-commit | Tidak ada. Hanya `.env.example` (nilai kosong) yang dilacak git. Pencarian pola kunci (AIza…, `mysql://user:pass@`, `AUTH_SECRET=`, `GEMINI_API_KEY=`, kunci PEM) di seluruh histori: nihil. Tidak ada rahasia server berprefiks `NEXT_PUBLIC_` |
| NIK | Tidak ada kolom NIK di `sql/schema.sql`, seed, atau payload API (diperiksa dengan grep dan dari respons `/api/data`). Uji seed memastikan tidak ada angka 16 digit |

## ✅ Selesai dan sudah dites

| Fitur | Cara mengetes |
| :-- | :-- |
| Login per peran (gudang, kelurahan, agen, Dinsos) | Browser 375 px, login email + kata sandi di build produksi, keempat peran masuk ke beranda masing-masing |
| Serah terima berantai gudang → kelurahan → agen | Browser 375 px, kode `PKT-4G7Q-HC` diketik manual di `/petugas/scan` oleh tiap peran; status di MySQL berpindah `TERVALIDASI → KELUAR_GUDANG → DI_KELURAHAN → DALAM_PENGANTARAN` |
| Bukti terima (verifikasi wajah simulasi, foto, GPS, waktu WITA) | Browser 375 px, `/petugas/antar/PKT-4G7Q-HC`; tombol kirim terkunci sampai wajah cocok + foto ada; terkirim, status menjadi `DITERIMA_WARGA` |
| Batas jarak 100 m untuk bukti terima | Form menampilkan "± 5 m dari rumah penerima"; uji API 18 Des: bukti dari jarak 499 m ditolak (409) dan status paket tidak berubah; unit test `checkDeliveryDistance` |
| Pemeriksaan foto Gemini | Foto buram simulasi diunggah, Gemini menilai "Meragukan: foto sangat buram…", paket ditandai berkejanggalan |
| Kejanggalan + keputusan admin (Human-in-the-Loop) | Browser 1280 px, `/dinsos/anomali`: kejanggalan foto `PKT-4G7Q-HC` muncul; klik "Minta verifikasi ulang petugas", muncul "Tindak lanjut tercatat". Ringkasan Gemini untuk klaster GPS Kel. Tallo tampil |
| Cek status warga + jejak paket | Browser 375 px, `/warga`, kode `PKT-4G7Q-HC`: "Bantuan sudah tiba", nama tersamar `D*** (RT 06…)`, 5 langkah perjalanan dengan waktu WITA. Respons `/api/warga/status` tanpa koordinat |
| Akses berbasis peran di server (pengganti Security Rules) | `/api/data` tanpa token dan dengan token palsu: 401. Foto bukti diminta Petugas Gudang: 403. Uji 18 Des: transisi tidak sah (lompat tahap, kelurahan lain, wajah tidak cocok) ditolak server. Pembatasan login 10 kali per 10 menit per IP aktif (terpicu saat audit). Uji ulang 19 Des lewat `/api/data`: lokasi rumah 0 untuk gudang dan kelurahan, 6 untuk agen Mangasa (hanya paket yang dipegang), 2.003 untuk Dinsos; log akses dan sanggah hanya sampai ke Dinsos |
| Audit log akses data (`access_logs`, append-only) | Uji 18 Des: trigger MySQL menolak UPDATE/DELETE; pembukaan lokasi, foto, dan rute tercatat |
| Lokasi rumah: pemilih pin tengah, validasi, peta dikaburkan ±200 m | Browser 375 px (18 Des): geser peta, keyboard, peringatan di luar Makassar, simpan; validasi server; unit test `blurPoint` |
| Rute antar (`/petugas/rute`) | Browser 375 px (18 Des): urutan terdekat, naik/turun, urutan tersimpan, titik hijau setelah diterima |
| Cadangan Leaflet bila Google Maps gagal | Browser dengan kunci palsu (18 Des): Layar 17, dashboard, dan rute kembali ke Leaflet |
| Aksesibilitas halaman publik | Lighthouse 100 di 7 halaman (di atas); target 48 px pada kontrol zoom peta; fokus keyboard pada pemilih lokasi dan rute (18 Des) |
| Text-to-speech + mode tampilan sederhana warga | Tombol "Bacakan status" dan "Huruf besar" tampil di `/warga` (komponen `SpeakButton`, kelas mode sederhana di `globals.css`) |
| Login aplikasi mobile (Expo Go) | Dites pengguna di HP: login sebagai Agen Perlinsos ke server `http://192.168.1.7:3005` berhasil |

## 🟡 Selesai tapi BELUM dites ulang setelah PR #2 sampai #5

| Fitur | Catatan |
| :-- | :-- |
| Jadwalkan ulang (foto depan rumah, tanggal + sesi) | Dites 18 Des di Mode Demo, belum diulang di build sekarang |
| Antrean offline + "Sinkronkan sekarang" | Dites 18 Des di Mode Demo |
| Mode Demo lokal (IndexedDB) sebagai cadangan pitching | Pilihan sumber data masih ada di halaman awal; alurnya belum diulang |
| Sanggah warga → kotak masuk Dinsos → tindak lanjut (PR #2) | Kode ada (`/warga/sanggah`, `/dinsos/sanggah`, `dispute_messages`); belum diuji ulang di audit ini |
| Verifikasi ulang petugas untuk paket berkejanggalan (PR #2) | Keputusan admin tercatat; sisi agen (badge "Perlu verifikasi ulang" di rute) belum diuji di browser |
| Laporan CSV/PDF, paket terlambat, log akses, input penerima | Dites 18 Des; tidak diulang |
| Asisten warga (Gemini function calling) | Dites 18 Des |
| Pindai QR dengan kamera sungguhan | Belum pernah dites dengan kamera fisik (web maupun mobile) |
| Aplikasi mobile: scan, rute, bukti terima, jadwal ulang, antrean offline | Hanya login yang sudah dites |
| Aksesibilitas halaman yang perlu login (petugas, dashboard Dinsos) | Lighthouse tidak bisa masuk karena sesi per tab; axe-core belum dijalankan |
| Jalur Google Maps (pencarian alamat, geocoding) | Kunci belum diisi; hanya kondisi gagal yang dites |

## 🔴 Belum dikerjakan

| Item | Catatan |
| :-- | :-- |
| Deploy ke Vercel | Tidak ada konfigurasi Vercel. Mode MySQL butuh MySQL yang bisa diakses dari internet |
| Posisi produk "Perlinsos menentukan siapa yang berhak, SAMPAI memastikan bantuannya sampai" | Selesai (19 Des 2026): impor daftar penerima dari Perlinsos (simulasi), arahan pendaftaran/kelayakan ke Perlinsos di halaman warga, Layar 17 menjadi Data Alamat Pengantaran, teks Dashboard Dinsos, Privasi, dan README diperbarui |

### Penyesuaian Perlinsos Digital (19 Des 2026)

| Penyesuaian | Commit | Status & catatan |
| :-- | :-- | :-- |
| 1. "Sasaran tervalidasi" → "Daftar penerima dari Perlinsos (data simulasi)" | `a1f3a27` | Ditambah `src/lib/domain/perlinsos.ts`, `/api/perlinsos-mock` (komentar SPLP, tanpa NIK), panel impor di `/dinsos/penerima`. Tidak ditemukan logika cek kelayakan untuk dihapus. Enum internal `TERVALIDASI` tetap sesuai aturan `readme2.md`. |
| 2. "Usulkan warga layak" → arahkan ke Perlinsos | `c140e90` | Tidak ditemukan tabel `citizen_reports` maupun tipe `usulan_warga_layak` (repo memakai `disputes`). Ditambah kartu informasi + tautan tab baru ke `https://perlinsos.kemensos.go.id/` di `/warga/sanggah`, serta kategori `PINDAH_DOMISILI` ("Penerima sudah pindah domisili"). |
| 3. Layar 17 → "Data Alamat Pengantaran" | `a8c4ca1` | Komponen bersama `DeliveryAddressEditor`, akses Admin Dinsos (`/dinsos/penerima`) dan Petugas Kelurahan (`/petugas/alamat`), API `/api/paket/lokasi` (tanpa koordinat ke kelurahan di daftar), indikator *Alamat lengkap* / *Alamat belum diisi*. Aturan `DALAM_PENGANTARAN` wajib lokasi rumah ditegakkan di domain, Mode Demo, dan server. |

*Catatan pengujian:* `npm run check` (44/44 unit test, lint, typecheck, cek kata) lulus; uji alur langsung di browser (375 px dan 1280 px) untuk ketiga penyesuaian ini masih perlu dijalankan pada server aktif (lihat daftar di atas).
| Unit test aplikasi mobile | Belum ada berkas uji di `mobile/` |

## ⚠️ Bermasalah atau melanggar aturan

1. **Label "data simulasi" tidak lagi tampil di UI.** PR #3 menghapus semua pemakaian `SimBadge`; komponennya masih ada tetapi tidak dipakai di mana pun. Yang tersisa hanya potongan seperti alamat "(simulasi)" dan "simulasi Dukcapil". Ini bertentangan dengan aturan "semua data penerima diberi label data simulasi".
2. **Nama status berbeda dengan konteks terbaru.** Konteks: Disiapkan → Di gudang → Di kelurahan → Dalam pengantaran → Diterima, plus Dijadwalkan ulang dan Perlu ditinjau. Kode: Tervalidasi di gudang → Keluar gudang → Di kantor kelurahan → Dalam pengantaran → Diterima warga, plus Dijadwalkan ulang. "Perlu ditinjau" tidak ada sebagai status; kejanggalan ditandai lewat `has_anomaly`.
3. **Konteks menyebut Firebase, kode memakai MySQL.** Firebase diganti MySQL pada 18 Des atas keputusan tim (Firebase berbayar). Berkas `firestore.rules` sudah tidak ada; aturan akses ada di Route Handler. Konteks project perlu disamakan.
4. **4 digit NIK masih diminta di asisten warga.** Halaman cek status sudah mengganti tab 4 digit dengan "Scan QR" dan "Lupa kode?", tetapi `src/lib/chat.ts` dan `src/app/api/ai/chat/route.ts` masih meminta "4 digit terakhir NIK". Sementara Layar 17 menyebut kode cek 4 digit "menggantikan 4 digit terakhir NIK". Hanya hash bergaram yang disimpan, tetapi teksnya tidak konsisten.
5. **Masuk cepat tidak tampil di mode MySQL.** PR #3 menyembunyikan tombol masuk cepat kecuali Mode Demo, padahal `DEMO_QUICK_LOGIN=1`. Lokasi simulasi di form bukti terima masih mengikuti `DEMO_QUICK_LOGIN`, jadi demo tetap bisa, tetapi petugas harus mengetik email dan kata sandi.
6. **README tidak sesuai kode.** Masih menyebut "masuk cepat", alur 4 digit `4821`, dan `npm run dev` port 3000; aplikasi mobile butuh server `http` di port 3005.
7. **Aplikasi mobile belum memenuhi aturan aksesibilitas.** Tombol ringkas 42–44 dp dan chip filter 40 dp (di bawah 48). Baru 6 `accessibilityLabel` untuk 53 elemen yang bisa disentuh. `expo-doctor` melaporkan `splash` tidak valid dan `expo-font` belum terpasang.
8. **Cek kata otomatis tidak mencakup `mobile/`.** `scripts/check-kata.mjs` hanya memindai `src`, `scripts`, `public`, dan README.
9. **Batas login bisa mengunci demo.** `src/lib/server/rate-limit.ts` membatasi 10 login per 10 menit per IP, tetapi pesannya "Coba lagi dalam satu menit". Bila server tidak menerima header `x-forwarded-for`, semua perangkat jatuh ke satu kunci `lokal`. Saat audit, login ke-11 dari laptop yang sama ditolak 429 selama sisa jendela 10 menit. Saat pitching dengan ganti peran berulang, ini bisa terjadi di depan juri.
10. **Data uji audit tertinggal di MySQL.** Paket `PKT-4G7Q-HC` sudah diterima dan punya kejanggalan foto dengan tindak lanjut. Paket demo `PKT-7F3K-21` tidak disentuh. `npm run db:setup -- --reset` mengembalikan semuanya.

## Urutan prioritas sisa pekerjaan (sprint 8 jam)

1. **Longgarkan batas login untuk demo** (mis. lebih longgar selama `DEMO_QUICK_LOGIN=1`) dan samakan pesannya dengan jendela sebenarnya, atau tampilkan lagi masuk cepat di mode MySQL (± 15 menit). Risiko langsung saat pitching.
2. **Kembalikan label "data simulasi"** di halaman awal, login, dashboard Dinsos, dan halaman warga (± 20 menit). Ini aturan keras dan mudah dilihat juri.
3. **Samakan konteks:** status "Perlu ditinjau" dan nama status (putuskan dulu apakah label UI diganti), serta rumusan Perlinsos di halaman awal, README, dan halaman privasi (± 45 menit). Mendukung nilai problem-solution fit 25%.
4. **Rapikan teks 4 digit NIK** di asisten warga dan Layar 17 agar sejalan dengan alur "Lupa kode?" (± 20 menit).
5. **Uji ulang alur yang 🟡 di build sekarang:** jadwalkan ulang, sanggah → tindak lanjut, verifikasi ulang di sisi agen, Mode Demo, antrean offline (± 45 menit). Ini jalur cadangan saat pitching.
6. **Aplikasi mobile:** target sentuh 48 dp, `accessibilityLabel` pada tombol ikon, perbaiki `app.json` + `expo install expo-font`, uji scan dan bukti terima di HP (± 1,5 jam). Nilai UI/UX & aksesibilitas 20%.
7. **Deploy:** Vercel + MySQL terkelola, atau putuskan demo dari laptop dengan Mode Demo sebagai cadangan (± 1 jam termasuk `db:setup`).
8. **Perbarui README** (cara menjalankan web + mobile, alur demo terbaru) dan tambahkan `mobile/` ke cek kata (± 20 menit).
9. **axe-core di halaman petugas dan Dinsos** yang perlu login (± 30 menit).
10. Uji kamera QR fisik dan jalur Google Maps bila kunci tersedia (opsional).
