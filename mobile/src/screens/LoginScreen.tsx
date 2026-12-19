import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { fetchServerStatus } from "../lib/api";
import { normalizeServerUrl } from "../lib/storage";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "../theme";
import {
  Banner,
  Card,
  GlassPill,
  HeroBackdrop,
  PrimaryButton,
  SecondaryButton,
} from "../components/UI";

export function LoginScreen({ onOpenWarga }: { onOpenWarga?: () => void }) {
  const insets = useSafeAreaInsets();
  const { serverUrl, updateServerUrl, login } = useApp();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [urlInput, setUrlInput] = useState(serverUrl);
  const [showServerConfig, setShowServerConfig] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [serverCheck, setServerCheck] = useState<{ ok: boolean; text: string } | null>(null);

  const onTestServer = async () => {
    setTesting(true);
    setServerCheck(null);
    const clean = await updateServerUrl(urlInput);
    setUrlInput(clean);
    try {
      const st = await fetchServerStatus(clean);
      setServerCheck({
        ok: st.mysql,
        text: st.mysql
          ? `Terhubung ke ${clean} (MySQL aktif${st.gemini ? ", cek foto AI aktif" : ""}).`
          : `Server menjawab di ${clean}, tetapi database MySQL belum aktif${st.mysql_reason ? `: ${st.mysql_reason}` : "."}`,
      });
    } catch (err) {
      setServerCheck({
        ok: false,
        text: err instanceof Error ? err.message : `Tidak dapat menjangkau ${clean}.`,
      });
    } finally {
      setTesting(false);
    }
  };

  const onSubmit = async () => {
    if (!email.trim() || !password) {
      setError("Isi email petugas dan kata sandi terlebih dahulu.");
      return;
    }
    setBusy(true);
    setError(null);
    const clean = normalizeServerUrl(urlInput);
    const res = await login(email, password, clean);
    setBusy(false);
    if (!res.ok) setError(res.error);
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 20) + 20 }}
        keyboardShouldPersistTaps="handled"
      >
        <HeroBackdrop topInset={insets.top} bottomPadding={68}>
          <View style={styles.heroBadgeRow}>
            <GlassPill>
              <View style={styles.statusDot} />
              <Text style={styles.glassText}>SAMPAI · Kota Makassar</Text>
            </GlassPill>
          </View>

          <View style={styles.heroBrandRow}>
            <View style={styles.logoMark}>
              <MaterialIcons name="local-shipping" size={28} color={COLORS.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.brand}>SAMPAI Petugas</Text>
              <Text style={styles.subtitle}>
                Scan QR serah terima, rute antar, foto bukti terima, dan GPS real-time.
              </Text>
            </View>
          </View>
        </HeroBackdrop>

        <View style={styles.body}>
          <Card style={styles.formCard}>
            <Text style={styles.formTitle}>Masuk Akun Petugas</Text>

            <View style={styles.field}>
              <Text style={styles.label}>Email petugas</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="nama@makassar.go.id"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                style={styles.input}
                returnKeyType="next"
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Kata sandi</Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Masukkan kata sandi"
                placeholderTextColor={COLORS.textMuted}
                secureTextEntry
                style={styles.input}
                returnKeyType="done"
                onSubmitEditing={onSubmit}
              />
            </View>

            {error ? <Banner text={error} tone="danger" /> : null}

            <PrimaryButton
              title={busy ? "Memeriksa akun..." : "Masuk"}
              icon="login"
              onPress={onSubmit}
              loading={busy}
            />

            <Pressable
              onPress={() => setShowServerConfig((v) => !v)}
              style={styles.serverToggle}
            >
              <MaterialIcons name="dns" size={18} color={COLORS.primary} />
              <Text style={styles.serverToggleText} numberOfLines={1}>
                Server: <Text style={styles.mono}>{urlInput}</Text>
              </Text>
              <MaterialIcons
                name={showServerConfig ? "expand-less" : "expand-more"}
                size={20}
                color={COLORS.textMuted}
              />
            </Pressable>

            {showServerConfig ? (
              <View style={styles.serverBox}>
                <Text style={styles.label}>Alamat server SAMPAI</Text>
                <Text style={styles.helper}>
                  Jika memakai HP fisik di Wi-Fi yang sama, pakai alamat IP komputer (contoh: http://192.168.1.11:3005).
                </Text>
                <TextInput
                  value={urlInput}
                  onChangeText={setUrlInput}
                  placeholder="http://192.168.1.11:3005"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                  style={[styles.input, { fontFamily: MONO_FONT, fontSize: 13 }]}
                />
                <SecondaryButton
                  title={testing ? "Mengecek koneksi..." : "Uji koneksi server"}
                  icon="wifi-tethering"
                  compact
                  onPress={onTestServer}
                  disabled={testing}
                />
                {serverCheck ? (
                  <Banner
                    text={serverCheck.text}
                    tone={serverCheck.ok ? "success" : "danger"}
                  />
                ) : null}
              </View>
            ) : null}
          </Card>

          {onOpenWarga ? (
            <Card style={{ gap: SPACING.sm, backgroundColor: COLORS.primaryTint, borderColor: COLORS.border }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <MaterialIcons name="groups" size={24} color={COLORS.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 15, fontWeight: "800", color: COLORS.navy }}>
                    Warga Penerima Bantuan
                  </Text>
                  <Text style={{ fontSize: 12, color: COLORS.textMuted, marginTop: 2 }}>
                    Cek status paket, scan QR, dan ajukan sanggah tanpa login petugas.
                  </Text>
                </View>
              </View>
              <SecondaryButton
                title="Buka Mode Warga"
                icon="search"
                onPress={onOpenWarga}
              />
            </Card>
          ) : null}

          <View style={styles.noteCard}>
            <MaterialIcons name="info-outline" size={18} color={COLORS.primary} />
            <Text style={styles.footerNote}>
              Mode petugas khusus Petugas Gudang, Petugas Kelurahan, dan Agen Perlinsos. Admin Dinsos tetap memakai web SAMPAI.
            </Text>
          </View>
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
  heroBadgeRow: {
    flexDirection: "row",
    marginBottom: SPACING.lg,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: COLORS.warning,
  },
  glassText: {
    color: COLORS.onNavy,
    fontSize: 12,
    fontWeight: "700",
  },
  heroBrandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.md,
  },
  logoMark: {
    width: 58,
    height: 58,
    borderRadius: 20,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: {
    fontSize: 26,
    fontWeight: "800",
    color: COLORS.onNavy,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.onNavyMuted,
    marginTop: 2,
  },
  body: {
    paddingHorizontal: SPACING.lg,
    gap: SPACING.md,
  },
  formCard: {
    marginTop: -44,
    borderRadius: RADIUS.xl,
    padding: SPACING.xl,
    gap: SPACING.md,
  },
  formTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: COLORS.navy,
  },
  field: {
    gap: 6,
  },
  label: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
  },
  helper: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    fontSize: 15,
    color: COLORS.text,
    backgroundColor: COLORS.surfaceAlt,
  },
  serverToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: COLORS.primaryTint,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: RADIUS.full,
  },
  serverToggleText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: "600",
  },
  mono: {
    fontFamily: MONO_FONT,
    color: COLORS.navy,
  },
  serverBox: {
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  noteCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    backgroundColor: COLORS.primaryTint,
    borderRadius: RADIUS.lg,
    padding: SPACING.md,
  },
  footerNote: {
    flex: 1,
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textMuted,
  },
});
