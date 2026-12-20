import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/ui/Icon";

export const metadata: Metadata = { title: { absolute: "Kebijakan privasi · SAMPAI" } };

export default function PrivasiPage() {
  return (
    <article className="flex flex-col gap-4 text-body-md">
      <section aria-labelledby="peran" className="mobile-subtle-shadow flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#EDF3FF] text-primary">
            <Icon name="verified" size={22} />
          </span>
          <h1 id="peran" className="font-display text-[1.125rem] font-extrabold text-navy">
            Peran Perlinsos Digital dan SAMPAI
          </h1>
        </div>
        <p className="text-body-md leading-relaxed text-on-surface">
          Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai. Penentuan kelayakan penerima (pendaftaran, verifikasi kelayakan, dan sanggah kelayakan) dilakukan oleh Perlinsos Digital (Kemensos). SAMPAI hanya mengelola tahap penyaluran: menerima daftar penerima dari Perlinsos (data simulasi pada prototipe ini), melacak paket ber-QR hingga tangan warga, dan menindaklanjuti sanggah penyaluran.
        </p>
      </section>

      <section aria-labelledby="dikumpulkan" className="mobile-subtle-shadow flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-success-soft text-on-success-soft">
            <Icon name="check_circle" size={22} />
          </span>
          <h2 id="dikumpulkan" className="font-display text-[1rem] font-extrabold text-navy">
            Data yang dicatat
          </h2>
        </div>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed text-on-surface">
          <li>Kode paket acak (contoh PKT-7F3K-21), jenis paket, kelurahan, serta RT/RW penerima.</li>
          <li>Nama penerima dalam bentuk tersamar saja, misalnya S*** (RT 03).</li>
          <li>Setiap serah terima: tahap, akun petugas, titik GPS, dan waktu WITA.</li>
          <li>Bukti terima di rumah: foto serah terima, titik GPS, waktu, dan hasil verifikasi wajah (cocok atau tidak beserta skornya).</li>
          <li>Isi laporan sanggah yang Anda kirim dan foto pendukung bila dilampirkan.</li>
        </ul>
      </section>

      <section aria-labelledby="tidak" className="mobile-subtle-shadow flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#EDF3FF] text-primary">
            <Icon name="lock" size={22} />
          </span>
          <h2 id="tidak" className="font-display text-[1rem] font-extrabold text-navy">
            Pelindungan Data Pribadi (UU PDP)
          </h2>
        </div>
        <p className="text-body-md text-muted">
          Mengacu pada UU No. 27 Tahun 2022. Data berikut tidak pernah dicatat:
        </p>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed text-on-surface">
          <li>NIK. Kode QR tidak memuat NIK. Untuk cek status dengan 4 digit, yang disimpan hanya sidik acak (hash) dari 4 digit dan kelurahan, sehingga angkanya tidak bisa dibaca kembali.</li>
          <li>Foto wajah. Verifikasi wajah hanya menyimpan hasil cocok atau tidak.</li>
          <li>Nama lengkap, alamat lengkap, dan nomor HP.</li>
        </ul>
      </section>

      <section aria-labelledby="akses" className="mobile-subtle-shadow flex flex-col gap-2 rounded-[20px] border border-border bg-surface p-5">
        <h2 id="akses" className="font-display text-[1rem] font-extrabold text-navy">
          Siapa yang bisa melihat &amp; lama simpan
        </h2>
        <ul className="flex list-disc flex-col gap-1.5 pl-5 leading-relaxed text-on-surface">
          <li>Petugas hanya melihat paket yang mereka tangani, dengan nama tersamar.</li>
          <li>Foto bukti terima dan isi sanggah hanya bisa dibuka Admin Dinas Sosial. Setiap pembukaan tercatat di log akses data.</li>
          <li>Catatan serah terima hanya bisa ditambah, tidak bisa diubah atau dihapus oleh petugas lapangan.</li>
          <li>Halaman warga hanya menampilkan status paket yang kodenya Anda masukkan.</li>
        </ul>
        <p className="border-t border-border pt-3 text-body-md leading-relaxed text-muted">
          Pada prototipe ini, data Mode Demo tersimpan di peramban Anda sendiri dan bisa dihapus lewat tombol &quot;Atur ulang data demo&quot; di halaman awal.
        </p>
      </section>

      <section aria-labelledby="hak" className="mobile-subtle-shadow flex flex-col gap-2 rounded-[20px] border border-border bg-[#EDF3FF] p-5">
        <h2 id="hak" className="font-display text-[1rem] font-extrabold text-navy">Hak Anda</h2>
        <p className="leading-relaxed text-on-surface">
          Anda berhak mengetahui data apa yang dicatat tentang paket Anda dan mengajukan keberatan. Ajukan lewat{" "}
          <Link href="/warga/sanggah" className="font-semibold text-primary underline underline-offset-4">
            formulir sanggah penyaluran
          </Link>{" "}
          (Paket belum sampai, Isi paket tidak sesuai, atau Penerima sudah pindah domisili). Untuk pendaftaran atau sanggah kelayakan, gunakan{" "}
          <a
            href="https://perlinsos.kemensos.go.id/"
            target="_blank"
            rel="noopener noreferrer"
            className="font-semibold text-primary underline underline-offset-4"
          >
            Perlinsos Digital (tab baru)
          </a>
          .
        </p>
      </section>
    </article>
  );
}
