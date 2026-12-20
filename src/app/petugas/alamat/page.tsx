"use client";

import Link from "next/link";
import { useAppData } from "@/lib/app-context";
import { DeliveryAddressEditor } from "@/components/DeliveryAddressEditor";
import { ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/States";
import { Icon } from "@/components/ui/Icon";

export default function PetugasAlamatPage() {
  const { user } = useAppData();

  if (!user || user.role !== "petugas_kelurahan") {
    return (
      <EmptyState
        icon="location_on"
        title="Khusus Petugas Kelurahan"
        action={
          <ButtonLink href="/petugas" variant="secondary" icon="list_alt" className="!rounded-full">
            Kembali ke tugas
          </ButtonLink>
        }
      >
        Halaman ini dipakai Petugas Kelurahan untuk melengkapi alamat pengantaran penerima di wilayah tugasnya.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <Link
          href="/petugas"
          className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-navy hover:bg-[#EDF3FF]"
          aria-label="Kembali ke beranda petugas"
        >
          <Icon name="arrow_back" size={22} />
        </Link>
        <div>
          <h1 className="font-display text-[1.25rem] font-extrabold text-navy">
            Data Alamat Pengantaran
          </h1>
          <p className="text-label-sm font-normal text-muted">Kel. {user.kelurahan}</p>
        </div>
      </div>

      <p className="rounded-[18px] bg-[#EDF3FF] p-3.5 text-body-md text-muted">
        Lengkapi lokasi rumah dan patokan untuk penerima yang sudah ada di daftar dari Perlinsos (data simulasi). Paket hanya bisa masuk pengantaran bila alamat sudah lengkap.
      </p>

      <DeliveryAddressEditor stacked />
    </div>
  );
}
