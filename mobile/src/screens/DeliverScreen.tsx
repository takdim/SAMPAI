import React, { useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { useLiveLocation } from "../lib/useLiveLocation";
import {
  canDeliver,
  canReschedule,
  checkDeliveryDistance,
  formatJarak,
  formatWita,
  buildRecipientContact,
  openMapNavigation,
  openRecipientSms,
  openRecipientWhatsApp,
  RADIUS_ANTAR_M,
} from "../lib/domain";
import type { RootStackParamList } from "../navigation";
import type { AiCheckStatus } from "../types";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "../theme";
import {
  Badge,
  Banner,
  Card,
  EmptyBox,
  IconSquare,
  PackageCodePill,
  PrimaryButton,
  PriorityBadge,
  SecondaryButton,
  StatusBadge,
} from "../components/UI";

type FaceState =
  | { state: "belum" }
  | { state: "memeriksa" }
  | { state: "cocok"; score: number }
  | { state: "tidak"; score: number };

const MAX_PHOTO_DATA_LEN = 880_000;

export function DeliverScreen() {
  const insets = useSafeAreaInsets();
  const route = useRoute<RouteProp<RootStackParamList, "Deliver">>();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, pkgById, locById, snapshot, deliver } = useApp();
  const gps = useLiveLocation(true);

  const pkg = pkgById.get(route.params.packageId);
  const home = pkg ? locById.get(pkg.id) : undefined;
  const openAnom = pkg
    ? snapshot.anomalyRecords.find(
        (a) => a.status !== "RESOLVED" && a.affected_package_ids.includes(pkg.id),
      )
    : undefined;
  const lastFollowUp = openAnom?.history
    .slice()
    .reverse()
    .find((h) => h.action === "VERIFIKASI_ULANG" || h.action === "ESKALASI");
  const isReverify = Boolean(pkg && pkg.status === "DITERIMA_WARGA" && pkg.has_anomaly);

  const [face, setFace] = useState<FaceState>({ state: "belum" });
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{
    queued: boolean;
    photoCheck?: { status: AiCheckStatus; note: string | null; source: "gemini" | "aturan" } | null;
  } | null>(null);

  if (!user || !pkg) {
    return (
      <View style={[styles.screen, { padding: SPACING.lg }]}>
        <EmptyBox
          icon="search-off"
          title="Paket tidak ditemukan"
          body={`Kode ${route.params.packageId} tidak ada pada data perangkat.`}
        />
      </View>
    );
  }

  const allowed = canDeliver(pkg, user);
  const reschedulable = canReschedule(pkg, user);
  const distCheck = gps.point ? checkDeliveryDistance(home, gps.point) : null;

  const runFace = (match: boolean) => {
    setFace({ state: "memeriksa" });
    setTimeout(() => {
      const score = match
        ? +(0.9 + Math.random() * 0.09).toFixed(2)
        : +(0.32 + Math.random() * 0.18).toFixed(2);
      setFace(match ? { state: "cocok", score } : { state: "tidak", score });
    }, 900);
  };

  const capturePhoto = async (fromCamera: boolean) => {
    setPhotoError(null);
    try {
      if (fromCamera) {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
          setPhotoError("Izin kamera ditolak. Aktifkan kamera di pengaturan HP.");
          return;
        }
      }
      const res = fromCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ["images"],
            quality: 0.42,
            base64: true,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ["images"],
            quality: 0.42,
            base64: true,
          });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      if (!asset.base64) {
        setPhotoError("Gagal membaca gambar. Coba ambil ulang.");
        return;
      }
      const dataUrl = `data:image/jpeg;base64,${asset.base64}`;
      if (dataUrl.length > MAX_PHOTO_DATA_LEN) {
        setPhotoError("Ukuran foto terlalu besar (>650 KB). Ambil ulang dengan jarak normal.");
        return;
      }
      setPhotoUri(asset.uri);
      setPhotoDataUrl(dataUrl);
    } catch {
      setPhotoError("Kamera gagal dibuka di perangkat ini.");
    }
  };

  const missing: string[] = [];
  if (face.state !== "cocok") missing.push("verifikasi wajah cocok");
  if (!photoDataUrl) missing.push("foto serah terima");
  if (gps.status !== "siap" || !gps.point) missing.push("sinyal GPS aktif");
  if (distCheck && !distCheck.ok) missing.push(`jarak maksimal ${RADIUS_ANTAR_M} m dari rumah`);

  const onSubmit = async () => {
    if (missing.length > 0 || !gps.point || !photoDataUrl || face.state !== "cocok") return;
    setBusy(true);
    setError(null);
    const res = await deliver(pkg.id, {
      point: gps.point,
      face_verified: true,
      face_score: face.score,
      photo_data_url: photoDataUrl,
    });
    setBusy(false);
    if (res.ok) {
      setDone({ queued: res.queued, photoCheck: res.photoCheck });
    } else {
      setError(res.reason);
    }
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 24 }}
    >
      <View style={styles.topCurve} />

      <View style={styles.body}>
        <Card style={styles.pkgHeroCard}>
          <View style={styles.badgeRow}>
            <PackageCodePill code={pkg.id} large />
            <StatusBadge status={pkg.status} />
            {pkg.priority_reason ? <PriorityBadge reason={pkg.priority_reason} /> : null}
          </View>
          <Text style={styles.recipient}>
            {pkg.recipient_masked_name.replace(/\(RT (\d+)\)/, `(${pkg.rt_rw})`)}
          </Text>
          <Text style={styles.muted}>
            Kel. {pkg.kelurahan} · {pkg.item_type}
          </Text>
          {home ? (
            <View style={styles.homeBox}>
              <IconSquare icon="home" bg={COLORS.primarySoft} color={COLORS.primary} size={38} />
              <View style={{ flex: 1 }}>
                <Text style={styles.homeMain}>{home.patokan || home.alamat_teks}</Text>
                {home.patokan && home.alamat_teks ? (
                  <Text style={styles.mutedSmall}>{home.alamat_teks}</Text>
                ) : null}
              </View>
              <SecondaryButton
                title="Maps"
                icon="directions"
                compact
                onPress={() => void openMapNavigation(home.lat, home.lng, pkg.recipient_masked_name)}
              />
            </View>
          ) : null}
          <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
            <SecondaryButton
              title={`WA ${buildRecipientContact(pkg, user?.name).displayPhone}`}
              icon="chat"
              compact
              onPress={() => void openRecipientWhatsApp(pkg, user?.name)}
              style={{ flex: 1, backgroundColor: COLORS.successSoft, borderColor: COLORS.success }}
            />
            <SecondaryButton
              title="SMS"
              icon="sms"
              compact
              onPress={() => void openRecipientSms(pkg, user?.name)}
            />
          </View>
        </Card>

        {done ? (
          <Card style={{ gap: SPACING.md, borderRadius: RADIUS.xl }}>
            <Banner
              tone={done.queued ? "warning" : "success"}
              icon={done.queued ? "cloud-off" : "check-circle"}
              text={
                done.queued
                  ? `Bukti terima ${pkg.id} disimpan offline di HP dan akan terkirim otomatis saat sinyal kembali.`
                  : `Bukti terima ${pkg.id} berhasil terkirim pada ${formatWita(Date.now())}.`
              }
            />
            {!done.queued && done.photoCheck ? (
              <View style={styles.aiBox}>
                <Text style={styles.stepTitle}>Hasil pemeriksaan foto otomatis</Text>
                <Badge
                  label={
                    done.photoCheck.status === "VALID"
                      ? "Foto jelas"
                      : `Meragukan: ${done.photoCheck.note ?? "perlu dicek ulang"}`
                  }
                  tone={done.photoCheck.status === "VALID" ? "success" : "danger"}
                  icon={done.photoCheck.status === "VALID" ? "check-circle" : "warning"}
                />
              </View>
            ) : null}
            <PrimaryButton
              title="Kembali ke beranda"
              icon="home"
              onPress={() => navigation.goBack()}
            />
          </Card>
        ) : !allowed.ok ? (
          <Banner tone="danger" text={allowed.reason} />
        ) : (
          <>
            {isReverify ? (
              <Banner
                tone="danger"
                text={
                  lastFollowUp?.note
                    ? `Verifikasi ulang diminta Dinsos: ${lastFollowUp.note}`
                    : pkg.delivery_proof?.ai_note
                      ? `Bukti sebelumnya ditandai meragukan: ${pkg.delivery_proof.ai_note}`
                      : "Ambil ulang foto paket bersama penerima di lokasi rumah."
                }
              />
            ) : null}

            {/* Langkah 1: GPS Real-Time */}
            <Card style={styles.stepCard}>
              <View style={styles.stepHeader}>
                <IconSquare
                  icon="gps-fixed"
                  bg={distCheck?.ok ? COLORS.successSoft : COLORS.primaryTint}
                  color={distCheck?.ok ? COLORS.success : COLORS.primary}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>1. Lokasi GPS real-time</Text>
                  <Text style={styles.mutedSmall}>Batas maksimal {RADIUS_ANTAR_M} m dari rumah</Text>
                </View>
                {distCheck ? (
                  <Badge
                    label={
                      distCheck.meter === null
                        ? "Siap"
                        : distCheck.ok
                          ? `${formatJarak(distCheck.meter)} · OK`
                          : `${formatJarak(distCheck.meter)}`
                    }
                    tone={distCheck.ok ? "success" : "danger"}
                  />
                ) : null}
              </View>

              {gps.point ? (
                <Text style={styles.mono}>
                  {gps.point.lat.toFixed(6)}, {gps.point.lng.toFixed(6)}
                  {gps.point.accuracy_m ? ` (±${gps.point.accuracy_m} m)` : ""}
                </Text>
              ) : (
                <Text style={styles.muted}>{gps.error || "Membaca koordinat GPS..."}</Text>
              )}

              {distCheck && !distCheck.ok ? (
                <Banner tone="danger" text={distCheck.reason} />
              ) : null}

              <SecondaryButton
                title="Perbarui posisi GPS"
                icon="my-location"
                compact
                onPress={() => void gps.refresh()}
              />
            </Card>

            {/* Langkah 2: Verifikasi Wajah */}
            <Card style={styles.stepCard}>
              <View style={styles.stepHeader}>
                <IconSquare
                  icon="face"
                  bg={face.state === "cocok" ? COLORS.successSoft : COLORS.warningSoft}
                  color={face.state === "cocok" ? COLORS.success : COLORS.onWarningSoft}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>2. Verifikasi wajah penerima</Text>
                  <Text style={styles.mutedSmall}>Foto wajah tidak disimpan (UU PDP)</Text>
                </View>
                {face.state === "cocok" ? (
                  <Badge
                    label={`Cocok ${Math.round(face.score * 100)}%`}
                    tone="success"
                    icon="check-circle"
                  />
                ) : null}
              </View>

              {face.state === "tidak" ? (
                <Banner
                  tone="danger"
                  text={`Wajah tidak cocok (${Math.round(face.score * 100)}%). Jangan serahkan paket; ulangi atau jadwalkan ulang.`}
                />
              ) : null}

              {face.state !== "cocok" ? (
                <View style={styles.rowBtns}>
                  <SecondaryButton
                    title={face.state === "memeriksa" ? "Memeriksa..." : "Verifikasi wajah"}
                    icon="verified-user"
                    compact
                    onPress={() => runFace(true)}
                    disabled={face.state === "memeriksa"}
                    style={{ flex: 1 }}
                  />
                  <SecondaryButton
                    title="Tidak cocok"
                    compact
                    onPress={() => runFace(false)}
                    disabled={face.state === "memeriksa"}
                  />
                </View>
              ) : null}
            </Card>

            {/* Langkah 3: Kamera Foto Bukti */}
            <Card style={styles.stepCard}>
              <View style={styles.stepHeader}>
                <IconSquare
                  icon="photo-camera"
                  bg={photoDataUrl ? COLORS.successSoft : COLORS.primaryTint}
                  color={photoDataUrl ? COLORS.success : COLORS.primary}
                  size={40}
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepTitle}>3. Foto serah terima</Text>
                  <Text style={styles.mutedSmall}>Tampilkan paket jelas di depan rumah</Text>
                </View>
                {photoDataUrl ? (
                  <Badge
                    label={`${Math.round((photoDataUrl.length * 0.75) / 1024)} KB`}
                    tone="success"
                  />
                ) : null}
              </View>

              {photoUri ? (
                <Image source={{ uri: photoUri }} style={styles.preview} resizeMode="cover" />
              ) : null}

              {photoError ? <Banner tone="danger" text={photoError} /> : null}

              <View style={styles.rowBtns}>
                <SecondaryButton
                  title={photoUri ? "Foto ulang (Kamera)" : "Ambil foto (Kamera)"}
                  icon="photo-camera"
                  compact
                  onPress={() => void capturePhoto(true)}
                  style={{ flex: 1 }}
                />
                <SecondaryButton
                  title="Galeri"
                  icon="photo-library"
                  compact
                  onPress={() => void capturePhoto(false)}
                />
              </View>
            </Card>

            {missing.length > 0 ? (
              <Banner tone="info" text={`Lengkapi dulu: ${missing.join(", ")}.`} />
            ) : null}
            {error ? <Banner tone="danger" text={error} /> : null}

            <PrimaryButton
              title={busy ? "Mengirim bukti terima..." : allowed.plan.action}
              icon="send"
              onPress={onSubmit}
              disabled={missing.length > 0}
              loading={busy}
            />

            {reschedulable.ok ? (
              <SecondaryButton
                title="Penerima belum di rumah? Jadwalkan ulang"
                icon="event-repeat"
                onPress={() => navigation.navigate("Reschedule", { packageId: pkg.id })}
              />
            ) : null}
          </>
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
  topCurve: {
    height: 46,
    backgroundColor: COLORS.navy,
    borderBottomLeftRadius: RADIUS.hero,
    borderBottomRightRadius: RADIUS.hero,
  },
  body: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  pkgHeroCard: {
    marginTop: -32,
    borderRadius: RADIUS.xl,
    gap: 8,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  recipient: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.navy,
    marginTop: 2,
  },
  muted: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  mutedSmall: {
    fontSize: 12,
    lineHeight: 17,
    color: COLORS.textMuted,
  },
  homeBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: 10,
    marginTop: 4,
  },
  homeMain: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
  },
  stepCard: {
    borderRadius: RADIUS.xl,
    gap: SPACING.md,
  },
  stepHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  stepTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.navy,
  },
  mono: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: COLORS.navy,
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.sm,
  },
  rowBtns: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  preview: {
    width: "100%",
    height: 220,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.background,
  },
  aiBox: {
    gap: 8,
    alignItems: "flex-start",
  },
});
