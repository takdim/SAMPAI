import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useIsFocused, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { useLiveLocation } from "../lib/useLiveLocation";
import { formatWita, planHandover, witaDateKey } from "../lib/domain";
import type { RootStackParamList } from "../navigation";
import type { Package } from "../types";
import { COLORS, MONO_FONT, RADIUS, SHADOWS, SPACING } from "../theme";
import { QrMatrix } from "../components/QrMatrix";
import {
  Badge,
  Banner,
  Card,
  EmptyBox,
  FilterChip,
  IconSquare,
  PackageCodePill,
  PrimaryButton,
  PriorityBadge,
  SecondaryButton,
  StatusBadge,
} from "../components/UI";

type FilterKey = "menunggu" | "keluar" | "di_kelurahan" | "semua";

function getQrStageHint(pkg: Package): string {
  switch (pkg.status) {
    case "TERVALIDASI":
      return "Scan oleh Petugas Gudang saat paket dimuat menuju kantor kelurahan.";
    case "KELUAR_GUDANG":
      return "Scan oleh Petugas Kelurahan saat paket tiba di kantor kelurahan.";
    case "DI_KELURAHAN":
      return "Scan oleh Agen Perlinsos (kurir) saat mengambil paket untuk diantar.";
    case "DALAM_PENGANTARAN":
    case "DIJADWALKAN_ULANG":
      return "Paket sudah dibawa Agen Perlinsos. Bukti terima dicatat dari aplikasi agen.";
    case "DITERIMA_WARGA":
      return "Paket sudah tercatat diterima warga.";
  }
}

export function WarehousePackagesScreen() {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const route = useRoute<RouteProp<RootStackParamList, "WarehousePackages">>();
  const kelurahan = route.params.kelurahan;

  const { user, snapshot, syncing, now, syncNow, handover } = useApp();
  const loc = useLiveLocation(isFocused);

  const [filter, setFilter] = useState<FilterKey>("menunggu");
  const [search, setSearch] = useState("");
  const [selectedPkgId, setSelectedPkgId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "warning" | "danger";
    text: string;
  } | null>(null);

  const today = witaDateKey(now);

  const data = useMemo(() => {
    const all = snapshot.packages
      .filter((p) => p.kelurahan.trim().toLowerCase() === kelurahan.trim().toLowerCase())
      .sort((a, b) => {
        if (a.priority_home_delivery !== b.priority_home_delivery) {
          return a.priority_home_delivery ? -1 : 1;
        }
        return a.stage_entered_at - b.stage_entered_at;
      });
    const waiting = all.filter((p) => p.status === "TERVALIDASI");
    const outgoing = all.filter((p) => p.status === "KELUAR_GUDANG");
    const atOffice = all.filter((p) => p.status === "DI_KELURAHAN");
    const idSet = new Set(all.map((p) => p.id));
    const outToday = snapshot.logs.filter(
      (l) =>
        l.status_after === "KELUAR_GUDANG" &&
        witaDateKey(l.timestamp) === today &&
        idSet.has(l.package_id),
    ).length;
    return { all, waiting, outgoing, atOffice, outToday };
  }, [kelurahan, snapshot.logs, snapshot.packages, today]);

  const filtered = useMemo(() => {
    const base =
      filter === "menunggu"
        ? data.waiting
        : filter === "keluar"
          ? data.outgoing
          : filter === "di_kelurahan"
            ? data.atOffice
            : data.all;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (p) =>
        p.id.toLowerCase().includes(q) ||
        p.recipient_masked_name.toLowerCase().includes(q) ||
        p.rt_rw.toLowerCase().includes(q) ||
        p.item_type.toLowerCase().includes(q),
    );
  }, [data, filter, search]);

  const selectedPkg = useMemo(
    () => (selectedPkgId ? data.all.find((p) => p.id === selectedPkgId) ?? null : null),
    [data.all, selectedPkgId],
  );

  if (!user) return null;

  const isGudang = user.role === "petugas_gudang";

  const onDispatch = async (pkg: Package) => {
    const plan = planHandover(pkg, user);
    if (!plan.ok) {
      setFeedback({ tone: "warning", text: plan.reason });
      return;
    }
    setBusyId(pkg.id);
    setFeedback(null);
    const res = await handover(pkg.id, loc.point);
    setBusyId(null);
    if (res.ok) {
      setFeedback({
        tone: res.queued ? "warning" : "success",
        text: res.queued
          ? `${pkg.id} masuk antrean offline dan otomatis diberangkatkan saat sinyal stabil.`
          : `${pkg.id} berhasil diberangkatkan ke Kel. ${pkg.kelurahan}.`,
      });
      if (selectedPkgId === pkg.id) {
        setSelectedPkgId(null);
      }
    } else {
      setFeedback({ tone: "danger", text: res.reason });
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
    >
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          <RefreshControl
            refreshing={syncing}
            onRefresh={() => void syncNow(false)}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        <Card style={styles.summaryCard}>
          <View style={styles.summaryTop}>
            <IconSquare
              icon="location-city"
              bg={data.waiting.length > 0 ? COLORS.warningSoft : COLORS.successSoft}
              color={data.waiting.length > 0 ? COLORS.onWarningSoft : COLORS.onSuccessSoft}
              size={46}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>Kel. {kelurahan}</Text>
              <Text style={styles.summarySub}>
                {data.waiting.length} menunggu berangkat · {data.outToday} keluar hari ini
              </Text>
            </View>
            <Badge
              label={`${data.waiting.length} siap`}
              tone={data.waiting.length > 0 ? "warning" : "success"}
            />
          </View>

          <View style={styles.gpsLine}>
            <View
              style={[
                styles.gpsDot,
                { backgroundColor: loc.status === "siap" ? COLORS.success : COLORS.warning },
              ]}
            />
            <Text style={styles.gpsText} numberOfLines={1}>
              {loc.status === "siap" && loc.point
                ? `GPS siap (${loc.point.lat.toFixed(4)}, ${loc.point.lng.toFixed(4)})`
                : loc.error || "Mencari sinyal GPS untuk pencatatan keberangkatan..."}
            </Text>
          </View>
        </Card>

        <Banner
          tone="info"
          icon="qr-code-2"
          text="Ketuk Lihat QR untuk menampilkan kode paket di layar HP tanpa cetak. Alur scan tetap berurutan: Gudang -> Kelurahan -> Agen/Kurir."
        />

        {feedback ? <Banner tone={feedback.tone} text={feedback.text} /> : null}

        <View style={[styles.searchBox, SHADOWS.subtle]}>
          <MaterialIcons name="search" size={20} color={COLORS.textMuted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Cari kode PKT, nama tersamar, atau RT/RW..."
            placeholderTextColor={COLORS.textMuted}
            autoCapitalize="characters"
            style={styles.searchInput}
          />
          {search ? (
            <Pressable
              onPress={() => setSearch("")}
              accessibilityLabel="Hapus pencarian"
              hitSlop={8}
            >
              <MaterialIcons name="close" size={18} color={COLORS.textMuted} />
            </Pressable>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          style={{ marginHorizontal: -SPACING.lg }}
        >
          <FilterChip
            label="Menunggu"
            count={data.waiting.length}
            active={filter === "menunggu"}
            onPress={() => setFilter("menunggu")}
          />
          <FilterChip
            label="Keluar Gudang"
            count={data.outgoing.length}
            active={filter === "keluar"}
            onPress={() => setFilter("keluar")}
          />
          <FilterChip
            label="Di Kelurahan"
            count={data.atOffice.length}
            active={filter === "di_kelurahan"}
            onPress={() => setFilter("di_kelurahan")}
          />
          <FilterChip
            label="Semua"
            count={data.all.length}
            active={filter === "semua"}
            onPress={() => setFilter("semua")}
          />
        </ScrollView>

        {filtered.length === 0 ? (
          <EmptyBox
            icon="inventory-2"
            title="Tidak ada paket di kategori ini"
            body={
              search
                ? `Tidak ada paket yang cocok dengan pencarian "${search}".`
                : "Tarik layar ke bawah untuk memuat data terbaru dari server."
            }
          />
        ) : (
          <View style={{ gap: SPACING.sm }}>
            {filtered.map((pkg) => {
              const canDispatch = isGudang && pkg.status === "TERVALIDASI";
              const isBusy = busyId === pkg.id;
              return (
                <Card key={pkg.id} style={styles.pkgCard}>
                  <View style={styles.pkgTopRow}>
                    <PackageCodePill code={pkg.id} />
                    <View style={styles.badgeWrap}>
                      {pkg.priority_reason ? <PriorityBadge reason={pkg.priority_reason} /> : null}
                      <StatusBadge status={pkg.status} />
                    </View>
                  </View>

                  <View style={{ gap: 2 }}>
                    <Text style={styles.recipientName}>{pkg.recipient_masked_name}</Text>
                    <Text style={styles.pkgMeta}>
                      {pkg.rt_rw} · {pkg.item_type}
                    </Text>
                    <Text style={styles.pkgMeta}>
                      Diperbarui: {formatWita(pkg.last_updated_at)}
                    </Text>
                  </View>

                  <View style={styles.actionRow}>
                    <SecondaryButton
                      title="Lihat QR"
                      icon="qr-code-2"
                      compact
                      onPress={() => setSelectedPkgId(pkg.id)}
                      style={{ flex: 1 }}
                    />
                    {canDispatch ? (
                      <PrimaryButton
                        title={isBusy ? "Memproses..." : "Berangkatkan"}
                        icon="local-shipping"
                        compact
                        loading={isBusy}
                        disabled={Boolean(busyId)}
                        onPress={() => void onDispatch(pkg)}
                        style={{ flex: 1 }}
                      />
                    ) : null}
                  </View>
                </Card>
              );
            })}
          </View>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedPkg)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedPkgId(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setSelectedPkgId(null)}
            accessibilityLabel="Tutup jendela QR"
          />
          {selectedPkg ? (
            <Card style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle}>QR Paket</Text>
                  <Text style={styles.modalSub}>
                    Kel. {selectedPkg.kelurahan} · {selectedPkg.rt_rw}
                  </Text>
                </View>
                <Pressable
                  onPress={() => setSelectedPkgId(null)}
                  accessibilityLabel="Tutup"
                  style={styles.closeBtn}
                >
                  <MaterialIcons name="close" size={22} color={COLORS.navy} />
                </Pressable>
              </View>

              <View style={styles.qrFrame}>
                <QrMatrix value={selectedPkg.id} size={232} />
                <Text style={styles.qrCodeText}>{selectedPkg.id}</Text>
                <Text style={styles.qrMetaText}>
                  {selectedPkg.recipient_masked_name} · {selectedPkg.item_type}
                </Text>
              </View>

              <View style={styles.modalStatusRow}>
                <StatusBadge status={selectedPkg.status} />
                {selectedPkg.priority_reason ? (
                  <PriorityBadge reason={selectedPkg.priority_reason} />
                ) : null}
              </View>

              <Text style={styles.qrHint}>{getQrStageHint(selectedPkg)}</Text>

              <View style={styles.modalActions}>
                {isGudang && selectedPkg.status === "TERVALIDASI" ? (
                  <PrimaryButton
                    title={busyId === selectedPkg.id ? "Memproses..." : "Berangkatkan sekarang"}
                    icon="local-shipping"
                    loading={busyId === selectedPkg.id}
                    disabled={Boolean(busyId)}
                    onPress={() => void onDispatch(selectedPkg)}
                  />
                ) : null}
                <SecondaryButton
                  title="Tutup"
                  compact
                  onPress={() => setSelectedPkgId(null)}
                />
              </View>
            </Card>
          ) : null}
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  summaryCard: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  summaryTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.navy,
  },
  summarySub: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  gpsLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingTop: SPACING.xs,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: COLORS.border,
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    minHeight: 46,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 10,
  },
  chipRow: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.sm,
    paddingVertical: 2,
  },
  pkgCard: {
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  pkgTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  badgeWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  recipientName: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
  },
  pkgMeta: {
    fontSize: 12.5,
    color: COLORS.textMuted,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginTop: 2,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.6)",
    justifyContent: "center",
    padding: SPACING.lg,
  },
  modalCard: {
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.navy,
  },
  modalSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  qrFrame: {
    alignItems: "center",
    backgroundColor: "#F8FAFC",
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.md,
    gap: 8,
  },
  qrCodeText: {
    fontFamily: MONO_FONT,
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.navy,
    letterSpacing: 0.6,
  },
  qrMetaText: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
  },
  modalStatusRow: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  qrHint: {
    fontSize: 12.5,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 18,
  },
  modalActions: {
    gap: SPACING.sm,
  },
});
