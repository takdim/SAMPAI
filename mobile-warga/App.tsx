import React, { useEffect, useState } from "react";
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { SafeAreaProvider, useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { MaterialIcons } from "@expo/vector-icons";
import { lookupPublicStatus, sendChatTurn, submitPublicDispute, testServer, type ChatTurn } from "./src/api";
import { formatWita, normalizePackageCode, STATUS_LABEL, type DisputeCategory, type PublicStatus } from "./src/types";
import { COLORS, MONO_FONT, RADIUS, SPACING } from "./src/theme";

const SERVER_KEY = "sampai-warga:server-url";
const SEDERHANA_KEY = "sampai-warga:sederhana";
const DEFAULT_SERVER_URL = "http://192.168.1.7:3005";

type WargaTab = "STATUS" | "ASISTEN" | "SANGGAH" | "PRIVASI";

interface ChatBubble {
  id: string;
  sender: "user" | "bot";
  text: string;
  source?: "gemini" | "aturan";
}

const INITIAL_CHAT: ChatBubble[] = [
  {
    id: "welcome",
    sender: "bot",
    text: "Tabe, saya Asisten SAMPAI. Kirim kode paket Anda (contoh PKT-7F3K-21) untuk cek posisi bansos, atau tanya cara mengajukan sanggah.",
  },
];

const QUICK_PROMPTS = [
  "Cek paket PKT-7F3K-21",
  "Bagaimana kalau saya tidak di rumah?",
  "Paket saya belum sampai",
];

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

function WargaApp() {
  const insets = useSafeAreaInsets();
  const [serverUrl, setServerUrl] = useState(DEFAULT_SERVER_URL);
  const [serverOpen, setServerOpen] = useState(false);
  const [urlDraft, setUrlDraft] = useState(DEFAULT_SERVER_URL);
  const [testState, setTestState] = useState<{ ok: boolean; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  const [tab, setTab] = useState<WargaTab>("STATUS");
  const [sederhana, setSederhana] = useState(false);

  // Cek Status
  const [code, setCode] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [results, setResults] = useState<PublicStatus[] | null>(null);

  // Scan QR
  const [scanOpen, setScanOpen] = useState(false);
  const [camPerm, requestCamPerm] = useCameraPermissions();
  const [scannedOnce, setScannedOnce] = useState(false);

  // Sanggah
  const [dispCode, setDispCode] = useState("");
  const [dispCat, setDispCat] = useState<DisputeCategory | null>(null);
  const [dispDesc, setDispDesc] = useState("");
  const [dispBusy, setDispBusy] = useState(false);
  const [dispError, setDispError] = useState<string | null>(null);
  const [ticket, setTicket] = useState<string | null>(null);

  // Asisten
  const [chatBubbles, setChatBubbles] = useState<ChatBubble[]>(INITIAL_CHAT);
  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatBusy, setChatBusy] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(SERVER_KEY)
      .then((saved) => {
        if (saved && saved.trim()) {
          setServerUrl(saved.trim());
          setUrlDraft(saved.trim());
        }
      })
      .catch(() => undefined);
    AsyncStorage.getItem(SEDERHANA_KEY)
      .then((v) => {
        if (v === "1") setSederhana(true);
      })
      .catch(() => undefined);
  }, []);

  const toggleSederhana = () => {
    setSederhana((prev) => {
      const next = !prev;
      void AsyncStorage.setItem(SEDERHANA_KEY, next ? "1" : "0").catch(() => undefined);
      return next;
    });
  };

  const handleTestServer = async () => {
    const clean = urlDraft.trim().replace(/\/+$/, "");
    if (!clean.startsWith("http://") && !clean.startsWith("https://")) {
      setTestState({ ok: false, text: "Alamat server harus diawali http:// atau https://" });
      return;
    }
    setTesting(true);
    setTestState(null);
    try {
      const r = await testServer(clean);
      setServerUrl(clean);
      setUrlDraft(clean);
      await AsyncStorage.setItem(SERVER_KEY, clean);
      setTestState({
        ok: r.mysql,
        text: r.mysql
          ? `Terhubung ke ${clean} (MySQL aktif).`
          : `Server menjawab di ${clean}, namun MySQL belum berjalan.`,
      });
    } catch (err) {
      setTestState({
        ok: false,
        text: err instanceof Error ? err.message : "Gagal terhubung ke server SAMPAI.",
      });
    } finally {
      setTesting(false);
    }
  };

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

  const sendChat = async (rawText: string) => {
    const text = rawText.trim();
    if (!text || chatBusy) return;
    setChatInput("");
    setChatBusy(true);
    setChatBubbles((prev) => [...prev, { id: `u-${Date.now()}`, sender: "user", text }]);
    let nextHistory: ChatTurn[] = [...chatHistory, { role: "user", text }];
    try {
      const first = await sendChatTurn(serverUrl, nextHistory);
      if (first.type === "text") {
        nextHistory = [...nextHistory, { role: "model", text: first.text, raw: first.raw }];
        setChatHistory(nextHistory);
        setChatBubbles((prev) => [
          ...prev,
          { id: `b-${Date.now()}`, sender: "bot", text: first.text, source: first.source },
        ]);
      } else {
        const results: { name: string; response: Record<string, unknown> }[] = [];
        for (const call of first.calls) {
          if (call.name === "cek_status_paket" && call.args.kode_paket) {
            const lookup = await lookupPublicStatus(serverUrl, call.args.kode_paket).catch(() => ({ results: [] }));
            results.push({
              name: call.name,
              response: lookup.results.length
                ? {
                    ditemukan: true,
                    paket: lookup.results.map((p) => ({
                      kode: p.id,
                      penerima_tersamar: p.recipient_masked_name,
                      kelurahan: p.kelurahan,
                      status: STATUS_LABEL[p.status],
                      penjelasan: `Jenis bantuan: ${p.item_type}, periode ${p.period}.`,
                      kunjungan_berikutnya: p.next_visit ? `${p.next_visit.date} (${p.next_visit.session})` : null,
                    })),
                  }
                : { ditemukan: false, paket: [] },
            });
          } else {
            results.push({ name: call.name, response: { ditemukan: false, paket: [] } });
          }
        }
        nextHistory = [
          ...nextHistory,
          { role: "model_calls", calls: first.calls, raw: first.raw },
          { role: "tool", results },
        ];
        const second = await sendChatTurn(serverUrl, nextHistory);
        const replyText =
          second.type === "text"
            ? second.text
            : "Maaf, saya belum menemukan informasi tersebut. Coba ketik kode paket langsung di tab Cek Status.";
        nextHistory = [...nextHistory, { role: "model", text: replyText, raw: second.raw }];
        setChatHistory(nextHistory);
        setChatBubbles((prev) => [
          ...prev,
          { id: `b-${Date.now()}`, sender: "bot", text: replyText, source: second.source },
        ]);
      }
    } catch (err) {
      setChatBubbles((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          sender: "bot",
          text: err instanceof Error ? err.message : "Maaf, asisten belum bisa menjawab sekarang.",
        },
      ]);
    } finally {
      setChatBusy(false);
    }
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
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
          <View style={styles.heroRow}>
            <View style={styles.logoBox}>
              <MaterialIcons name="volunteer-activism" size={26} color={COLORS.onPrimary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.brand}>SAMPAI Warga</Text>
              <Text style={styles.brandSub}>
                Cek status paket & sanggah penyaluran (Kota Makassar)
              </Text>
            </View>
            <Pressable
              onPress={() => setServerOpen((v) => !v)}
              accessibilityRole="button"
              accessibilityLabel="Atur alamat server SAMPAI"
              style={styles.serverIconBtn}
            >
              <MaterialIcons name="dns" size={20} color={COLORS.onNavy} />
            </Pressable>
          </View>
          <Pressable
            onPress={toggleSederhana}
            accessibilityRole="switch"
            accessibilityState={{ checked: sederhana }}
            accessibilityLabel={
              sederhana
                ? "Matikan tampilan sederhana (kembali ke ukuran normal)"
                : "Aktifkan tampilan sederhana dengan huruf besar dan kontras tinggi"
            }
            style={[styles.sederhanaBtn, sederhana && styles.sederhanaBtnActive]}
          >
            <MaterialIcons
              name="text-fields"
              size={18}
              color={sederhana ? COLORS.navy : COLORS.onNavy}
            />
            <Text style={[styles.sederhanaBtnText, sederhana && styles.sederhanaBtnTextActive]}>
              {sederhana ? "Tampilan sederhana: Aktif" : "Tampilan sederhana"}
            </Text>
          </Pressable>
        </View>

        <View style={styles.body}>
          {serverOpen ? (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>Pengaturan Server</Text>
              <Text style={styles.muted}>
                Terhubung ke server SAMPAI yang sama dengan petugas (port 3005).
              </Text>
              <TextInput
                value={urlDraft}
                onChangeText={setUrlDraft}
                placeholder="http://192.168.1.7:3005"
                placeholderTextColor={COLORS.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={[styles.input, { fontFamily: MONO_FONT }]}
                accessibilityLabel="Alamat server SAMPAI"
              />
              <Pressable
                onPress={() => void handleTestServer()}
                disabled={testing}
                accessibilityRole="button"
                accessibilityLabel="Uji koneksi server"
                style={[styles.btnSecondary, testing && { opacity: 0.7 }]}
              >
                <MaterialIcons name="wifi-tethering" size={18} color={COLORS.primary} />
                <Text style={styles.btnSecondaryText}>
                  {testing ? "Mengecek koneksi..." : "Uji koneksi & simpan"}
                </Text>
              </Pressable>
              {testState ? (
                <View style={[styles.banner, testState.ok ? styles.bannerOk : styles.bannerErr]}>
                  <Text style={{ color: testState.ok ? COLORS.onSuccessSoft : COLORS.onDangerSoft, fontSize: 13, fontWeight: "600" }}>
                    {testState.text}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {tab === "STATUS" ? (
            <View style={{ gap: SPACING.md }}>
              <View style={[styles.card, sederhana && styles.cardSimple]}>
                <Text style={[styles.cardTitle, sederhana && styles.cardTitleSimple]}>Lacak bantuan Anda</Text>
                <Text style={[styles.bodyText, sederhana && styles.bodyTextSimple]}>
                  Pindai kode QR pada stiker paket atau ketik kode paket / nomor tiket sanggah.
                </Text>
                <TextInput
                  value={code}
                  onChangeText={setCode}
                  placeholder="Contoh: PKT-7F3K-21"
                  placeholderTextColor={COLORS.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  style={[styles.input, sederhana && styles.inputSimple]}
                  accessibilityLabel="Masukkan kode paket atau tiket sanggah"
                />
                <View style={styles.actionRow}>
                  <Pressable
                    onPress={() => void runLookup(code)}
                    disabled={lookupBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Cek status paket"
                    style={[styles.btnPrimary, { flex: 1 }, sederhana && styles.btnTall, lookupBusy && { opacity: 0.7 }]}
                  >
                    <MaterialIcons name="search" size={sederhana ? 22 : 18} color={COLORS.onPrimary} />
                    <Text style={[styles.btnPrimaryText, sederhana && styles.btnTextSimple]}>
                      {lookupBusy ? "Memeriksa..." : "Cek status"}
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void openScanner()}
                    accessibilityRole="button"
                    accessibilityLabel="Pindai QR paket dengan kamera"
                    style={[styles.btnSecondary, sederhana && styles.btnTall]}
                  >
                    <MaterialIcons name="qr-code-scanner" size={sederhana ? 22 : 18} color={COLORS.primary} />
                    <Text style={[styles.btnSecondaryText, sederhana && styles.btnTextSimple]}>Scan QR</Text>
                  </Pressable>
                </View>
                {lookupError ? (
                  <View style={[styles.banner, styles.bannerWarn]}>
                    <Text style={{ color: COLORS.onWarningSoft, fontSize: 13, fontWeight: "600" }}>
                      {lookupError}
                    </Text>
                  </View>
                ) : null}
              </View>

              {lookupBusy ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}

              {results?.map((pkg) => (
                <View key={pkg.id} style={[styles.card, sederhana && styles.cardSimple]}>
                  <View style={styles.rowBetween}>
                    <Text style={[styles.monoCode, sederhana && { fontSize: 19 }]}>{pkg.id}</Text>
                    <View style={[styles.badge, pkg.status === "DITERIMA_WARGA" ? styles.badgeOk : styles.badgeInfo]}>
                      <Text style={{ fontSize: sederhana ? 14 : 11, fontWeight: "800", color: pkg.status === "DITERIMA_WARGA" ? COLORS.onSuccessSoft : COLORS.onPrimarySoft }}>
                        {STATUS_LABEL[pkg.status]}
                      </Text>
                    </View>
                  </View>
                  <Text style={[styles.pkgName, sederhana && { fontSize: 18 }]}>
                    {pkg.recipient_masked_name} · Kel. {pkg.kelurahan} ({pkg.rt})
                  </Text>
                  <Text style={[styles.muted, sederhana && styles.mutedSimple]}>
                    {pkg.item_type} · Periode {pkg.period}
                  </Text>

                  <View style={styles.timeline}>
                    <Text style={[styles.subHeading, sederhana && { fontSize: 16 }]}>Jejak perjalanan paket</Text>
                    {pkg.timeline.map((step, i) => (
                      <View key={`${step.status_after}-${i}`} style={styles.tlItem}>
                        <View
                          style={[
                            styles.tlDot,
                            { backgroundColor: i === pkg.timeline.length - 1 ? COLORS.primary : COLORS.success },
                          ]}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.tlTitle, sederhana && { fontSize: 16 }]}>{STATUS_LABEL[step.status_after]}</Text>
                          <Text style={[styles.muted, sederhana && styles.mutedSimple]}>{formatWita(step.timestamp)}</Text>
                        </View>
                      </View>
                    ))}
                  </View>

                  {pkg.disputes?.length > 0 ? (
                    <View style={styles.disputeBox}>
                      <Text style={styles.subHeading}>Riwayat sanggah ({pkg.disputes.length})</Text>
                      {pkg.disputes.map((d) => (
                        <View key={d.id} style={{ gap: 2 }}>
                          <Text style={styles.monoSmall}>
                            {d.id} · {DISPUTE_STATUS_LABEL[d.status]}
                          </Text>
                          {d.response_note ? (
                            <Text style={styles.muted}>Tanggapan: {d.response_note}</Text>
                          ) : null}
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => {
                      setDispCode(pkg.id);
                      setTicket(null);
                      setDispError(null);
                      setTab("SANGGAH");
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Ajukan sanggah untuk paket ${pkg.id}`}
                    style={styles.btnSecondary}
                  >
                    <MaterialIcons name="report" size={18} color={COLORS.primary} />
                    <Text style={styles.btnSecondaryText}>Ajukan sanggah paket ini</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          ) : null}

          {tab === "ASISTEN" ? (
            <View style={{ gap: SPACING.md }}>
              <View style={[styles.card, sederhana && styles.cardSimple]}>
                <Text style={[styles.cardTitle, sederhana && styles.cardTitleSimple]}>Tanya asisten</Text>
                <Text style={[styles.muted, sederhana && styles.mutedSimple]}>
                  Asisten hanya membaca paket yang kodenya Anda kirim. Jangan menulis NIK lengkap atau nomor HP.
                </Text>
                <View style={{ gap: 10, marginTop: 4 }}>
                  {chatBubbles.map((b) => (
                    <View
                      key={b.id}
                      style={[
                        styles.bubble,
                        b.sender === "user" ? styles.bubbleUser : styles.bubbleBot,
                      ]}
                    >
                      <Text style={b.sender === "user" ? styles.bubbleUserLabel : styles.bubbleBotLabel}>
                        {b.sender === "user" ? "Anda" : "Asisten"}
                        {b.source === "aturan" ? " · mode tanpa Gemini" : ""}
                      </Text>
                      <Text style={[b.sender === "user" ? styles.bubbleUserText : styles.bubbleBotText, sederhana && styles.bodyTextSimple]}>
                        {b.text}
                      </Text>
                    </View>
                  ))}
                  {chatBusy ? (
                    <View style={[styles.bubble, styles.bubbleBot, { flexDirection: "row", alignItems: "center", gap: 8 }]}>
                      <ActivityIndicator size="small" color={COLORS.primary} />
                      <Text style={styles.muted}>Sedang menyiapkan jawaban…</Text>
                    </View>
                  ) : null}
                </View>

                <View style={styles.chipWrap}>
                  {QUICK_PROMPTS.map((prompt) => (
                    <Pressable
                      key={prompt}
                      onPress={() => void sendChat(prompt)}
                      disabled={chatBusy}
                      accessibilityRole="button"
                      accessibilityLabel={`Tanyakan: ${prompt}`}
                      style={styles.quickChip}
                    >
                      <Text style={styles.quickChipText}>{prompt}</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.chatInputRow}>
                  <TextInput
                    value={chatInput}
                    onChangeText={setChatInput}
                    placeholder="Tulis pertanyaan atau kode paket"
                    placeholderTextColor={COLORS.textMuted}
                    style={[styles.input, { flex: 1 }]}
                    onSubmitEditing={() => void sendChat(chatInput)}
                    returnKeyType="send"
                    accessibilityLabel="Tulis pertanyaan untuk asisten SAMPAI"
                  />
                  <Pressable
                    onPress={() => void sendChat(chatInput)}
                    disabled={chatBusy || !chatInput.trim()}
                    accessibilityRole="button"
                    accessibilityLabel="Kirim pertanyaan ke asisten"
                    style={[
                      styles.sendIconBtn,
                      (chatBusy || !chatInput.trim()) && { opacity: 0.5 },
                    ]}
                  >
                    <MaterialIcons name="send" size={20} color={COLORS.onPrimary} />
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}

          {tab === "SANGGAH" ? (
            <View style={{ gap: SPACING.md }}>
              <View style={[styles.card, { backgroundColor: COLORS.primarySoft }]}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                  <MaterialIcons name="info-outline" size={22} color={COLORS.primary} />
                  <View style={{ flex: 1, gap: 6 }}>
                    <Text style={styles.cardTitle}>Pendaftaran & sanggah kelayakan</Text>
                    <Text style={styles.bodyText}>
                      Ingin mendaftar atau mengusulkan warga yang belum menerima bansos? Pendaftaran dan sanggah kelayakan dilakukan di Perlinsos.
                    </Text>
                    <Text style={styles.muted}>
                      Tidak bisa mendaftar sendiri? Minta bantuan Agen Perlinsos di RT/RW Anda.
                    </Text>
                  </View>
                </View>
                <Pressable
                  onPress={() => void Linking.openURL("https://perlinsos.kemensos.go.id/")}
                  accessibilityRole="link"
                  accessibilityLabel="Buka Perlinsos di browser (situs resmi pemerintah)"
                  style={[styles.btnPrimary, { backgroundColor: COLORS.navy }]}
                >
                  <MaterialIcons name="open-in-new" size={18} color={COLORS.onNavy} />
                  <Text style={styles.btnPrimaryText}>Buka Perlinsos</Text>
                </Pressable>
              </View>

              {ticket ? (
                <View style={styles.card}>
                  <View style={[styles.banner, styles.bannerOk]}>
                    <Text style={{ color: COLORS.onSuccessSoft, fontSize: 13, fontWeight: "700" }}>
                      Sanggah penyaluran berhasil dikirim ke Dinas Sosial.
                    </Text>
                  </View>
                  <Text style={styles.bodyText}>Simpan nomor tiket berikut untuk memantau tanggapan:</Text>
                  <Text style={styles.ticketCode}>{ticket}</Text>
                  <Pressable
                    onPress={() => {
                      setCode(ticket);
                      setTab("STATUS");
                      void runLookup(ticket);
                    }}
                    style={styles.btnPrimary}
                  >
                    <MaterialIcons name="search" size={18} color={COLORS.onPrimary} />
                    <Text style={styles.btnPrimaryText}>Pantau status sanggah</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.card}>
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
                            <Text style={styles.muted}>{c.hint}</Text>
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

                  {dispError ? (
                    <View style={[styles.banner, styles.bannerErr]}>
                      <Text style={{ color: COLORS.onDangerSoft, fontSize: 13, fontWeight: "600" }}>
                        {dispError}
                      </Text>
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() => void handleSubmitDispute()}
                    disabled={dispBusy}
                    accessibilityRole="button"
                    accessibilityLabel="Kirim laporan sanggah"
                    style={[styles.btnPrimary, dispBusy && { opacity: 0.7 }]}
                  >
                    <MaterialIcons name="send" size={18} color={COLORS.onPrimary} />
                    <Text style={styles.btnPrimaryText}>
                      {dispBusy ? "Mengirim..." : "Kirim laporan sanggah"}
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>
          ) : null}

          {tab === "PRIVASI" ? (
            <View style={{ gap: SPACING.md }}>
              <View style={[styles.card, sederhana && styles.cardSimple]}>
                <Text style={[styles.cardTitle, sederhana && styles.cardTitleSimple]}>Peran Perlinsos Digital dan SAMPAI</Text>
                <Text style={[styles.bodyText, sederhana && styles.bodyTextSimple]}>
                  Perlinsos menentukan siapa yang berhak. SAMPAI memastikan bantuannya sampai. Penentuan kelayakan penerima dilakukan Perlinsos Digital (Kemensos), sedangkan SAMPAI mengelola penyaluran paket ber-QR hingga tangan warga.
                </Text>
              </View>
              <View style={[styles.card, sederhana && styles.cardSimple]}>
                <Text style={[styles.cardTitle, sederhana && styles.cardTitleSimple]}>Pelindungan Data Pribadi (UU PDP)</Text>
                <Text style={[styles.bodyText, sederhana && styles.bodyTextSimple]}>
                  Aplikasi SAMPAI Warga hanya terhubung ke endpoint publik (`/api/warga/*`) tanpa token petugas dan tanpa koordinat rumah.
                </Text>
                <Text style={[styles.bodyText, sederhana && styles.bodyTextSimple]}>
                  Data yang tidak dicatat: NIK, nomor HP, nama lengkap, maupun foto wajah penerima.
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>

      {/* Navbar bawah (sama seperti versi website) */}
      <View
        accessibilityRole="tablist"
        style={[
          styles.bottomNav,
          { paddingBottom: Math.max(insets.bottom, 8) },
        ]}
      >
        {([
          ["STATUS", "Cek status", "search"],
          ["ASISTEN", "Asisten", "chat"],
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
              style={styles.bottomNavItem}
            >
              {active ? <View style={styles.bottomNavIndicator} /> : null}
              <MaterialIcons
                name={icon}
                size={sederhana ? 26 : 22}
                color={active ? COLORS.primary : COLORS.textMuted}
              />
              <Text style={[styles.bottomNavLabel, sederhana && { fontSize: 13 }, active && styles.bottomNavLabelActive]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Modal visible={scanOpen} animationType="slide" onRequestClose={() => setScanOpen(false)}>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          <CameraView
            style={StyleSheet.absoluteFill}
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={({ data }) => handleQrScanned(data)}
          />
          <View style={[styles.modalTop, { paddingTop: insets.top + 12 }]}>
            <Text style={{ color: COLORS.onNavy, fontSize: 17, fontWeight: "800" }}>Pindai QR Paket</Text>
            <Pressable
              onPress={() => setScanOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Tutup kamera pemindai QR"
              style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}
            >
              <MaterialIcons name="close" size={24} color={COLORS.onNavy} />
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <WargaApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  hero: {
    backgroundColor: COLORS.navy,
    paddingHorizontal: SPACING.lg,
    paddingBottom: 24,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  heroRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  logoBox: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { fontSize: 21, fontWeight: "800", color: COLORS.onNavy },
  brandSub: { fontSize: 12, color: COLORS.onNavyMuted, marginTop: 2 },
  serverIconBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.navyMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  sederhanaBtn: {
    marginTop: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.45)",
    backgroundColor: COLORS.navyMuted,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-start",
    gap: 8,
  },
  sederhanaBtnActive: {
    backgroundColor: COLORS.warning,
    borderColor: COLORS.warning,
  },
  sederhanaBtnText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.onNavy,
  },
  sederhanaBtnTextActive: {
    color: COLORS.navy,
    fontWeight: "800",
  },
  cardSimple: {
    borderColor: COLORS.navy,
    borderWidth: 1.5,
  },
  cardTitleSimple: { fontSize: 20 },
  bodyTextSimple: { fontSize: 17, lineHeight: 25 },
  mutedSimple: { fontSize: 15, lineHeight: 22 },
  inputSimple: {
    minHeight: 56,
    fontSize: 18,
    borderColor: COLORS.navy,
    borderWidth: 1.5,
  },
  btnTall: { minHeight: 56 },
  btnTextSimple: { fontSize: 16 },
  body: { padding: SPACING.lg, gap: SPACING.md },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    padding: SPACING.lg,
    gap: SPACING.sm + 2,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardTitle: { fontSize: 16, fontWeight: "800", color: COLORS.navy },
  bodyText: { fontSize: 13, lineHeight: 19, color: COLORS.text },
  muted: { fontSize: 12, lineHeight: 17, color: COLORS.textMuted },
  bottomNav: {
    flexDirection: "row",
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 4,
  },
  bottomNavItem: {
    flex: 1,
    minHeight: 56,
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
    position: "relative",
  },
  bottomNavIndicator: {
    position: "absolute",
    top: -4,
    left: "24%",
    right: "24%",
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: COLORS.primary,
  },
  bottomNavLabel: {
    fontSize: 11,
    fontWeight: "600",
    color: COLORS.textMuted,
  },
  bottomNavLabelActive: {
    fontWeight: "800",
    color: COLORS.primary,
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
  actionRow: { flexDirection: "row", gap: 8 },
  btnPrimary: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnPrimaryText: { color: COLORS.onPrimary, fontSize: 14, fontWeight: "800" },
  btnSecondary: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  btnSecondaryText: { color: COLORS.primary, fontSize: 13, fontWeight: "800" },
  banner: { padding: 10, borderRadius: RADIUS.sm },
  bannerOk: { backgroundColor: COLORS.successSoft },
  bannerWarn: { backgroundColor: COLORS.warningSoft },
  bannerErr: { backgroundColor: COLORS.dangerSoft },
  rowBetween: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 },
  monoCode: { fontFamily: MONO_FONT, fontSize: 15, fontWeight: "800", color: COLORS.navy },
  monoSmall: { fontFamily: MONO_FONT, fontSize: 12, fontWeight: "700", color: COLORS.navy },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADIUS.full },
  badgeOk: { backgroundColor: COLORS.successSoft },
  badgeInfo: { backgroundColor: COLORS.primarySoft },
  pkgName: { fontSize: 14, fontWeight: "700", color: COLORS.text },
  subHeading: { fontSize: 13, fontWeight: "800", color: COLORS.navy },
  timeline: { gap: 10, marginTop: 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: COLORS.border },
  tlItem: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  tlDot: { width: 10, height: 10, borderRadius: 5, marginTop: 5 },
  tlTitle: { fontSize: 13, fontWeight: "700", color: COLORS.text },
  disputeBox: { gap: 6, padding: 10, borderRadius: RADIUS.sm, backgroundColor: COLORS.surfaceAlt },
  ticketCode: { fontFamily: MONO_FONT, fontSize: 26, fontWeight: "800", color: COLORS.navy, textAlign: "center", paddingVertical: 6 },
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
  catCardActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primaryTint },
  catLabel: { fontSize: 14, fontWeight: "700", color: COLORS.navy },
  modalTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: "rgba(11,29,81,0.75)",
  },
  bubble: {
    padding: 12,
    borderRadius: RADIUS.md,
    gap: 4,
    maxWidth: "90%",
  },
  bubbleBot: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.primaryTint,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  bubbleUser: {
    alignSelf: "flex-end",
    backgroundColor: COLORS.navy,
  },
  bubbleBotLabel: { fontSize: 11, fontWeight: "700", color: COLORS.textMuted },
  bubbleUserLabel: { fontSize: 11, fontWeight: "700", color: COLORS.onNavyMuted },
  bubbleBotText: { fontSize: 13, lineHeight: 19, color: COLORS.text },
  bubbleUserText: { fontSize: 13, lineHeight: 19, color: COLORS.onNavy },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 6,
  },
  quickChip: {
    minHeight: 40,
    paddingHorizontal: 12,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    borderColor: COLORS.borderStrong,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  quickChipText: { fontSize: 12, fontWeight: "700", color: COLORS.navy },
  chatInputRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
  },
  sendIconBtn: {
    minWidth: 48,
    minHeight: 48,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
});
