"use client";

import { useAppData } from "@/lib/app-context";
import { formatWaktuLengkap } from "@/lib/domain/format";
import type { AccessAction } from "@/lib/domain/types";
import { PageHeader } from "@/components/dinsos/PageHeader";
import { EmptyState } from "@/components/ui/States";

const LABEL: Record<AccessAction, string> = {
  LIHAT_FOTO_BUKTI: "Melihat foto bukti terima",
  LIHAT_JEJAK_PAKET: "Membuka jejak paket",
  LIHAT_SANGGAH: "Membuka sanggah warga",
  LIHAT_FOTO_SANGGAH: "Melihat foto lampiran sanggah",
  UNDUH_LAPORAN_CSV: "Mengunduh laporan CSV",
  CETAK_LAPORAN: "Mencetak laporan",
  LIHAT_LOKASI_PENERIMA: "Membuka lokasi rumah penerima",
  UBAH_PENGATURAN: "Mengubah pengaturan sistem",
};

export default function AksesPage() {
  const { snapshot, mode } = useAppData();
  const logs = snapshot.accessLogs;
  return (
    <div>
      <PageHeader
        title="Log akses data"
        desc={`Setiap kali Admin Dinsos membuka data sensitif (foto bukti, jejak paket, sanggah) atau mengunduh laporan, aksesnya tercatat di sini. ${mode === "server" ? "Di MySQL, log ini dijaga trigger sehingga hanya bisa ditambah." : ""}`}
      />
      {logs.length === 0 ? (
        <EmptyState icon="visibility" title="Belum ada akses tercatat">Buka jejak paket atau foto bukti dari halaman Kejanggalan untuk melihat catatannya muncul di sini.</EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full min-w-[640px] text-left text-body-md">
            <caption className="sr-only">Log akses data terbaru di atas</caption>
            <thead className="border-b border-border bg-background text-label-sm text-muted">
              <tr>
                <th scope="col" className="px-4 py-3">Waktu</th>
                <th scope="col" className="px-4 py-3">Akun</th>
                <th scope="col" className="px-4 py-3">Aksi</th>
                <th scope="col" className="px-4 py-3">Data</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.slice(0, 300).map((l) => (
                <tr key={l.id}>
                  <td className="px-4 py-2 font-mono text-mono-sm">{formatWaktuLengkap(l.at)}</td>
                  <td className="px-4 py-2">{l.actor_name}</td>
                  <td className="px-4 py-2">{LABEL[l.action]}</td>
                  <td className="px-4 py-2 font-mono text-mono-sm">{l.target}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
