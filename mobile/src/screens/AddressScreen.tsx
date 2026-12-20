import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Location from "expo-location";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { fetchLocationFilledIds, saveRecipientLocation } from "../lib/api";
import { STATUS_LABEL } from "../lib/domain";
import { Badge, Card, EmptyBox, PrimaryButton } from "../components/UI";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "../theme";
import type { Package } from "../types";

type AddrFilter = "SEMUA" | "BELUM" | "LENGKAP";

export function AddressScreen() {
  const { serverUrl, token, user, snapshot } = useApp();
  const [filledIds, setFilledIds] = useState<Set<string>>(new Set());
  const [loadingIds, setLoadingIds] = useState(true);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<AddrFilter>("SEMUA");

  const [selected, setSelected] = useState<Package | null>(null);
  const [latText, setLatText] = useState("");
  const [lngText, setLngText] = useState("");
  const [alamatTeks, setAlamatTeks] = useState("");
  const [patokan, setPatokan] = useState("");
  const [akurasi, setAkurasi] = useState<number | null>(null);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const loadFilled = useCallback(async () => {
    if (!token) return;
    setLoadingIds(true);
    try {
      const r = await fetchLocationFilledIds(serverUrl, token);
      setFilledIds(new Set(r.ids));
    } catch {
      /* biarkan state sebelumnya */
    } finally {
      setLoadingIds(false);
    }
  }, [serverUrl, token]);

  useEffect(() => {
    void loadFilled();
  }, [loadFilled]);

  const mine = useMemo(
    () =>
      snapshot.packages.filter(
        (p) => !user?.kelurahan || p.kelurahan === user.kelurahan,
      ),
    [snapshot.packages, user?.kelurahan],
  );

  const incompleteCount = useMemo(
    () => mine.filter((p) => !filledIds.has(p.id)).length,
    [mine, filledIds],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return mine
      .filter((p) => {
        const complete = filledIds.has(p.id);
        if (filter === "BELUM" && complete) return false;
        if (filter === "LENGKAP" && !complete) return false;
        if (
          q &&
          !p.id.toLowerCase().includes(q) &&
          !p.recipient_masked_name.toLowerCase().includes(q)
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const am = Number(!filledIds.has(a.id));
        const bm = Number(!filledIds.has(b.id));
        return bm - am || Number(Boolean(b.manual_entry)) - Number(Boolean(a.manual_entry)) || b.created_at - a.created_at;
      });
  }, [mine, filledIds, filter, query]);

  const pickRecipient = (pkg: Package) => {
    setSelected(pkg);
    setFeedback(null);
    setLatText("");
    setLngText("");
    setAlamatTeks("");
    setPatokan("");
    setAkurasi(null);
  };

  const useMyLocation = async () => {
    setGpsBusy(true);
    setFeedback(null);
    try {
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== "granted") {
        setFeedback({ kind: "err", text: "Izin lokasi ditolak. Aktifkan izin lokasi di pengaturan Android." });
        return;
      }
      const pos = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      setLatText(pos.coords.latitude.toFixed(6));
      setLngText(pos.coords.longitude.toFixed(6));
      setAkurasi(pos.coords.accuracy ? Math.round(pos.coords.accuracy) : null);
      if (!alamatTeks.trim()) {
        setAlamatTeks(`Lokasi GPS: ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)}`);
      }
    } catch {
      setFeedback({ kind: "err", text: "Gagal mengambil lokasi GPS perangkat. Pastikan GPS aktif." });
    } finally {
      setGpsBusy(false);
    }
  };

  const handleSave = async () => {
    if (!selected || !token) return;
    const lat = Number(latText.replace(",", "."));
    const lng = Number(lngText.replace(",", "."));
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (!latText.trim() || !lngText.trim())) {
      setFeedback({ kind: "err", text: "Koordinat rumah wajib diisi. Tekan Gunakan lokasi saya atau isi lintang dan bujur." });
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      await saveRecipientLocation(serverUrl, token, selected.id, {
        lat,
        lng,
        alamat_teks: alamatTeks.trim() || `Lokasi dipilih: ${lat.toFixed(6)}, ${lng.toFixed(6)}`,
        patokan: patokan.trim(),
        sumber_lokasi: akurasi !== null ? "gps" : "geser_peta",
        akurasi_meter: akurasi,
        dikonfirmasi: true,
      });
      setFilledIds((prev) => {
        const next = new Set(prev);
        next.add(selected.id);
        return next;
      });
      const savedId = selected.id;
      setSelected(null);
      setFeedback({
        kind: "ok",
        text: `Alamat pengantaran paket ${savedId} tersimpan. Status kini Alamat lengkap.`,
      });
      Alert.alert("Tersimpan", `Alamat pengantaran untuk ${savedId} sudah lengkap.`);
    } catch (err) {
      setFeedback({
        kind: "err",
        text: err instanceof Error ? err.message : "Gagal menyimpan alamat pengantaran.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={Platform.OS === "ios" ? 88 : 0}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[styles.content, { paddingBottom: 40 }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
      >
      <Card style={styles.infoCard}>
        <View style={styles.infoRow}>
          <MaterialIcons name="lock" size={20} color={COLORS.primary} />
          <Text style={styles.infoText}>
            Melengkapi lokasi rumah dan patokan untuk penerima dari daftar Perlinsos (data simulasi). Tanpa kolom NIK maupun kelayakan.
          </Text>
        </View>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryTitle}>
            Kel. {user?.kelurahan ?? "Semua"} · {mine.length} penerima
          </Text>
          {loadingIds ? (
            <ActivityIndicator size="small" color={COLORS.primary} />
          ) : incompleteCount > 0 ? (
            <Badge label={`${incompleteCount} belum diisi`} tone="warning" />
          ) : (
            <Badge label="Semua lengkap" tone="success" />
          )}
        </View>
      </Card>

      {feedback ? (
        <View
          style={[
            styles.feedbackBox,
            feedback.kind === "ok" ? styles.feedbackOk : styles.feedbackErr,
          ]}
        >
          <Text
            style={[
              styles.feedbackText,
              { color: feedback.kind === "ok" ? COLORS.onSuccessSoft : COLORS.dangerStrong },
            ]}
          >
            {feedback.text}
          </Text>
        </View>
      ) : null}

      {selected ? (
        <Card style={styles.editorCard}>
          <View style={styles.editorHead}>
            <View style={{ flex: 1 }}>
              <Text style={styles.editorTitle}>Lengkapi Alamat</Text>
              <Text style={styles.monoCode}>{selected.id}</Text>
              <Text style={styles.editorSub}>
                {selected.recipient_masked_name} · {selected.rt_rw}
              </Text>
            </View>
            <Pressable
              onPress={() => setSelected(null)}
              accessibilityLabel="Tutup formulir alamat"
              style={styles.closeBtn}
            >
              <MaterialIcons name="close" size={22} color={COLORS.textMuted} />
            </Pressable>
          </View>

          <PrimaryButton
            title={gpsBusy ? "Mengambil GPS..." : "Gunakan lokasi saya"}
            icon="my-location"
            tone="primary"
            disabled={gpsBusy || saving}
            loading={gpsBusy}
            onPress={() => void useMyLocation()}
          />

          <View style={styles.coordRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Lintang (Latitude)</Text>
              <TextInput
                value={latText}
                onChangeText={setLatText}
                placeholder="-5.147700"
                keyboardType="numeric"
                style={styles.input}
                accessibilityLabel="Lintang rumah penerima"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>Bujur (Longitude)</Text>
              <TextInput
                value={lngText}
                onChangeText={setLngText}
                placeholder="119.432700"
                keyboardType="numeric"
                style={styles.input}
                accessibilityLabel="Bujur rumah penerima"
              />
            </View>
          </View>

          <View>
            <Text style={styles.label}>Alamat teks (opsional)</Text>
            <TextInput
              value={alamatTeks}
              onChangeText={setAlamatTeks}
              placeholder="Contoh: Jl. Sultan Alauddin Lr. 3"
              style={styles.input}
              accessibilityLabel="Alamat teks penerima"
            />
          </View>

          <View>
            <Text style={styles.label}>Patokan untuk petugas antar</Text>
            <TextInput
              value={patokan}
              onChangeText={setPatokan}
              placeholder="Contoh: Rumah pagar hijau sebelah masjid"
              multiline
              style={[styles.input, { minHeight: 72, textAlignVertical: "top" }]}
              accessibilityLabel="Patokan rumah untuk petugas antar"
            />
          </View>

          <PrimaryButton
            title={saving ? "Menyimpan..." : "Simpan alamat pengantaran"}
            icon="pin-drop"
            tone="primary"
            disabled={saving}
            loading={saving}
            onPress={() => void handleSave()}
          />
        </Card>
      ) : null}

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Cari kode paket atau inisial (PKT-...)"
        style={styles.searchInput}
        autoCapitalize="characters"
        accessibilityLabel="Cari kode paket atau inisial penerima"
      />

      <View style={styles.chipRow}>
        {([
          ["SEMUA", "Semua"],
          ["BELUM", "Belum diisi"],
          ["LENGKAP", "Lengkap"],
        ] as const).map(([key, label]) => {
          const active = filter === key;
          return (
            <Pressable
              key={key}
              onPress={() => setFilter(key)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={`Filter alamat ${label}`}
              style={[styles.chip, active && styles.chipActive]}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      {filtered.length === 0 ? (
        <EmptyBox
          icon="location-off"
          title="Tidak ada penerima yang cocok"
          body="Ubah kata kunci pencarian atau pilih filter alamat lain."
        />
      ) : (
        <View style={{ gap: SPACING.sm }}>
          {filtered.slice(0, 40).map((pkg) => {
            const complete = filledIds.has(pkg.id);
            return (
              <Card key={pkg.id} style={styles.pkgCard}>
                <View style={styles.pkgTop}>
                  <Text style={styles.monoCode}>{pkg.id}</Text>
                  <Badge
                    label={complete ? "Alamat lengkap" : "Alamat belum diisi"}
                    tone={complete ? "success" : "warning"}
                  />
                </View>
                <Text style={styles.pkgName}>
                  {pkg.recipient_masked_name} · {pkg.rt_rw}
                </Text>
                <Text style={styles.pkgMeta}>{STATUS_LABEL[pkg.status]}</Text>
                <Pressable
                  onPress={() => pickRecipient(pkg)}
                  accessibilityRole="button"
                  accessibilityLabel={`${complete ? "Ubah" : "Isi"} alamat pengantaran ${pkg.id}`}
                  style={[styles.actionBtn, complete ? styles.actionBtnGhost : styles.actionBtnPrimary]}
                >
                  <MaterialIcons
                    name="edit-location"
                    size={18}
                    color={complete ? COLORS.primary : COLORS.onPrimary}
                  />
                  <Text style={[styles.actionBtnText, complete ? { color: COLORS.primary } : { color: COLORS.onPrimary }]}>
                    {complete ? "Ubah alamat" : "Isi alamat"}
                  </Text>
                </Pressable>
              </Card>
            );
          })}
          {filtered.length > 40 ? (
            <Text style={styles.moreText}>
              Menampilkan 40 dari {filtered.length} penerima. Gunakan pencarian untuk mempersempit daftar.
            </Text>
          ) : null}
        </View>
      )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  content: {
    padding: SPACING.md,
    gap: SPACING.md,
    paddingBottom: 40,
  },
  infoCard: {
    gap: SPACING.sm,
    backgroundColor: COLORS.primarySoft,
    borderColor: COLORS.border,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  infoText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: COLORS.onPrimarySoft,
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  summaryTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.navy,
  },
  feedbackBox: {
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.md,
  },
  feedbackOk: {
    backgroundColor: COLORS.successSoft,
  },
  feedbackErr: {
    backgroundColor: COLORS.dangerSoft,
  },
  feedbackText: {
    fontSize: 13,
    fontWeight: "600",
  },
  editorCard: {
    gap: SPACING.sm + 2,
    borderColor: COLORS.primary,
    borderWidth: 1.5,
  },
  editorHead: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
  },
  editorTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
  },
  editorSub: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
  closeBtn: {
    minWidth: 48,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  coordRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
  label: {
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.navy,
    marginBottom: 4,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
  },
  searchInput: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.surface,
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
  },
  chip: {
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  chipActive: {
    backgroundColor: COLORS.navy,
    borderColor: COLORS.navy,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.text,
  },
  chipTextActive: {
    color: COLORS.onNavy,
  },
  pkgCard: {
    gap: 6,
  },
  pkgTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    flexWrap: "wrap",
  },
  monoCode: {
    fontFamily: MONO_FONT,
    fontWeight: "800",
    fontSize: 14,
    color: COLORS.navy,
  },
  pkgName: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
  },
  pkgMeta: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  actionBtn: {
    marginTop: 4,
    minHeight: 48,
    borderRadius: RADIUS.md,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    gap: 6,
  },
  actionBtnPrimary: {
    backgroundColor: COLORS.primary,
  },
  actionBtnGhost: {
    backgroundColor: COLORS.primarySoft,
  },
  actionBtnText: {
    fontSize: 13,
    fontWeight: "700",
  },
  moreText: {
    textAlign: "center",
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 4,
  },
});
