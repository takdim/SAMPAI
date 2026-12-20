import React, { useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useIsFocused, useNavigation } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { useLiveLocation } from "../lib/useLiveLocation";
import { normalizePackageCode, planHandover } from "../lib/domain";
import type { RootStackParamList } from "../navigation";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "../theme";
import { FLOATING_BAR_CLEARANCE } from "../components/FloatingTabBar";
import {
  Badge,
  Banner,
  Card,
  GlassPill,
  HeroBackdrop,
  IconSquare,
  PackageCodePill,
  PrimaryButton,
  PriorityBadge,
  SecondaryButton,
  StatusBadge,
} from "../components/UI";

export function ScanScreen() {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const stackNav = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { user, pkgById, handover } = useApp();
  const loc = useLiveLocation(isFocused);
  const [permission, requestPermission] = useCameraPermissions();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const [torch, setTorch] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [scannedCode, setScannedCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "success" | "warning" | "danger";
    text: string;
  } | null>(null);

  if (!user) return null;

  const pkg = scannedCode ? pkgById.get(scannedCode) : undefined;
  const plan = pkg ? planHandover(pkg, user) : null;

  const onSelectCode = (raw: string) => {
    const code = normalizePackageCode(raw);
    if (!code) {
      setFeedback({ tone: "danger", text: `Kode "${raw}" tidak sesuai format PKT-XXXX-XX.` });
      return;
    }
    setFeedback(null);
    setScannedCode(code);
    setManualInput(code);
  };

  const onConfirmHandover = async () => {
    if (!pkg || !plan || !plan.ok) return;
    setBusy(true);
    setFeedback(null);
    const res = await handover(pkg.id, loc.point);
    setBusy(false);
    if (res.ok) {
      setFeedback({
        tone: res.queued ? "warning" : "success",
        text: res.queued
          ? `Serah terima ${pkg.id} disimpan di antrean offline dan dikirim saat sinyal kembali.`
          : `${pkg.id} berhasil dicatat: ${plan.plan.route}.`,
      });
      setScannedCode(null);
      setManualInput("");
    } else {
      setFeedback({ tone: "danger", text: res.reason });
    }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScrollView
        ref={scrollRef}
        style={styles.screen}
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + FLOATING_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
      <HeroBackdrop topInset={insets.top} bottomPadding={58}>
        <View style={styles.heroRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroTitle}>Scan QR Paket</Text>
            <Text style={styles.heroSub}>Arahkan kamera ke stiker QR tanpa NIK</Text>
          </View>
          <GlassPill onPress={() => setTorch((t) => !t)}>
            <MaterialIcons
              name={torch ? "flash-on" : "flash-off"}
              size={16}
              color={torch ? COLORS.warning : COLORS.onNavy}
            />
            <Text style={styles.glassText}>{torch ? "Senter Nyala" : "Senter"}</Text>
          </GlassPill>
        </View>
      </HeroBackdrop>

      <View style={styles.body}>
        {/* Kartu Kamera Melayang */}
        <Card style={styles.cameraCard}>
          {!permission ? (
            <View style={styles.cameraPlaceholder}>
              <Text style={styles.mutedText}>Memeriksa izin kamera...</Text>
            </View>
          ) : !permission.granted ? (
            <View style={styles.cameraPlaceholder}>
              <IconSquare
                icon="photo-camera"
                bg={COLORS.primarySoft}
                color={COLORS.primary}
                size={56}
              />
              <Text style={styles.mutedCenter}>
                Izinkan kamera untuk memindai QR paket secara langsung.
              </Text>
              <PrimaryButton
                title="Aktifkan kamera"
                icon="photo-camera"
                compact
                onPress={() => void requestPermission()}
              />
            </View>
          ) : isFocused && !scannedCode ? (
            <View style={styles.cameraFrame}>
              <CameraView
                style={StyleSheet.absoluteFill}
                facing="back"
                enableTorch={torch}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={({ data }) => {
                  if (data) onSelectCode(data);
                }}
              />
              <View style={styles.scanReticle} pointerEvents="none" />
              <View style={styles.scanHintPill} pointerEvents="none">
                <Text style={styles.scanHintText}>Posisikan QR di dalam bingkai</Text>
              </View>
            </View>
          ) : (
            <View style={styles.cameraPaused}>
              <IconSquare
                icon="qr-code-2"
                bg={COLORS.primarySoft}
                color={COLORS.primary}
                size={54}
              />
              <Text style={styles.pausedText}>
                {scannedCode ? `Terpindai: ${scannedCode}` : "Kamera dijeda"}
              </Text>
              <SecondaryButton
                title="Scan QR lain"
                icon="qr-code-scanner"
                compact
                onPress={() => {
                  setScannedCode(null);
                  setFeedback(null);
                }}
              />
            </View>
          )}

          <View style={styles.gpsLine}>
            <View
              style={[
                styles.gpsDot,
                { backgroundColor: loc.status === "siap" ? COLORS.success : COLORS.warning },
              ]}
            />
            <Text style={styles.gpsText} numberOfLines={1}>
              {loc.status === "siap" && loc.point
                ? `GPS: ${loc.point.lat.toFixed(5)}, ${loc.point.lng.toFixed(5)}${loc.point.accuracy_m ? ` (±${loc.point.accuracy_m} m)` : ""}`
                : loc.error || "Mencari sinyal GPS..."}
            </Text>
          </View>
        </Card>

        {feedback ? <Banner tone={feedback.tone} text={feedback.text} /> : null}

        {scannedCode ? (
          pkg ? (
            <Card style={styles.resultCard}>
              <View style={styles.badgeRow}>
                <PackageCodePill code={pkg.id} large />
                <StatusBadge status={pkg.status} />
                {pkg.priority_reason ? <PriorityBadge reason={pkg.priority_reason} /> : null}
              </View>
              <Text style={styles.recipientName}>{pkg.recipient_masked_name}</Text>
              <Text style={styles.mutedText}>
                Kel. {pkg.kelurahan} ({pkg.rt_rw}) · {pkg.item_type}
              </Text>

              {plan && plan.ok ? (
                <>
                  <View style={styles.planBox}>
                    <Badge label="Jejak berikutnya" tone="primary" surface="white" icon="swap-horiz" />
                    <Text style={styles.planRoute}>{plan.plan.route}</Text>
                  </View>
                  <PrimaryButton
                    title={busy ? "Mencatat..." : plan.plan.action}
                    icon="check-circle"
                    onPress={onConfirmHandover}
                    loading={busy}
                  />
                </>
              ) : (
                <>
                  <Banner
                    tone="warning"
                    text={plan ? plan.reason : "Tidak ada aksi untuk paket ini."}
                  />
                  {user.role === "agen_perlinsos" &&
                  pkg.current_holder_uid === user.uid &&
                  (pkg.status === "DALAM_PENGANTARAN" ||
                    pkg.status === "DIJADWALKAN_ULANG" ||
                    (pkg.status === "DITERIMA_WARGA" && pkg.has_anomaly)) ? (
                    <PrimaryButton
                      title="Buka halaman Bukti Terima"
                      icon="fact-check"
                      onPress={() => stackNav.navigate("Deliver", { packageId: pkg.id })}
                    />
                  ) : null}
                </>
              )}
            </Card>
          ) : (
            <Banner
              tone="danger"
              text={`Kode ${scannedCode} tidak ditemukan di data penyaluran. Tarik layar Beranda ke bawah untuk menyinkronkan data terbaru.`}
            />
          )
        ) : null}

        {/* Input Manual */}
        <Card style={styles.manualCard}>
          <View style={styles.manualHeader}>
            <IconSquare icon="keyboard" bg={COLORS.primaryTint} color={COLORS.primary} size={38} />
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>Ketik kode paket manual</Text>
              <Text style={styles.manualSub}>Gunakan jika stiker QR rusak atau buram</Text>
            </View>
          </View>
          <View style={styles.manualRow}>
            <TextInput
              value={manualInput}
              onChangeText={setManualInput}
              placeholder="PKT-7F3K-21"
              placeholderTextColor={COLORS.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              style={styles.manualInput}
              returnKeyType="search"
              onFocus={() => {
                setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 140);
              }}
              onSubmitEditing={() => onSelectCode(manualInput)}
            />
            <PrimaryButton
              title="Cek"
              icon="search"
              compact
              onPress={() => onSelectCode(manualInput)}
              style={{ minHeight: 48, borderRadius: RADIUS.md }}
            />
          </View>
        </Card>
      </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  heroRow: {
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
  cameraCard: {
    marginTop: -40,
    borderRadius: RADIUS.xl,
    padding: SPACING.md,
    gap: SPACING.md,
  },
  cameraFrame: {
    height: 270,
    borderRadius: RADIUS.lg,
    overflow: "hidden",
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  scanReticle: {
    width: 176,
    height: 176,
    borderWidth: 3,
    borderColor: COLORS.primary,
    borderRadius: RADIUS.lg,
  },
  scanHintPill: {
    position: "absolute",
    bottom: 14,
    backgroundColor: "rgba(11,29,81,0.78)",
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: RADIUS.full,
  },
  scanHintText: {
    color: COLORS.onNavy,
    fontSize: 12,
    fontWeight: "700",
  },
  cameraPlaceholder: {
    height: 210,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  cameraPaused: {
    height: 180,
    borderRadius: RADIUS.lg,
    backgroundColor: COLORS.primaryTint,
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
    padding: SPACING.md,
  },
  pausedText: {
    fontFamily: MONO_FONT,
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.navy,
  },
  gpsLine: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.full,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  gpsDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  gpsText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    color: COLORS.textMuted,
    flex: 1,
  },
  resultCard: {
    borderRadius: RADIUS.xl,
    gap: SPACING.sm,
  },
  manualCard: {
    borderRadius: RADIUS.xl,
    gap: SPACING.md,
  },
  manualHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "800",
    color: COLORS.navy,
  },
  manualSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  manualRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  manualInput: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    fontFamily: MONO_FONT,
    fontSize: 16,
    fontWeight: "700",
    color: COLORS.navy,
    backgroundColor: COLORS.surfaceAlt,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 6,
  },
  recipientName: {
    fontSize: 18,
    fontWeight: "800",
    color: COLORS.navy,
  },
  mutedText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  mutedCenter: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
  },
  planBox: {
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 8,
    alignItems: "flex-start",
  },
  planRoute: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
  },
});
