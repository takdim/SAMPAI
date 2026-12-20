"use client";

import { useState } from "react";
import { useAppData } from "@/lib/app-context";
import { useKelurahanOptions } from "@/lib/use-kelurahan";
import { PageHeader } from "@/components/dinsos/PageHeader";
import { ManualKelurahanPanel, ManualRecipientPanel } from "@/components/dinsos/ManualDataPanels";
import { PerlinsosImportPanel } from "@/components/dinsos/PerlinsosImportPanel";
import { DeliveryAddressEditor } from "@/components/DeliveryAddressEditor";
import { ButtonLink } from "@/components/ui/Button";

export default function DataAlamatPengantaranPage() {
  const { mode } = useAppData();
  const { kelurahanList, source, refresh } = useKelurahanOptions(mode);
  const [lastAddedKel, setLastAddedKel] = useState<string | undefined>(undefined);

  return (
    <div>
      <PageHeader
        title="Data Alamat Pengantaran"
        desc="Kelola daftar kelurahan, tambah penerima manual (tanpa NIK), impor daftar Perlinsos (data simulasi), serta lengkapi alamat dan titik rumah penerima."
        actions={
          <ButtonLink href="/dinsos" variant="secondary" icon="dashboard">
            Kembali ke ringkasan
          </ButtonLink>
        }
      />
      <ManualKelurahanPanel
        kelurahanList={kelurahanList}
        source={source}
        onAdded={async (createdName) => {
          setLastAddedKel(createdName);
          await refresh();
        }}
      />
      <ManualRecipientPanel
        kelurahanList={kelurahanList}
        preferredKelurahan={lastAddedKel}
      />
      <PerlinsosImportPanel />
      <DeliveryAddressEditor kelurahanOptions={kelurahanList} />
    </div>
  );
}
