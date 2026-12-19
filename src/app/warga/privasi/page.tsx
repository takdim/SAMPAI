import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: { absolute: "Kebijakan privasi · SAMPAI" } };

export default function PrivasiPage() {
  return (
    <article className="flex flex-col gap-6 text-body-lg">
      <header>
        <h1 className="text-display-sm text-navy">Kebijakan privasi</h1>
        <p className="mt-1 text-body-md text-muted">
          Berlaku untuk prototipe SAMPAI (Makassar Hackathon 2026). Mengacu pada UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.
        </p>
      </header>

      <section aria-labelledby="peran">
        <h2 id="peran" className="text-headline-md">Peran Perlinsos Digital dan SAMPAI</h2>
        <p className="mt-2">
          Penentuan siapa yang berhak menerima bantuan (pendaftaran, verifikasi kelayakan, dan sanggah kelayakan) dilakukan oleh Perlinsos Digital (Kemensos). SAMPAI hanya mengelola tahap penyaluran: menerima daftar penerima dari Perlinsos (data simulasi pada prototipe ini), melacak paket ber-QR hingga tangan warga, dan menindaklanjuti sanggah penyaluran.
        </p>
      </section>

      <section aria-labelledby="dikumpulkan">
        <h2 id="dikumpulkan" className="text-headline-md">Data yang dicatat</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-6">
          <li>Kode paket acak (contoh PKT-7F3K-21), jenis paket, kelurahan, serta RT/RW penerima.</li>
          <li>Nama penerima dalam bentuk tersamar saja, misalnya S*** (RT 03).</li>
          <li>Setiap serah terima: tahap, akun petugas, titik GPS, dan waktu WITA.</li>
          <li>Bukti terima di rumah: foto serah terima, titik GPS, waktu, dan hasil verifikasi wajah (cocok atau tidak beserta skornya).</li>
          <li>Isi laporan sanggah yang Anda kirim dan foto pendukung bila dilampirkan.</li>
        </ul>
      </section>

      <section aria-labelledby="tidak">
        <h2 id="tidak" className="text-headline-md">Data yang tidak dicatat</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-6">
          <li>NIK. Kode QR tidak memuat NIK. Untuk cek status dengan 4 digit, yang disimpan hanya sidik acak (hash) dari 4 digit dan kelurahan, sehingga angkanya tidak bisa dibaca kembali.</li>
          <li>Foto wajah. Verifikasi wajah hanya menyimpan hasil cocok atau tidak.</li>
          <li>Nama lengkap, alamat lengkap, dan nomor HP.</li>
        </ul>
      </section>

      <section aria-labelledby="akses">
        <h2 id="akses" className="text-headline-md">Siapa yang bisa melihat</h2>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-6">
          <li>Petugas hanya melihat paket yang mereka tangani, dengan nama tersamar.</li>
          <li>Foto bukti terima dan isi sanggah hanya bisa dibuka Admin Dinas Sosial. Setiap pembukaan tercatat di log akses data.</li>
          <li>Catatan serah terima hanya bisa ditambah, tidak bisa diubah atau dihapus oleh petugas lapangan.</li>
          <li>Halaman warga hanya menampilkan status paket yang kodenya Anda masukkan.</li>
        </ul>
      </section>

      <section aria-labelledby="tujuan">
        <h2 id="tujuan" className="text-headline-md">Tujuan dan lama simpan</h2>
        <p className="mt-2">
          Data dipakai untuk memastikan bantuan sampai kepada penerima yang sah, mendeteksi keterlambatan dan kejanggalan, serta menindaklanjuti sanggah. Pada prototipe ini, data Mode Demo tersimpan di peramban Anda sendiri dan bisa dihapus lewat tombol &quot;Atur ulang data demo&quot; di halaman awal.
        </p>
      </section>

      <section aria-labelledby="hak">
        <h2 id="hak" className="text-headline-md">Hak Anda</h2>
        <p className="mt-2">
          Anda berhak mengetahui data apa yang dicatat tentang paket Anda dan mengajukan keberatan. Ajukan lewat{" "}
          <Link href="/warga/sanggah" className="text-primary underline underline-offset-4">formulir sanggah penyaluran</Link>{" "}
          (pilihan: Paket belum sampai, Isi paket tidak sesuai, atau Penerima sudah pindah domisili). Untuk pendaftaran atau sanggah kelayakan, gunakan{" "}
          <a href="https://perlinsos.kemensos.go.id/" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">Perlinsos Digital (tab baru)</a>.
        </p>
      </section>
    </article>
  );
}
