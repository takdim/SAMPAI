import React, { useEffect, useMemo, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { useLiveLocation } from "../lib/useLiveLocation";
import {
  distanceM,
  formatJarak,
  nearestNeighborOrder,
  buildRecipientContact,
  openMapNavigation,
  openRecipientSms,
  openRecipientWhatsApp,
  RADIUS_ANTAR_M,
  routeLengthM,
  witaDateKey,
} from "../lib/domain";
import { getRouteOrder, saveRouteOrder } from "../lib/storage";
import type { RootStackParamList } from "../navigation";
import type { Package, RecipientLocation } from "../types";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "../theme";
import { FLOATING_BAR_CLEARANCE } from "../components/FloatingTabBar";
import { RouteMapView } from "../components/RouteMapView";
import {
  Badge,
  Banner,
  Card,
  EmptyBox,
  GlassPill,
  HeroBackdrop,
  PackageCodePill,
  PrimaryButton,
  PriorityBadge,
  ProgressBar,
  SecondaryButton,
} from "../components/UI";

interface StopItem {
  pkg: Package;
  loc: RecipientLocation;
  done: boolean;
}

export function RouteScreen() {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const stackNav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, snapshot, locById, now, syncing, syncNow } = useApp();
  const gps = useLiveLocation(isFocused);
  const [order, setOrder] = useState<string[] | null>(null);

  const today = witaDateKey(now);

  const { stops, withoutLoc } = useMemo(() => {
    if (!user || user.role !== "agen_perlinsos") return { stops: [] as StopItem[], withoutLoc: 0 };
    const held = snapshot.packages.filter((p) => p.current_holder_uid === user.uid);
    const list: StopItem[] = [];
    let missing = 0;
    for (const p of held) {
      const reverify = p.status === "DITERIMA_WARGA" && p.has_anomaly;
      const due =
        reverify ||
        p.status === "DALAM_PENGANTARAN" ||
        (p.status === "DIJADWALKAN_ULANG" && !!p.next_visit && p.next_visit.date <= today);
      const done =
        !reverify &&
        p.status === "DITERIMA_WARGA" &&
        witaDateKey(p.delivery_proof?.timestamp ?? 0) === today;
      if (!due && !done) continue;
      const loc = locById.get(p.id);
      if (!loc) {
        missing++;
        continue;
      }
      list.push({ pkg: p, loc, done });
    }
    return { stops: list, withoutLoc: missing };
  }, [locById, snapshot.packages, today, user]);

  useEffect(() => {
    if (!user || stops.length === 0) return;
    let cancelled = false;

    const initOrder = async () => {
      const saved = await getRouteOrder(user.uid, today);
      if (cancelled) return;
      const ids = new Set(stops.map((s) => s.pkg.id));
      const base = saved ? saved.filter((id) => ids.has(id)) : [];
      const fresh = stops.filter((s) => !base.includes(s.pkg.id));
      if (base.length > 0) {
        const startPt =
          stops.find((s) => s.pkg.id === base[base.length - 1])?.loc ??
          gps.point ??
          stops[0].loc;
        const freshOrdered = nearestNeighborOrder(
          startPt,
          fresh.map((s) => ({ id: s.pkg.id, lat: s.loc.lat, lng: s.loc.lng })),
        );
        setOrder([...base, ...freshOrdered]);
      } else {
        const origin = gps.point ?? stops[0].loc;
        const doneIds = stops.filter((s) => s.done).map((s) => s.pkg.id);
        const pendingIds = nearestNeighborOrder(
          origin,
          stops
            .filter((s) => !s.done)
            .map((s) => ({ id: s.pkg.id, lat: s.loc.lat, lng: s.loc.lng })),
        );
        setOrder([...pendingIds, ...doneIds]);
      }
    };

    void initOrder();
    return () => {
      cancelled = true;
    };
  }, [gps.point?.lat, gps.point?.lng, stops, today, user]);

  useEffect(() => {
    if (user && order && order.length > 0) {
      void saveRouteOrder(user.uid, today, order);
    }
  }, [order, today, user]);

  if (!user) return null;

  if (user.role !== "agen_perlinsos") {
    return (
      <View style={styles.screen}>
        <HeroBackdrop topInset={insets.top} bottomPadding={26}>
          <Text style={styles.heroTitle}>Rute Pengantaran</Text>
          <Text style={styles.heroSub}>Khusus Agen Perlinsos di lapangan</Text>
        </HeroBackdrop>
        <View style={styles.body}>
          <EmptyBox
            icon="alt-route"
            title="Rute khusus Agen Perlinsos"
            body="Daftar titik rumah penerima hanya ditampilkan untuk Agen Perlinsos yang sedang mengantar paket."
          />
        </View>
      </View>
    );
  }

  const byId = new Map(stops.map((s) => [s.pkg.id, s]));
  const ordered = (order ?? stops.map((s) => s.pkg.id))
    .map((id) => byId.get(id))
    .filter((s): s is StopItem => Boolean(s));
  const pending = ordered.filter((s) => !s.done);
  const doneCount = ordered.length - pending.length;
  const totalRemainingM = routeLengthM(
    gps.point,
    pending.map((s) => s.loc),
  );

  const reSortNearest = () => {
    if (!stops.length) return;
    const origin = gps.point ?? stops[0].loc;
    const doneIds = stops.filter((s) => s.done).map((s) => s.pkg.id);
    const pendingIds = nearestNeighborOrder(
      origin,
      stops
        .filter((s) => !s.done)
        .map((s) => ({ id: s.pkg.id, lat: s.loc.lat, lng: s.loc.lng })),
    );
    setOrder([...pendingIds, ...doneIds]);
  };

  const move = (id: string, dir: -1 | 1) => {
    const ids = ordered.map((s) => s.pkg.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    setOrder(ids);
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + FLOATING_BAR_CLEARANCE }}
      refreshControl={
        <RefreshControl
          refreshing={syncing}
          onRefresh={() => {
            void gps.refresh();
            void syncNow(false);
          }}
          tintColor={COLORS.onNavy}
          colors={[COLORS.primary]}
        />
      }
    >
      <HeroBackdrop topInset={insets.top} bottomPadding={58}>
        <View style={styles.heroTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Rute Antar</Text>
            <Text style={styles.heroSub}>
              {user.kelurahan ? `Wilayah Kel. ${user.kelurahan}` : "Pengantaran Hari Ini"}
            </Text>
          </View>
          <GlassPill onPress={() => void gps.refresh()}>
            <MaterialIcons
              name={gps.status === "siap" ? "gps-fixed" : "gps-not-fixed"}
              size={15}
              color={gps.status === "siap" ? COLORS.warning : COLORS.onNavyMuted}
            />
            <Text style={styles.glassText}>
              {gps.status === "siap" ? "GPS Aktif" : "Cari GPS"}
            </Text>
          </GlassPill>
        </View>
      </HeroBackdrop>

      <View style={styles.body}>
        {/* Kartu Ringkasan Rute Melayang */}
        <Card style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <View style={{ flex: 1, gap: 4 }}>
              <View style={styles.metricLine}>
                <Text style={styles.metricBig}>{pending.length} Tujuan</Text>
                {gps.point && pending.length > 0 ? (
                  <Badge label={`Est. ${formatJarak(totalRemainingM)}`} tone="primary" />
                ) : null}
              </View>
              <Text style={styles.sub}>
                {doneCount} selesai · {ordered.length} total titik hari ini
              </Text>
            </View>
          </View>

          <ProgressBar
            ratio={ordered.length > 0 ? doneCount / ordered.length : 0}
            trackColor={COLORS.primarySoft}
            fillColor={COLORS.success}
            height={9}
          />

          {gps.point ? (
            <Text style={styles.coords}>
              GPS: {gps.point.lat.toFixed(5)}, {gps.point.lng.toFixed(5)}
              {gps.point.accuracy_m ? ` (±${gps.point.accuracy_m} m)` : ""}
            </Text>
          ) : gps.error ? (
            <Banner tone="warning" text={gps.error} />
          ) : null}

          <View style={styles.topBtns}>
            <SecondaryButton
              title="Urutkan terdekat"
              icon="near-me"
              compact
              onPress={reSortNearest}
              disabled={!stops.length}
              style={{ flex: 1 }}
            />
            <SecondaryButton
              title="Perbarui GPS"
              icon="my-location"
              compact
              onPress={() => void gps.refresh()}
            />
          </View>
        </Card>

        {/* Peta Titik Kunjungan (Leaflet + OpenStreetMap, sama seperti /petugas/rute di web) */}
        {ordered.length > 0 ? (
          <View style={{ gap: SPACING.xs }}>
            <RouteMapView
              stops={ordered.map((s, idx) => ({
                id: s.pkg.id,
                order: idx + 1,
                lat: s.loc.lat,
                lng: s.loc.lng,
                label: `${idx + 1}. ${s.pkg.recipient_masked_name} (${s.pkg.id})`,
                done: s.done,
              }))}
              current={gps.point ? { lat: gps.point.lat, lng: gps.point.lng } : null}
              height={240}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12, paddingHorizontal: 4 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <View style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: COLORS.primary }} />
                <Text style={{ fontSize: 11, color: COLORS.textMuted }}>Belum diantar</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <View style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: COLORS.success }} />
                <Text style={{ fontSize: 11, color: COLORS.textMuted }}>Sudah diterima</Text>
              </View>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                <View style={{ width: 10, height: 10, borderRadius: 99, backgroundColor: COLORS.navy }} />
                <Text style={{ fontSize: 11, color: COLORS.textMuted }}>Posisi Anda</Text>
              </View>
            </View>
          </View>
        ) : null}

        {withoutLoc > 0 ? (
          <Banner
            tone="info"
            text={`${withoutLoc} paket belum memiliki titik rumah di database.`}
          />
        ) : null}

        {ordered.length === 0 ? (
          <EmptyBox
            icon="map"
            title="Belum ada rute hari ini"
            body="Ambil paket di kantor kelurahan lewat tombol Scan QR biru di kanan bawah agar titik antaran muncul di sini."
          />
        ) : (
          ordered.map((item, idx) => {
            const dist = gps.point ? Math.round(distanceM(gps.point, item.loc)) : null;
            const withinRange = dist !== null && dist <= RADIUS_ANTAR_M;
            const cardBg = item.done
              ? COLORS.surface
              : withinRange
                ? COLORS.successSoft
                : COLORS.surface;
            return (
              <Card
                key={item.pkg.id}
                style={[
                  styles.stopCard,
                  { backgroundColor: cardBg },
                  item.done && { opacity: 0.72 },
                  withinRange && !item.done && { borderColor: COLORS.success, borderWidth: 1.5 },
                ]}
              >
                <View style={styles.stopHeader}>
                  <View
                    style={[
                      styles.numBadge,
                      item.done && { backgroundColor: COLORS.success },
                      withinRange && !item.done && { backgroundColor: COLORS.success },
                    ]}
                  >
                    {item.done ? (
                      <MaterialIcons name="check" size={18} color={COLORS.onPrimary} />
                    ) : (
                      <Text style={styles.numText}>{idx + 1}</Text>
                    )}
                  </View>

                  <View style={{ flex: 1, gap: 5 }}>
                    <View style={styles.badgeRow}>
                      <PackageCodePill
                        code={item.pkg.id}
                        surface={withinRange && !item.done ? "white" : "soft"}
                      />
                      {item.pkg.priority_reason ? (
                        <PriorityBadge
                          reason={item.pkg.priority_reason}
                          surface={withinRange && !item.done ? "white" : "soft"}
                        />
                      ) : null}
                      {item.done ? (
                        <Badge label="Selesai" tone="success" icon="check-circle" />
                      ) : dist !== null ? (
                        <Badge
                          label={withinRange ? `${formatJarak(dist)} · Siap antar` : formatJarak(dist)}
                          tone={withinRange ? "success" : "primary"}
                          surface={withinRange ? "white" : "soft"}
                          icon="place"
                        />
                      ) : null}
                    </View>
                    <Text style={styles.name}>{item.pkg.recipient_masked_name}</Text>
                  </View>

                  <View style={styles.reorderCol}>
                    <Pressable
                      onPress={() => move(item.pkg.id, -1)}
                      disabled={idx === 0}
                      accessibilityLabel="Naikkan urutan"
                      style={[styles.arrowBtn, idx === 0 && { opacity: 0.3 }]}
                    >
                      <MaterialIcons name="keyboard-arrow-up" size={20} color={COLORS.navy} />
                    </Pressable>
                    <Pressable
                      onPress={() => move(item.pkg.id, 1)}
                      disabled={idx === ordered.length - 1}
                      accessibilityLabel="Turunkan urutan"
                      style={[styles.arrowBtn, idx === ordered.length - 1 && { opacity: 0.3 }]}
                    >
                      <MaterialIcons name="keyboard-arrow-down" size={20} color={COLORS.navy} />
                    </Pressable>
                  </View>
                </View>

                <View style={styles.addressBox}>
                  <MaterialIcons name="place" size={16} color={COLORS.primary} style={{ marginTop: 1 }} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.address}>{item.loc.patokan || item.loc.alamat_teks}</Text>
                    {item.loc.patokan && item.loc.alamat_teks ? (
                      <Text style={styles.sub}>{item.loc.alamat_teks}</Text>
                    ) : null}
                  </View>
                </View>

                {!item.done ? (
                  <View style={{ gap: SPACING.sm }}>
                    <View style={styles.actionRow}>
                      <SecondaryButton
                        title="Navigasi Maps"
                        icon="directions"
                        compact
                        onPress={() =>
                          void openMapNavigation(
                            item.loc.lat,
                            item.loc.lng,
                            `${item.pkg.id} ${item.pkg.recipient_masked_name}`,
                          )
                        }
                        style={{ flex: 1 }}
                      />
                      <PrimaryButton
                        title="Bukti terima"
                        icon="fact-check"
                        tone={withinRange ? "success" : "primary"}
                        compact
                        onPress={() => stackNav.navigate("Deliver", { packageId: item.pkg.id })}
                        style={{ flex: 1 }}
                      />
                    </View>
                    <View style={styles.actionRow}>
                      <SecondaryButton
                        title={`WA ${buildRecipientContact(item.pkg, user.name).displayPhone}`}
                        icon="chat"
                        compact
                        onPress={() => void openRecipientWhatsApp(item.pkg, user.name)}
                        style={{ flex: 1, backgroundColor: COLORS.successSoft, borderColor: COLORS.success }}
                      />
                      <SecondaryButton
                        title="SMS"
                        icon="sms"
                        compact
                        onPress={() => void openRecipientSms(item.pkg, user.name)}
                      />
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          })
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  heroTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.onNavy,
    letterSpacing: -0.2,
  },
  heroSub: {
    fontSize: 13,
    color: COLORS.onNavyMuted,
    marginTop: 2,
  },
  glassText: {
    color: COLORS.onNavy,
    fontSize: 12,
    fontWeight: "700",
  },
  body: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  summaryCard: {
    marginTop: -40,
    borderRadius: RADIUS.xl,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  metricLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexWrap: "wrap",
  },
  metricBig: {
    fontSize: 22,
    fontWeight: "800",
    color: COLORS.navy,
  },
  sub: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  coords: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  topBtns: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  stopCard: {
    borderRadius: RADIUS.lg,
    gap: SPACING.sm,
  },
  stopHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  numBadge: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.navy,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  numText: {
    color: COLORS.onNavy,
    fontSize: 14,
    fontWeight: "800",
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  name: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
  },
  addressBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.sm,
    padding: 10,
  },
  address: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  reorderCol: {
    gap: 4,
  },
  arrowBtn: {
    width: 32,
    height: 28,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.primaryTint,
    alignItems: "center",
    justifyContent: "center",
  },
  actionRow: {
    flexDirection: "row",
    gap: SPACING.sm,
    marginTop: 2,
  },
});
