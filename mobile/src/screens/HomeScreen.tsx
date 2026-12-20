import React, { useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import {
  formatDateKey,
  formatDurasi,
  formatWita,
  isDelayed,
  ROLE_LABEL,
  witaDateKey,
} from "../lib/domain";
import type { MainTabParamList, RootStackParamList } from "../navigation";
import type { Package, RecipientLocation } from "../types";
import { COLORS, MONO_FONT, RADIUS, SHADOWS, SPACING } from "../theme";
import { FLOATING_BAR_CLEARANCE } from "../components/FloatingTabBar";
import {
  Badge,
  Banner,
  Card,
  EmptyBox,
  FilterChip,
  GlassPill,
  HeroBackdrop,
  IconSquare,
  PackageCodePill,
  PrimaryButton,
  PriorityBadge,
  ProgressBar,
  SecondaryButton,
  SectionTitle,
  StatusBadge,
  type IconName,
} from "../components/UI";

const REVERIFY_PREVIEW_LIMIT = 2;

type AgenFilter = "semua" | "prioritas" | "diantar" | "jadwal" | "verifikasi";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function HomeScreen() {
  const insets = useSafeAreaInsets();
  const { user, snapshot, locById, syncing, syncError, queue, now, syncNow } = useApp();
  const stackNav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const tabNav = useNavigation<BottomTabNavigationProp<MainTabParamList>>();
  const [showAllReverify, setShowAllReverify] = useState(false);
  const [filter, setFilter] = useState<AgenFilter>("semua");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  const today = witaDateKey(now);

  const agenData = useMemo(() => {
    if (!user || user.role !== "agen_perlinsos") return null;
    const mine = snapshot.packages.filter((p) => p.current_holder_uid === user.uid);
    const reverify = mine
      .filter((p) => p.status === "DITERIMA_WARGA" && p.has_anomaly)
      .sort((a, b) => b.last_updated_at - a.last_updated_at);
    const active = mine
      .filter((p) => p.status === "DALAM_PENGANTARAN")
      .sort((a, b) => {
        if (a.priority_home_delivery !== b.priority_home_delivery) {
          return a.priority_home_delivery ? -1 : 1;
        }
        return a.stage_entered_at - b.stage_entered_at;
      });
    const rescheduled = mine
      .filter((p) => p.status === "DIJADWALKAN_ULANG")
      .sort((a, b) => (a.next_visit?.date ?? "").localeCompare(b.next_visit?.date ?? ""));
    const doneToday = mine.filter(
      (p) =>
        p.status === "DITERIMA_WARGA" &&
        !p.has_anomaly &&
        witaDateKey(p.delivery_proof?.timestamp ?? 0) === today,
    );
    const priority = active.filter((p) => p.priority_home_delivery);
    return { reverify, active, rescheduled, doneToday, priority };
  }, [snapshot.packages, today, user]);

  const kelurahanData = useMemo(() => {
    if (!user || user.role !== "petugas_kelurahan") return null;
    const mine = snapshot.packages.filter((p) => p.kelurahan === user.kelurahan);
    const incoming = mine
      .filter((p) => p.status === "KELUAR_GUDANG")
      .sort((a, b) => a.stage_entered_at - b.stage_entered_at);
    const atOffice = mine
      .filter((p) => p.status === "DI_KELURAHAN")
      .sort((a, b) => a.stage_entered_at - b.stage_entered_at);
    const verify = mine.filter((p) => p.needs_verification);
    const delivered = mine.filter((p) => p.status === "DITERIMA_WARGA");
    return { incoming, atOffice, verify, delivered, total: mine.length };
  }, [snapshot.packages, user]);

  const gudangData = useMemo(() => {
    if (!user || user.role !== "petugas_gudang") return null;
    const waiting = snapshot.packages.filter((p) => p.status === "TERVALIDASI");
    const outToday = snapshot.logs.filter(
      (l) => l.status_after === "KELUAR_GUDANG" && witaDateKey(l.timestamp) === today,
    );
    const byKel = new Map<string, number>();
    for (const p of waiting) byKel.set(p.kelurahan, (byKel.get(p.kelurahan) ?? 0) + 1);
    const kelList = Array.from(byKel.entries()).sort((a, b) => b[1] - a[1]);
    return { waitingCount: waiting.length, outTodayCount: outToday.length, kelList };
  }, [snapshot.logs, snapshot.packages, today, user]);

  if (!user) return null;

  const visibleReverify = agenData
    ? showAllReverify
      ? agenData.reverify
      : agenData.reverify.slice(0, REVERIFY_PREVIEW_LIMIT)
    : [];
  const hiddenReverifyCount = agenData
    ? Math.max(0, agenData.reverify.length - visibleReverify.length)
    : 0;

  // Ringkasan angka hero & progres (seluruhnya dari data langsung)
  const heroSummary = (() => {
    if (agenData) {
      const totalTugas =
        agenData.active.length +
        agenData.doneToday.length +
        agenData.reverify.length +
        agenData.rescheduled.length;
      const selesai = agenData.doneToday.length;
      return {
        bigNumber: `${selesai} / ${totalTugas} Paket`,
        pillText: agenData.priority.length > 0 ? `${agenData.priority.length} Prioritas` : "Siap Antar",
        pillTone: (agenData.priority.length > 0 ? "warning" : "primary") as "warning" | "primary",
        subtitle: `Progres Hari Ini · ${agenData.active.length} masih diantar`,
        ratio: totalTugas > 0 ? selesai / totalTugas : 0,
        icon: "local-shipping" as IconName,
      };
    }
    if (kelurahanData) {
      const total = kelurahanData.incoming.length + kelurahanData.atOffice.length;
      return {
        bigNumber: `${kelurahanData.atOffice.length} Siap Ambil`,
        pillText: `${kelurahanData.incoming.length} Masuk`,
        pillTone: "primary" as const,
        subtitle: `Progres Kelurahan · ${kelurahanData.delivered.length} diterima warga`,
        ratio: kelurahanData.total > 0 ? kelurahanData.delivered.length / kelurahanData.total : 0,
        icon: "apartment" as IconName,
      };
    }
    const waiting = gudangData?.waitingCount ?? 0;
    const outToday = gudangData?.outTodayCount ?? 0;
    const denom = waiting + outToday;
    return {
      bigNumber: `${outToday} Berangkat`,
      pillText: `${waiting} Menunggu`,
      pillTone: "warning" as const,
      subtitle: `Progres Gudang · ${gudangData?.kelList.length ?? 0} kelurahan antre`,
      ratio: denom > 0 ? outToday / denom : 0,
      icon: "inventory-2" as IconName,
    };
  })();

  // Podium / 3 kolom ringkasan visual (mengikuti kartu tengah pada referensi)
  const overviewColumns: {
    rankLabel: string;
    title: string;
    value: number;
    caption: string;
    color: string;
    icon: IconName;
    featured?: boolean;
    onPress?: () => void;
  }[] = (() => {
    if (agenData) {
      return [
        {
          rankLabel: "ANTAR",
          title: "Diantar",
          value: agenData.active.length,
          caption: "Aktif",
          color: COLORS.primary,
          icon: "local-shipping",
        },
        {
          rankLabel: "SELESAI",
          title: "Selesai",
          value: agenData.doneToday.length,
          caption: "Hari ini",
          color: COLORS.success,
          icon: "check-circle",
          featured: true,
        },
        {
          rankLabel: agenData.reverify.length > 0 ? "CEK ULANG" : "JADWAL",
          title: agenData.reverify.length > 0 ? "Verifikasi" : "Jadwal",
          value: agenData.reverify.length > 0 ? agenData.reverify.length : agenData.rescheduled.length,
          caption: agenData.reverify.length > 0 ? "Perlu foto" : "Ulang",
          color: agenData.reverify.length > 0 ? COLORS.danger : COLORS.warning,
          icon: agenData.reverify.length > 0 ? "report-problem" : "event-repeat",
        },
      ];
    }
    if (kelurahanData) {
      return [
        {
          rankLabel: "GUDANG",
          title: "Dari Gudang",
          value: kelurahanData.incoming.length,
          caption: "Perjalanan",
          color: COLORS.primary,
          icon: "local-shipping",
        },
        {
          rankLabel: "KANTOR",
          title: "Di Kelurahan",
          value: kelurahanData.atOffice.length,
          caption: "Siap ambil",
          color: COLORS.success,
          icon: "inventory-2",
          featured: true,
        },
        {
          rankLabel: "CEK",
          title: "Verifikasi",
          value: kelurahanData.verify.length,
          caption: "Perlu cek",
          color: COLORS.warning,
          icon: "verified",
        },
      ];
    }
    const top3 = gudangData?.kelList.slice(0, 3) ?? [];
    const second = top3[1];
    const first = top3[0];
    const third = top3[2];
    return [
      {
        rankLabel: "#2",
        title: second ? `Kel. ${second[0]}` : "Kelurahan 2",
        value: second ? second[1] : 0,
        caption: "Menunggu",
        color: COLORS.primary,
        icon: "location-city",
        onPress: second
          ? () => stackNav.navigate("WarehousePackages", { kelurahan: second[0] })
          : undefined,
      },
      {
        rankLabel: "#1",
        title: first ? `Kel. ${first[0]}` : "Kelurahan 1",
        value: first ? first[1] : 0,
        caption: "Terbanyak",
        color: COLORS.warning,
        icon: "apartment",
        featured: true,
        onPress: first
          ? () => stackNav.navigate("WarehousePackages", { kelurahan: first[0] })
          : undefined,
      },
      {
        rankLabel: "#3",
        title: third ? `Kel. ${third[0]}` : "Kelurahan 3",
        value: third ? third[1] : 0,
        caption: "Menunggu",
        color: COLORS.success,
        icon: "place",
        onPress: third
          ? () => stackNav.navigate("WarehousePackages", { kelurahan: third[0] })
          : undefined,
      },
    ];
  })();

  // Paket aktif yang ditampilkan berdasarkan filter untuk Agen Perlinsos
  const filteredAgenPackages = useMemo(() => {
    if (!agenData) return [];
    if (filter === "prioritas") return agenData.priority;
    if (filter === "diantar") return agenData.active;
    if (filter === "jadwal") return agenData.rescheduled;
    if (filter === "verifikasi") return agenData.reverify;
    return [...agenData.active, ...agenData.rescheduled];
  }, [agenData, filter]);

  const featuredPkg = filter === "semua" || filter === "diantar" || filter === "prioritas"
    ? filteredAgenPackages[0]
    : undefined;
  const restPackages = featuredPkg ? filteredAgenPackages.slice(1) : filteredAgenPackages;

  const shortName = user.name.split(" ").slice(0, 2).join(" ");

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + FLOATING_BAR_CLEARANCE }}
      refreshControl={
        <RefreshControl
          refreshing={syncing}
          onRefresh={() => void syncNow(false)}
          tintColor={COLORS.onNavy}
          colors={[COLORS.primary]}
        />
      }
    >
      {/* Hero Navy Melengkung */}
      <HeroBackdrop topInset={insets.top} bottomPadding={62}>
        <View style={styles.topPillsRow}>
          <GlassPill>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: syncing ? COLORS.warning : COLORS.success },
              ]}
            />
            <Text style={styles.glassText} numberOfLines={1}>
              {user.kelurahan ? `Kel. ${user.kelurahan}` : "SAMPAI Makassar"}
            </Text>
          </GlassPill>

          <GlassPill onPress={() => tabNav.navigate("Riwayat")} style={{ paddingLeft: 6 }}>
            <View style={styles.avatarTiny}>
              <Text style={styles.avatarTinyText}>{getInitials(user.name)}</Text>
            </View>
            <Text style={styles.glassText} numberOfLines={1}>
              {shortName}
            </Text>
          </GlassPill>
        </View>
      </HeroBackdrop>

      <View style={styles.body}>
        {/* Kartu Progres Melayang */}
        <Card style={styles.progressHeroCard}>
          <View style={styles.progressHeroRow}>
            <View style={{ flex: 1, gap: 6 }}>
              <View style={styles.progressTitleRow}>
                <Text style={styles.progressBig}>{heroSummary.bigNumber}</Text>
                <Badge label={heroSummary.pillText} tone={heroSummary.pillTone} />
              </View>
              <Text style={styles.progressSub}>{heroSummary.subtitle}</Text>
              <View style={{ marginTop: 4 }}>
                <ProgressBar
                  ratio={heroSummary.ratio}
                  trackColor={COLORS.primarySoft}
                  fillColor={COLORS.primary}
                  height={9}
                />
              </View>
            </View>

            <View style={styles.emblemWrap}>
              <View style={styles.emblemOuter}>
                <View style={styles.emblemInner}>
                  <MaterialIcons name={heroSummary.icon} size={28} color={COLORS.primary} />
                </View>
              </View>
              <Text style={styles.emblemRole} numberOfLines={1}>
                {ROLE_LABEL[user.role].split(" ")[0]}
              </Text>
            </View>
          </View>
        </Card>

        {queue.length > 0 ? (
          <Banner
            tone="warning"
            icon="cloud-off"
            text={`${queue.length} aksi tersimpan offline di HP dan akan dikirim otomatis saat sinyal stabil.`}
          />
        ) : null}

        {syncError ? <Banner tone="danger" text={syncError} /> : null}

        {/* Kartu Ringkasan Visual 3 Kolom (mengikuti pola papan ringkasan referensi) */}
        <Card style={styles.overviewCard}>
          <View style={styles.overviewHeader}>
            <Text style={styles.overviewTitle}>
              {gudangData ? "Antrean Kelurahan" : "Ringkasan Tugas"}
            </Text>
            <Pressable
              onPress={() =>
                tabNav.navigate(user.role === "agen_perlinsos" ? "Rute" : "Scan")
              }
              style={styles.overviewLinkBtn}
            >
              <Text style={styles.overviewLink}>
                {user.role === "agen_perlinsos" ? "Lihat Rute >" : "Scan QR >"}
              </Text>
            </Pressable>
          </View>

          <View style={styles.podiumStage}>
            <View style={styles.podiumOrb} pointerEvents="none" />
            {(() => {
              const maxVal = Math.max(1, ...overviewColumns.map((c) => c.value));
              return overviewColumns.map((col) => {
                // Tinggi batang proporsional terhadap nilai tertinggi, dikunci di 58-108px agar aman untuk puluhan hingga ribuan
                const ratio = col.value / maxVal;
                const barHeight = Math.round(58 + ratio * 50);
                const isWarningFill = col.color === COLORS.warning;
                const isTop = col.value > 0 && col.value === maxVal;
                const formattedVal = col.value.toLocaleString("id-ID");
                const colInner = (
                  <>
                    <View
                      style={[
                        styles.podiumAvatar,
                        isTop && { borderColor: COLORS.warning, borderWidth: 2 },
                      ]}
                    >
                      <MaterialIcons name={col.icon} size={20} color={COLORS.navy} />
                    </View>
                    <Text style={styles.podiumName} numberOfLines={1}>
                      {col.title}
                    </Text>
                    <View
                      style={[
                        styles.podiumBlock,
                        { height: barHeight, backgroundColor: col.color },
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.75}
                        style={[
                          styles.podiumRank,
                          isWarningFill && { color: COLORS.onWarning },
                        ]}
                      >
                        {col.rankLabel}
                      </Text>
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.65}
                        style={[
                          styles.podiumCount,
                          isWarningFill && { color: COLORS.onWarning },
                        ]}
                      >
                        {formattedVal}
                      </Text>
                    </View>
                  </>
                );
                if (col.onPress) {
                  return (
                    <Pressable
                      key={col.title}
                      onPress={col.onPress}
                      accessibilityRole="button"
                      accessibilityLabel={`Buka daftar paket ${col.title}`}
                      style={({ pressed }) => [styles.podiumCol, pressed && { opacity: 0.85 }]}
                    >
                      {colInner}
                    </Pressable>
                  );
                }
                return (
                  <View key={col.title} style={styles.podiumCol}>
                    {colInner}
                  </View>
                );
              });
            })()}
          </View>
        </Card>

        {/* Konten Agen Perlinsos */}
        {agenData ? (
          <>
            {/* Chip Filter Horizontal */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chipScroll}
              style={{ marginHorizontal: -SPACING.lg }}
            >
              <FilterChip
                label="Semua"
                active={filter === "semua"}
                onPress={() => setFilter("semua")}
              />
              <FilterChip
                label="Prioritas"
                count={agenData.priority.length}
                active={filter === "prioritas"}
                onPress={() => setFilter("prioritas")}
              />
              <FilterChip
                label="Diantar"
                count={agenData.active.length}
                active={filter === "diantar"}
                onPress={() => setFilter("diantar")}
              />
              <FilterChip
                label="Jadwal Ulang"
                count={agenData.rescheduled.length}
                active={filter === "jadwal"}
                onPress={() => setFilter("jadwal")}
              />
              {agenData.reverify.length > 0 ? (
                <FilterChip
                  label="Verifikasi"
                  count={agenData.reverify.length}
                  active={filter === "verifikasi"}
                  onPress={() => setFilter("verifikasi")}
                />
              ) : null}
            </ScrollView>

            {/* Bagian Perlu Verifikasi Ulang (tetap terlihat di filter Semua atau Verifikasi) */}
            {(filter === "semua" || filter === "verifikasi") && agenData.reverify.length > 0 ? (
              <View style={styles.section}>
                <SectionTitle
                  title="Perlu Verifikasi Ulang"
                  count={agenData.reverify.length}
                  subtitle="Foto atau lokasi perlu dikirim ulang."
                  right={
                    agenData.reverify.length > REVERIFY_PREVIEW_LIMIT ? (
                      <Pressable onPress={() => setShowAllReverify((v) => !v)}>
                        <Text style={styles.overviewLink}>
                          {showAllReverify ? "Ringkas" : "Lihat semua"}
                        </Text>
                      </Pressable>
                    ) : null
                  }
                />
                {visibleReverify.map((pkg) => (
                  <PastelFeaturedCard
                    key={pkg.id}
                    pkg={pkg}
                    loc={locById.get(pkg.id)}
                    now={now}
                    reverify
                    onOpenMap={() => stackNav.navigate("Navigation", { packageId: pkg.id })}
                    onDeliver={() => stackNav.navigate("Deliver", { packageId: pkg.id })}
                  />
                ))}
                {agenData.reverify.length > REVERIFY_PREVIEW_LIMIT ? (
                  <SecondaryButton
                    title={
                      showAllReverify
                        ? "Tampilkan lebih sedikit"
                        : `Lihat ${hiddenReverifyCount} paket lainnya`
                    }
                    icon={showAllReverify ? "expand-less" : "expand-more"}
                    compact
                    onPress={() => setShowAllReverify((v) => !v)}
                  />
                ) : null}
              </View>
            ) : null}

            {/* Header Daftar Pengantaran + Toggle Grid / List */}
            {filter !== "verifikasi" ? (
              <View style={styles.section}>
                <View style={styles.listHeaderRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sectionHeading}>Daftar Pengantaran</Text>
                    <Text style={styles.sectionSub}>
                      Prioritas lansia dan disabilitas otomatis di atas.
                    </Text>
                  </View>

                  <View style={[styles.viewToggle, SHADOWS.subtle]}>
                    <Pressable
                      onPress={() => setViewMode("grid")}
                      accessibilityLabel="Tampilan kotak"
                      style={[
                        styles.viewToggleBtn,
                        viewMode === "grid" && styles.viewToggleBtnActive,
                      ]}
                    >
                      <MaterialIcons
                        name="grid-view"
                        size={19}
                        color={viewMode === "grid" ? COLORS.onPrimary : COLORS.textMuted}
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => setViewMode("list")}
                      accessibilityLabel="Tampilan daftar"
                      style={[
                        styles.viewToggleBtn,
                        viewMode === "list" && styles.viewToggleBtnActive,
                      ]}
                    >
                      <MaterialIcons
                        name="view-list"
                        size={20}
                        color={viewMode === "list" ? COLORS.onPrimary : COLORS.textMuted}
                      />
                    </Pressable>
                  </View>
                </View>

                {filteredAgenPackages.length === 0 ? (
                  <EmptyBox
                    icon="inventory-2"
                    title="Belum ada paket di kategori ini"
                    body="Scan QR paket di kantor kelurahan lewat tombol QR biru di kanan bawah untuk mengambil antaran."
                  />
                ) : viewMode === "grid" ? (
                  <View style={{ gap: SPACING.md }}>
                    {featuredPkg ? (
                      <PastelFeaturedCard
                        pkg={featuredPkg}
                        loc={locById.get(featuredPkg.id)}
                        now={now}
                        onOpenMap={() =>
                          stackNav.navigate("Navigation", { packageId: featuredPkg.id })
                        }
                        onDeliver={() =>
                          stackNav.navigate("Deliver", { packageId: featuredPkg.id })
                        }
                      />
                    ) : null}

                    {restPackages.length > 0 ? (
                      <View style={styles.gridWrap}>
                        {restPackages.map((pkg) => (
                          <PastelGridCard
                            key={pkg.id}
                            pkg={pkg}
                            loc={locById.get(pkg.id)}
                            now={now}
                            onDeliver={() =>
                              stackNav.navigate("Deliver", { packageId: pkg.id })
                            }
                          />
                        ))}
                      </View>
                    ) : null}
                  </View>
                ) : (
                  <View style={{ gap: SPACING.md }}>
                    {filteredAgenPackages.map((pkg) => (
                      <PastelFeaturedCard
                        key={pkg.id}
                        pkg={pkg}
                        loc={locById.get(pkg.id)}
                        now={now}
                        onOpenMap={() =>
                          stackNav.navigate("Navigation", { packageId: pkg.id })
                        }
                        onDeliver={() =>
                          stackNav.navigate("Deliver", { packageId: pkg.id })
                        }
                      />
                    ))}
                  </View>
                )}
              </View>
            ) : null}
          </>
        ) : null}

        {/* Konten Petugas Kelurahan */}
        {kelurahanData ? (
          <>
            <Pressable
              onPress={() => stackNav.navigate("Address")}
              accessibilityRole="button"
              accessibilityLabel="Buka Data Alamat Pengantaran"
              style={({ pressed }) => [
                {
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 12,
                  minHeight: 64,
                  padding: SPACING.md,
                  borderRadius: RADIUS.lg,
                  backgroundColor: COLORS.surface,
                  borderWidth: 1,
                  borderColor: COLORS.border,
                },
                pressed && { opacity: 0.85 },
              ]}
            >
              <IconSquare
                icon="edit-location"
                bg={COLORS.primaryTint}
                color={COLORS.primary}
                size={42}
              />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: "800", color: COLORS.navy }}>
                  Data Alamat Pengantaran
                </Text>
                <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 2 }}>
                  Lengkapi lokasi rumah dan patokan penerima dari Perlinsos
                </Text>
              </View>
              <MaterialIcons name="chevron-right" size={22} color={COLORS.textMuted} />
            </Pressable>
            <SimplePackageList
              title="Dari Gudang"
              subtitle="Scan QR saat paket tiba di kantor kelurahan."
              list={kelurahanData.incoming}
              now={now}
              tone="primary"
              empty="Tidak ada paket dalam perjalanan dari gudang."
            />
            <SimplePackageList
              title="Siap Diambil Agen"
              subtitle="Agen memindai QR saat mengambil paket untuk diantar."
              list={kelurahanData.atOffice}
              now={now}
              tone="success"
              empty="Semua paket sudah diambil Agen Perlinsos."
            />
          </>
        ) : null}

        {/* Konten Petugas Gudang */}
        {gudangData ? (
          <View style={styles.section}>
            <SectionTitle
              title="Menunggu Berangkat"
              count={gudangData.waitingCount}
              subtitle="Ketuk kelurahan untuk melihat daftar paket, menampilkan QR di layar, atau memberangkatkan."
            />
            {gudangData.kelList.length === 0 ? (
              <EmptyBox
                icon="check-circle-outline"
                title="Semua paket sudah berangkat"
                body="Tidak ada paket menunggu di gudang."
              />
            ) : (
              <View style={{ gap: SPACING.sm }}>
                {gudangData.kelList.map(([kel, count], idx) => (
                  <Pressable
                    key={kel}
                    onPress={() => stackNav.navigate("WarehousePackages", { kelurahan: kel })}
                    accessibilityRole="button"
                    accessibilityLabel={`Lihat ${count} paket Kel. ${kel}`}
                    style={({ pressed }) => [pressed && { opacity: 0.86 }]}
                  >
                    <Card style={styles.kelCard}>
                      <View style={styles.kelLeft}>
                        <IconSquare
                          icon="location-city"
                          bg={idx === 0 ? COLORS.warningSoft : COLORS.primaryTint}
                          color={idx === 0 ? COLORS.onWarningSoft : COLORS.primary}
                          size={42}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.kelName} numberOfLines={1}>
                            Kel. {kel}
                          </Text>
                          <Text style={styles.kelSub}>Ketuk untuk daftar paket & QR</Text>
                        </View>
                      </View>
                      <View style={styles.kelRight}>
                        <Badge label={`${count} paket`} tone="primary" />
                        <MaterialIcons name="chevron-right" size={20} color={COLORS.textMuted} />
                      </View>
                    </Card>
                  </Pressable>
                ))}
              </View>
            )}
          </View>
        ) : null}
      </View>
    </ScrollView>
  );
}

function getPastelTheme(pkg: Package, reverify: boolean) {
  if (reverify) {
    return {
      bg: COLORS.dangerSoft,
      titleColor: COLORS.onDangerSoft,
      subColor: "#7F2329",
      icon: "report-problem" as IconName,
      iconBg: "#FFFFFF",
      iconColor: COLORS.dangerStrong,
      tagText: "Verifikasi Ulang",
      tagColor: COLORS.dangerStrong,
    };
  }
  if (pkg.priority_reason) {
    return {
      bg: COLORS.warningSoft,
      titleColor: COLORS.onWarningSoft,
      subColor: "#6B5218",
      icon: "accessible" as IconName,
      iconBg: "#FFFFFF",
      iconColor: COLORS.onWarningSoft,
      tagText: pkg.priority_reason === "LANSIA" ? "Prioritas Lansia" : "Prioritas Disabilitas",
      tagColor: COLORS.onWarningSoft,
    };
  }
  if (pkg.status === "DIJADWALKAN_ULANG") {
    return {
      bg: "#EEF3FF",
      titleColor: COLORS.navy,
      subColor: COLORS.textMuted,
      icon: "event-repeat" as IconName,
      iconBg: "#FFFFFF",
      iconColor: COLORS.primary,
      tagText: "Jadwal Ulang",
      tagColor: COLORS.primary,
    };
  }
  return {
    bg: COLORS.successSoft,
    titleColor: COLORS.onSuccessSoft,
    subColor: "#1E5E44",
    icon: "local-shipping" as IconName,
    iconBg: "#FFFFFF",
    iconColor: COLORS.success,
    tagText: "Dalam Pengantaran",
    tagColor: COLORS.success,
  };
}

function PastelFeaturedCard({
  pkg,
  loc,
  now,
  reverify = false,
  onOpenMap,
  onDeliver,
}: {
  pkg: Package;
  loc?: RecipientLocation;
  now: number;
  reverify?: boolean;
  onOpenMap: () => void;
  onDeliver: () => void;
}) {
  const delayed = isDelayed(pkg, now);
  const theme = getPastelTheme(pkg, reverify);

  return (
    <Pressable
      onPress={onDeliver}
      style={({ pressed }) => [
        styles.featuredPastel,
        { backgroundColor: theme.bg },
        pressed && { opacity: 0.94, transform: [{ scale: 0.99 }] },
      ]}
    >
      <View style={styles.pastelTopRow}>
        <View style={styles.whiteTagPill}>
          <MaterialIcons name={theme.icon} size={15} color={theme.tagColor} />
          <Text style={[styles.whiteTagText, { color: theme.tagColor }]}>
            {theme.tagText}
          </Text>
        </View>
        <PackageCodePill code={pkg.id} surface="white" />
      </View>

      <View style={styles.featuredMainRow}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={[styles.featuredTitle, { color: theme.titleColor }]}>
            {pkg.recipient_masked_name.replace(/\(RT (\d+)\)/, `(${pkg.rt_rw})`)}
          </Text>
          <Text style={[styles.featuredSub, { color: theme.subColor }]}>
            Kel. {pkg.kelurahan} · {pkg.item_type}
          </Text>
          {loc ? (
            <Text style={[styles.featuredAddress, { color: theme.subColor }]} numberOfLines={2}>
              {loc.patokan || loc.alamat_teks}
            </Text>
          ) : null}
        </View>

        <View style={styles.featuredIconOrb}>
          <MaterialIcons name={theme.icon} size={28} color={theme.iconColor} />
        </View>
      </View>

      {delayed ? (
        <View style={styles.inlineWarning}>
          <MaterialIcons name="schedule" size={14} color={COLORS.dangerStrong} />
          <Text style={styles.inlineWarningText}>
            Lebih dari 24 jam ({formatDurasi(now - pkg.stage_entered_at)})
          </Text>
        </View>
      ) : null}

      {pkg.next_visit && pkg.status === "DIJADWALKAN_ULANG" ? (
        <Text style={[styles.featuredSub, { color: theme.titleColor, fontWeight: "600" }]}>
          Jadwal: {formatDateKey(pkg.next_visit.date)}, sesi {pkg.next_visit.session.toLowerCase()}
        </Text>
      ) : null}

      {reverify && pkg.delivery_proof?.ai_note ? (
        <Text style={[styles.featuredSub, { color: COLORS.onDangerSoft, fontWeight: "600" }]}>
          Catatan: {pkg.delivery_proof.ai_note}
        </Text>
      ) : null}

      <View style={styles.pastelFooterRow}>
        <View style={styles.pastelActionLeft}>
          {loc ? (
            <Pressable
              onPress={onOpenMap}
              style={styles.whiteActionPill}
            >
              <MaterialIcons name="directions" size={15} color={COLORS.navy} />
              <Text style={styles.whiteActionText}>Peta</Text>
            </Pressable>
          ) : null}
          <View style={styles.whiteActionPill}>
            <Text style={[styles.whiteActionText, { color: theme.tagColor }]}>
              {reverify ? "Verifikasi ulang" : "Bukti terima"}
            </Text>
          </View>
        </View>
        <View style={styles.arrowCircle}>
          <MaterialIcons name="arrow-forward" size={18} color={theme.titleColor} />
        </View>
      </View>
    </Pressable>
  );
}

function PastelGridCard({
  pkg,
  loc,
  now,
  onDeliver,
}: {
  pkg: Package;
  loc?: RecipientLocation;
  now: number;
  onDeliver: () => void;
}) {
  const delayed = isDelayed(pkg, now);
  const theme = getPastelTheme(pkg, false);

  return (
    <Pressable
      onPress={onDeliver}
      style={({ pressed }) => [
        styles.gridCard,
        { backgroundColor: theme.bg },
        pressed && { opacity: 0.92, transform: [{ scale: 0.985 }] },
      ]}
    >
      <View style={styles.gridTopRow}>
        <View style={styles.gridCodePill}>
          <Text style={styles.gridCodeText} numberOfLines={1}>
            {pkg.id.replace("PKT-", "")}
          </Text>
        </View>
        <View style={styles.gridStatusCircle}>
          <MaterialIcons
            name={delayed ? "schedule" : theme.icon}
            size={15}
            color={delayed ? COLORS.dangerStrong : theme.iconColor}
          />
        </View>
      </View>

      <View style={styles.gridCenterOrb}>
        <MaterialIcons name={theme.icon} size={30} color={theme.iconColor} />
      </View>

      <View style={{ gap: 3 }}>
        <Text style={[styles.gridTitle, { color: theme.titleColor }]} numberOfLines={1}>
          {pkg.recipient_masked_name.replace(/\(RT (\d+)\)/, "").trim()}
        </Text>
        <Text style={[styles.gridSub, { color: theme.subColor }]} numberOfLines={2}>
          {pkg.rt_rw} · {loc?.patokan || loc?.alamat_teks || pkg.item_type}
        </Text>
      </View>

      <View style={styles.gridBottomRow}>
        <View style={styles.gridChip}>
          <Text style={[styles.gridChipText, { color: theme.tagColor }]} numberOfLines={1}>
            {pkg.priority_reason
              ? pkg.priority_reason === "LANSIA"
                ? "Lansia"
                : "Disabilitas"
              : pkg.status === "DIJADWALKAN_ULANG"
                ? "Jadwal"
                : "Antar"}
          </Text>
        </View>
        <MaterialIcons name="arrow-forward" size={18} color={theme.titleColor} />
      </View>
    </Pressable>
  );
}

function SimplePackageList({
  title,
  subtitle,
  list,
  now,
  tone,
  empty,
}: {
  title: string;
  subtitle: string;
  list: Package[];
  now: number;
  tone: "primary" | "success";
  empty: string;
}) {
  const bg = tone === "success" ? COLORS.successSoft : COLORS.primaryTint;
  const fg = tone === "success" ? COLORS.onSuccessSoft : COLORS.navy;
  return (
    <View style={styles.section}>
      <SectionTitle title={title} count={list.length} subtitle={subtitle} />
      {list.length === 0 ? (
        <EmptyBox icon="inventory-2" title="Tidak ada paket" body={empty} />
      ) : (
        <View style={{ gap: SPACING.sm }}>
          {list.slice(0, 30).map((p) => (
            <View key={p.id} style={[styles.simplePastelCard, { backgroundColor: bg }]}>
              <View style={styles.pastelTopRow}>
                <PackageCodePill code={p.id} surface="white" />
                <View style={{ flexDirection: "row", gap: 6 }}>
                  {p.priority_reason ? <PriorityBadge reason={p.priority_reason} surface="white" /> : null}
                  {isDelayed(p, now) ? (
                    <Badge
                      label={formatDurasi(now - p.stage_entered_at)}
                      tone="danger"
                      surface="white"
                      icon="schedule"
                    />
                  ) : null}
                </View>
              </View>
              <Text style={[styles.simpleTitle, { color: fg }]}>{p.recipient_masked_name}</Text>
              <Text style={styles.simpleMeta}>
                {p.item_type} · {formatWita(p.stage_entered_at)}
              </Text>
            </View>
          ))}
          {list.length > 30 ? (
            <Text style={styles.moreText}>dan {list.length - 30} paket lainnya</Text>
          ) : null}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  topPillsRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
  },
  glassText: {
    color: COLORS.onNavy,
    fontSize: 13,
    fontWeight: "700",
    maxWidth: 150,
  },
  avatarTiny: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarTinyText: {
    color: COLORS.navy,
    fontSize: 11,
    fontWeight: "800",
  },
  body: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.lg,
  },
  progressHeroCard: {
    marginTop: -42,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
  },
  progressHeroRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  progressTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  progressBig: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.navy,
    letterSpacing: -0.4,
  },
  progressSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    fontWeight: "500",
  },
  emblemWrap: {
    alignItems: "center",
    gap: 4,
  },
  emblemOuter: {
    width: 66,
    height: 66,
    borderRadius: 22,
    backgroundColor: COLORS.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  emblemInner: {
    width: 50,
    height: 50,
    borderRadius: 16,
    backgroundColor: COLORS.primarySoft,
    alignItems: "center",
    justifyContent: "center",
  },
  emblemRole: {
    fontSize: 11,
    fontWeight: "700",
    color: COLORS.textMuted,
    maxWidth: 68,
  },
  overviewCard: {
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  overviewHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  overviewTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.navy,
  },
  overviewLinkBtn: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  overviewLink: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.primary,
  },
  podiumStage: {
    backgroundColor: COLORS.navy,
    borderRadius: RADIUS.lg,
    paddingTop: SPACING.lg,
    paddingHorizontal: SPACING.md,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 8,
    overflow: "hidden",
  },
  podiumOrb: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: COLORS.primary,
    opacity: 0.2,
    top: -60,
    right: -30,
  },
  podiumCol: {
    flex: 1,
    alignItems: "center",
    gap: 6,
  },
  podiumAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  podiumName: {
    color: COLORS.onNavy,
    fontSize: 12,
    fontWeight: "700",
    textAlign: "center",
  },
  podiumBlock: {
    width: "100%",
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  podiumRank: {
    color: COLORS.onPrimary,
    fontSize: 10,
    fontWeight: "800",
    opacity: 0.9,
  },
  podiumCount: {
    color: COLORS.onPrimary,
    fontFamily: MONO_FONT,
    fontSize: 20,
    fontWeight: "800",
    marginTop: 2,
  },
  chipScroll: {
    paddingHorizontal: SPACING.lg,
    gap: 10,
  },
  section: {
    gap: SPACING.md,
  },
  listHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  sectionHeading: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.navy,
    letterSpacing: -0.2,
  },
  sectionSub: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
  },
  viewToggle: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 3,
    gap: 2,
  },
  viewToggleBtn: {
    width: 38,
    height: 34,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  viewToggleBtnActive: {
    backgroundColor: COLORS.primary,
  },
  featuredPastel: {
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  pastelTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  whiteTagPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  whiteTagText: {
    fontSize: 12,
    fontWeight: "700",
  },
  featuredMainRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  featuredTitle: {
    fontSize: 19,
    fontWeight: "800",
    letterSpacing: -0.2,
  },
  featuredSub: {
    fontSize: 13,
    lineHeight: 18,
  },
  featuredAddress: {
    fontSize: 13,
    fontWeight: "600",
    marginTop: 2,
  },
  featuredIconOrb: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineWarning: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
    alignSelf: "flex-start",
  },
  inlineWarningText: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.dangerStrong,
  },
  pastelFooterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  pastelActionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  whiteActionPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: COLORS.surface,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.full,
  },
  whiteActionText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
  },
  arrowCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: "rgba(255,255,255,0.7)",
    alignItems: "center",
    justifyContent: "center",
  },
  gridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: SPACING.md,
  },
  gridCard: {
    width: "47.8%",
    flexGrow: 1,
    borderRadius: RADIUS.xl,
    padding: 14,
    gap: 12,
    justifyContent: "space-between",
  },
  gridTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  gridCodePill: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
    maxWidth: "74%",
  },
  gridCodeText: {
    fontFamily: MONO_FONT,
    fontSize: 11,
    fontWeight: "800",
    color: COLORS.navy,
  },
  gridStatusCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  gridCenterOrb: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.78)",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "center",
    marginVertical: 2,
  },
  gridTitle: {
    fontSize: 16,
    fontWeight: "800",
  },
  gridSub: {
    fontSize: 12,
    lineHeight: 16,
  },
  gridBottomRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  gridChip: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
    maxWidth: "75%",
  },
  gridChipText: {
    fontSize: 12,
    fontWeight: "700",
  },
  simplePastelCard: {
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: 6,
  },
  simpleTitle: {
    fontSize: 16,
    fontWeight: "800",
    marginTop: 2,
  },
  simpleMeta: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  kelCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: SPACING.md,
    borderRadius: RADIUS.lg,
    gap: SPACING.sm,
  },
  kelLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  kelRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  kelName: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.navy,
  },
  kelSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  moreText: {
    padding: SPACING.sm,
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
  },
});
