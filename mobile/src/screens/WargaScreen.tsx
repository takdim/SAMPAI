import React, { useState } from "react";
import {
  ActivityIndicator,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { lookupPublicStatus, submitPublicDispute } from "../lib/api";
import { formatWita, normalizePackageCode, STATUS_LABEL } from "../lib/domain";
import { Badge, Banner, Card, HeroBackdrop, PrimaryButton, SecondaryButton } from "../components/UI";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "../theme";
import type { DisputeCategory, PublicStatus } from "../types";

type WargaTab = "STATUS" | "SANGGAH" | "PRIVASI";

const CITIZEN_CATEGORIES: { id: DisputeCategory; label: string; hint: string }[] = [
  {
    id: "BELUM_DITERIMA",
    label: "Paket belum sampai",
    hint: "Status di aplikasi tertulis diterima, padahal paket belum sampai ke tangan Anda.",
  },
  {
    id: "TIDAK_UTUH",
    label: "Isi paket tidak sesuai",
    hint: "Paket diterima tetapi isi paket kurang, rusak, atau tidak sesuai.",
  },
  {
    id: "PINDAH_DOMISILI",
    label: "Penerima sudah pindah domisili",
    hint: "Diteruskan ke Admin Dinsos untuk penyesuaian alamat pengantaran.",
  },
];

const DISPUTE_STATUS_LABEL = {
  BARU: "Baru",
  DIPROSES: "Diproses",
  SELESAI: "Selesai",
} as const;

export function WargaScreen({ onExit }: { onExit: () => void }) {
  const insets = useSafeAreaInsets();
  const { serverUrl } = useApp();
  const [tab, setTab] = useState<WargaTab>("STATUS");

  // Tab Cek Status
  const [code, setCode] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [results, setResults] = useState<PublicStatus[] | null>(null);

  // Modal Scan QR
  const [scanOpen, setScanOpen] = useState(false);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [scannedOnce, setScannedOnce] = useState(false);

  // Tab Sanggah
  const [dispCode, setDispCode] = useState("");
  const [dispCat, setDispCat] = useState<DisputeCategory | null>(null);
  const [dispDesc, setDispDesc] = useState("");
  const [dispBusy, setDispBusy] = useState(false);
  const [dispError, setDispError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);

  const runLookup = async (rawCode: string) => {
    const trimmed = rawCode.trim();
    if (!trimmed) {
      setLookupError("Masukkan kode paket (contoh PKT-7F3K-21) atau nomor tiket sanggah.");
      return;
    }
    setLookupBusy(true);
    setLookupError(null);
    setResults(null);
    try {
      const r = await lookupPublicStatus(serverUrl, trimmed);
      setResults(r.results ?? []);
      if (!r.results?.length) {
        setLookupError("Data paket atau tiket sanggah tidak ditemukan.");
      }
    } catch (err) {
      setLookupError(err instanceof Error ? err.message : "Gagal memeriksa status paket.");
    } finally {
      setLookupBusy(false);
    }
  };

  const openScanner = async () => {
    if (!camPerm?.granted) {
      const perm = await requestCamPerm();
      if (!perm.granted) {
        setLookupError("Izin kamera ditolak. Anda tetap bisa mengetik kode paket secara manual.");
        return;
      }
    }
    setScannedOnce(false);
    setScanOpen(true);
  };

  const handleQrScanned = (data: string) => {
    if (scannedOnce) return;
    setScannedOnce(true);
    setScanOpen(false);
    const normalized = normalizePackageCode(data) ?? data.trim();
    setCode(normalized);
    setTab("STATUS");
    void runLookup(normalized);
  };

  const handleSubmitDispute = async () => {
    const normalized = normalizePackageCode(dispCode);
    if (!normalized) {
      setDispError("Isi kode paket yang valid, contoh PKT-7F3K-21.");
      return;
    }
    if (!dispCat) {
      setDispError("Pilih jenis kendala penyaluran.");
      return;
    }
    if (dispDesc.trim().length < 10) {
      setDispError("Ceritakan kendala singkat, minimal 10 karakter.");
      return;
    }
    setDispBusy(true);
    setDispError(null);
    try {
      const r = await submitPublicDispute(serverUrl, {
        package_id: normalized,
        category: dispCat,
        description: dispDesc.trim(),
        photo_data_url: null,
      });
      setTicket(r.ticket);
      setDispDesc("");
      setDispCat(null);
    } catch (err) {
      setDispError(err instanceof Error ? err.message : "Gagal mengirim sanggah.");
    } finally {
      setDispBusy(false);
    }
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 28 }}
        keyboardShouldPersistTaps="handled"
      >
        <HeroBackdrop topInset={insets.top} bottomPadding={28}>
          <View style={styles.heroHeader}>
            <View style={{ flex: 1 }}>
              <Text style={styles.heroTitle}>SAMPAI Warga</Text>
              <Text style={styles.heroSub}>
                Cek status paket & sanggah penyaluran (tanpa login)
              </Text>
            </View>
            <Pressable
              onPress={onExit}
              accessibilityRole="button"
              accessibilityLabel="Kembali ke halaman masuk petugas"
              style={({ pressed }) => [styles.exitBtn, pressed && { opacity: 0.8 }]}
            >
              <MaterialIcons name="arrow-back" size={18} color={COLORS.onNavy} />
              <Text style={styles.exitBtnText}>Petugas</Text>
            </Pressable>
          </View>
        </HeroBackdrop>

        <View style={styles.body}>
          {/* Navigasi Tab Warga */}
          <View style={styles.tabRow}>
            {([
              ["STATUS", "Cek Status", "search"],
              ["SANGGAH", "Sanggah", "report"],
              ["PRIVASI", "Privasi", "lock"],
            ] as const).map(([key, label, icon]) => {
              const active = tab === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setTab(key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Tab ${label}`}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <MaterialIcons
                    name={icon}
                    size={18}
                    color={active ? COLORS.onNavy : COLORS.textMuted}
                  />
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* TAB 1: CEK STATUS */}
          {tab === "STATUS" ? (
            <View style={{ gap: SPACING.md }}>
              <Card style={{ gap: SPACING.sm }}>
                <Text style={styles.cardTitle}>Lacak bantuan Anda</Text>
                <Text style={styles.cardDesc}>
                  Pindai kode QR pada stiker paket atau ketik kode paket / nomor tiket sanggah.
                </Text>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  placeholder="Contoh: PKT-7F3K-21"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={styles.input}
                  accessibilityLabel="Masukkan kode paket atau tiket sanggah"
                />
                <View style={styles.actionRow}>
                  <PrimaryButton
                    title={lookupBusy ? "Memeriksa..." : "Cek status"}
                    icon="search"
                    loading={lookupBusy}
                    disabled={lookupBusy}
                    onPress={() => void runLookup(code)}
                    style={{ flex: 1 }}
                  />
                  <SecondaryButton
                    title="Scan QR"
                    icon="qr-code-scanner"
                    onPress={() => void openScanner()}
                  />
                </View>
                {lookupError ? <Banner tone="warning" text={lookupError} /> : null}
              </Card>

              {lookupBusy ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : null}

              {results?.map((pkg) => (
                <Card key={pkg.id} style={{ gap: SPACING.sm }}>
                  <View style={styles.pkgHead}>
                    <Text style={styles.monoCode}>{pkg.id}</Text>
                    <Badge
                      label={STATUS_LABEL[pkg.status]}
                      tone={pkg.status === "DITERIMA_WARGA" ? "success" : "primary"}
                    />
                  </View>
                  <Text style={styles.pkgName}>
                    {pkg.recipient_masked_name} · Kel. {pkg.kelurahan} ({pkg.rt})
                  </Text>
                  <Text style={styles.pkgMeta}>
                    {pkg.item_type} · Periode {pkg.period}
                  </Text>

                  <View style={styles.timeline}>
                    <Text style={styles.subHeading}>Jejak perjalanan paket</Text>
                    {pkg.timeline.map((step, i) => (
                      <View key={`${step.status_after}-${i}`} style={styles.tlItem}>
                        <View
                          style={[
                            styles.tlDot,
                            i === pkg.timeline.length - 1
                              ? { backgroundColor: COLORS.primary }
                              : { backgroundColor: COLORS.success },
                          ]}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.tlTitle}>{STATUS_LABEL[step.status_after]}</Text>
                          <Text style={styles.tlTime}>{formatWita(step.timestamp)}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {pkg.disputes?.length > 0 ? (
                    <View style={styles.disputeBox}>
                      <Text style={styles.subHeading}>Riwayat sanggah ({pkg.disputes.length})</Text>
                      {pkg.disputes.map((d) => (
                        <View key={d.id} style={styles.disputeItem}>
                          <Text style={styles.monoSmall}>
                            {d.id} · {DISPUTE_STATUS_LABEL[d.status]}
                          </Text>
                          {d.response_note ? (
                            <Text style={styles.pkgMeta}>Tanggapan: {d.response_note}</Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <SecondaryButton
                    title="Ajukan sanggah untuk paket ini"
                    icon="report"
                    compact
                    onPress={() => {
                      setDispCode(pkg.id);
                      setTicket(null);
                      setDispError(null);
                      setTab("SANGGAH");
                    }}
                  />
                </Card>
              ))}
            </View>
          ) : null}

          {/* TAB 2: SANGGAH */}
          {tab === "SANGGAH" ? (
            <View style={{ gap: SPACING.md }}>
              <Card style={styles.perlinsosCard}>
                <View style={styles.infoRow}>
                  <MaterialIcons name="info-outline" size={22} color={COLORS.primary} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.cardTitle}>Pendaftaran & sanggah kelayakan</Text>
                    <Text style={styles.cardDesc}>
                      Ingin mendaftar atau mengusulkan warga yang belum menerima bansos? Pendaftaran dan sanggah kelayakan dilakukan di Perlinsos.
                    </Text>
                    <Text style={styles.pkgMeta}>
                      Tidak bisa mendaftar sendiri? Minta bantuan Agen Perlinsos di RT/RW Anda.
                    </Text>
                  </View>
                </View>
                <PrimaryButton
                  title="Buka Perlinsos"
                  icon="open-in-new"
                  tone="navy"
                  onPress={() => void Linking.openURL("https://perlinsos.kemensos.go.id/")}
                />
              </Card>

              {ticket ? (
                <Card style={{ gap: SPACING.sm }}>
                  <Banner tone="success" text="Sanggah penyaluran berhasil dikirim ke Dinas Sosial." />
                  <Text style={styles.cardDesc}>Simpan nomor tiket berikut untuk memantau tanggapan:</Text>
                  <Text style={styles.ticketCode}>{ticket}</Text>
                  <PrimaryButton
                    title="Pantau status sanggah"
                    icon="search"
                    onPress={() => {
                      setCode(ticket);
                      setTab("STATUS");
                      void runLookup(ticket);
                    }}
                  />
                </Card>
              ) : (
                <Card style={{ gap: SPACING.sm + 2 }}>
                  <Text style={styles.cardTitle}>Ajukan sanggah penyaluran</Text>
                  <TextInput
                    value={dispCode}
                    onChangeText={setDispCode}
                    placeholder="Kode paket (contoh PKT-7F3K-21)"
                    placeholderTextColor={COLORS.textMuted}
                    autoCapitalize="characters"
                    style={styles.input}
                    accessibilityLabel="Kode paket yang disanggah"
                  />

                  <View style={{ gap: 8 }}>
                    <Text style={styles.subHeading}>Jenis kendala</Text>
                    {CITIZEN_CATEGORIES.map((c) => {
                      const active = dispCat === c.id;
                      return (
                        <Pressable
                          key={c.id}
                          onPress={() => setDispCat(c.id)}
                          accessibilityRole="radio"
                          accessibilityState={{ selected: active }}
                          style={[styles.catCard, active && styles.catCardActive]}
                        >
                          <MaterialIcons
                            name={active ? "radio-button-checked" : "radio-button-unchecked"}
                            size={20}
                            color={active ? COLORS.primary : COLORS.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text style={styles.catLabel}>{c.label}</Text>
                            <Text style={styles.pkgMeta}>{c.hint}</Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  <TextInput
                    value={dispDesc}
                    onChangeText={setDispDesc}
                    placeholder="Ceritakan singkat (tanpa NIK atau nomor HP)"
                    placeholderTextColor={COLORS.textMuted}
                    multiline
                    maxLength={600}
                    style={[styles.input, { minHeight: 88, textAlignVertical: "top", paddingTop: 12 }]}
                    accessibilityLabel="Uraian kendala sanggah"
                  />

                  {dispError ? <Banner tone="danger" text={dispError} /> : null}

                  <PrimaryButton
                    title={dispBusy ? "Mengirim..." : "Kirim laporan sanggah"}
                    icon="send"
                    loading={dispBusy}
                    disabled={dispBusy}
                    onPress={() => void handleSubmitDispute()}
                  />
                </Card>
              )}
            </View>
          ) : null}

          {/* TAB 3: PRIVASI */}
          {tab === "PRIVASI" ? (
            <View style={{ gap: SPACING.md }}>
              <Card style={{ gap: SPACING.sm }}>
                <Text style={styles.cardTitle}>Peran Perlinsos Digital dan SAMPAI</Text>
                <Text style={styles.cardDesc}>
                  Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai. Penentuan kelayakan penerima dilakukan Perlinsos Digital (Kemensos), sedangkan SAMPAI mengelola penyaluran paket ber-QR hingga tangan warga.
                </Text>
              </Card>
              <Card style={{ gap: SPACING.sm }}>
                <Text style={styles.cardTitle}>Pelindungan Data Pribadi (UU PDP)</Text>
                <Text style={styles.cardDesc}>
                  Mode Warga hanya terhubung ke endpoint publik (`/api/warga/*`) tanpa token petugas dan tanpa koordinat rumah.
                </Text>
                <Text style={styles.cardDesc}>
                  Data yang tidak dicatat: NIK, nomor HP, nama lengkap, maupun foto wajah penerima.
                </Text>
              </Card>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Modal Scan QR untuk Warga */}
      <Modal visible={scanOpen} animationType="slide" onRequestClose={() => setScanOpen(false)}>
        <View style={styles.modalWrap}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => handleQrScanned(data)}
          />
          <View style={[styles.modalTop, { paddingTop: insets.top + 12 }]}>
            <Text style={styles.modalTitle}>Pindai QR Paket</Text>
            <Pressable
              onPress={() => setScanOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Tutup kamera pemindai QR"
              style={styles.modalClose}
            >
              <MaterialIcons name="close" size={24} color={COLORS.onNavy} />
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  heroHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.onNavy,
  },
  heroSub: {
    fontSize: 13,
    color: COLORS.onNavyMuted,
    marginTop: 2,
  },
  exitBtn: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.navyMuted,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  exitBtnText: {
    color: COLORS.onNavy,
    fontSize: 13,
    fontWeight: "700",
  },
  body: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  tabRow: {
    flexDirection: "row",
    gap: 8,
  },
  tabBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tabBtnActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  tabLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.textMuted,
  },
  tabLabelActive: {
    color: COLORS.onNavy,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
  },
  cardDesc: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.text,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
  },
  actionRow: {
    flexDirection: "row",
    gap: 8,
  },
  pkgHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 8,
  },
  monoCode: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.navy,
  },
  monoSmall: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.navy,
  },
  pkgName: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },
  pkgMeta: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: "800",
    color: COLORS.navy,
  },
  timeline: {
    gap: 10,
    marginTop: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  tlItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  tlDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginTop: 5,
  },
  tlTitle: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  tlTime: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  disputeBox: {
    gap: 6,
    marginTop: 4,
    padding: 10,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.surfaceAlt,
  },
  disputeItem: {
    gap: 2,
  },
  perlinsosCard: {
    gap: SPACING.sm,
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.border,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  ticketCode: {
    fontFamily: MONO_FONT,
    fontSize: 26,
    fontWeight: "800",
    color: COLORS.navy,
    textAlign: "center",
    paddingVertical: 6,
  },
  catCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    minHeight: 56,
    padding: 12,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
  },
  catCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primaryTint,
  },
  catLabel: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.navy,
  },
  modalWrap: {
    flex: 1,
    backgroundColor: "#000",
  },
  modalTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "rgba(11,29,81,0.75)",
  },
  modalTitle: {
    color: COLORS.onNavy,
    fontSize: 17,
    fontWeight: "800",
  },
  modalClose: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
});
