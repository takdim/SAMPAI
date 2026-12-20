import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = {
  title: "Akses cepat & pilih peran",
  description: "Pilih sumber data dan masuk ke antarmuka Petugas, Dashboard Dinsos, atau Cek Status Warga.",
};

export default function AksesLayout({ children }: { children: ReactNode }) {
  return children;
}
