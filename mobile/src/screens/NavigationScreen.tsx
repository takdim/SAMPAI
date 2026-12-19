import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useIsFocused, useNavigation, useRoute } from "@react-navigation/native";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import type { RouteProp } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { MaterialIcons } from "@expo/vector-icons";
import { WebView } from "react-native-webview";
import { useApp } from "../context/AppContext";
import { useLiveLocation } from "../lib/useLiveLocation";
import {
  buildRecipientContact,
  distanceM,
  formatJarak,
  openRecipientSms,
  openRecipientWhatsApp,
} from "../lib/domain";
import type { RootStackParamList } from "../navigation";
import { COLORS, RADIUS, SHADOWS, SPACING } from "../theme";
import {
  Badge,
  EmptyBox,
  PackageCodePill,
  PrimaryButton,
  PriorityBadge,
  SecondaryButton,
} from "../components/UI";

type RouteCoords = [number, number][]; // [lat, lng]

interface RouteEstimate {
  coords: RouteCoords;
  distanceMeter: number;
  durationSec: number;
  source: "osrm" | "garis_lurus";
}

const NAV_MAP_HTML = `<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <style>
    html, body, #map {
      margin: 0; padding: 0; width: 100%; height: 100%;
      background: #eef2ff; overflow: hidden; touch-action: none;
      font-family: system-ui, -apple-system, sans-serif;
    }
    .dest-wrap {
      position: relative;
      display: flex; flex-direction: column; align-items: center;
    }
    .dest-pin {
      width: 34px; height: 34px; border-radius: 999px;
      background: #1e5bef; color: #fff;
      border: 3px solid #fff;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 4px 12px rgba(11,29,81,0.38);
      font-weight: 800; font-size: 15px;
    }
    .dest-pin.ready { background: #19875b; }
    .dest-tail {
      width: 0; height: 0; margin-top: -2px;
      border-left: 7px solid transparent;
      border-right: 7px solid transparent;
      border-top: 9px solid #fff;
      filter: drop-shadow(0 2px 2px rgba(11,29,81,0.22));
    }
    .dest-label {
      margin-bottom: 4px;
      padding: 3px 8px;
      border-radius: 999px;
      background: #0b1d51;
      color: #fff;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      max-width: 170px;
      overflow: hidden;
      text-overflow: ellipsis;
      box-shadow: 0 2px 8px rgba(11,29,81,0.28);
    }
    .courier-wrap {
      position: relative;
      width: 44px; height: 44px;
      display: flex; align-items: center; justify-content: center;
    }
    .courier-pulse {
      position: absolute;
      width: 44px; height: 44px; border-radius: 999px;
      background: rgba(30,91,239,0.22);
      animation: pulse 1.8s ease-out infinite;
    }
    .courier-dot {
      position: relative;
      width: 22px; height: 22px; border-radius: 999px;
      background: #0b1d51; border: 3px solid #fff;
      box-shadow: 0 2px 8px rgba(11,29,81,0.45);
      display: flex; align-items: center; justify-content: center;
    }
    .courier-core {
      width: 6px; height: 6px; border-radius: 999px;
      background: #ffc233;
    }
    @keyframes pulse {
      0% { transform: scale(0.55); opacity: 0.9; }
      100% { transform: scale(1.15); opacity: 0; }
    }
    .leaflet-control-attribution { font-size: 9px; margin-bottom: 2px; }
  </style>
</head>
<body>
  <div id="map"></div>
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <script>
    const map = L.map("map", {
      zoomControl: false,
      attributionControl: true
    }).setView([-5.1477, 119.4327], 15);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: "&copy; OpenStreetMap"
    }).addTo(map);

    const routeLayer = L.layerGroup().addTo(map);
    const radiusLayer = L.layerGroup().addTo(map);
    let courierMarker = null;
    let destMarker = null;
    let hasFitted = false;
    let lastState = null;

    function escapeHtml(text) {
      return String(text || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    function fitAll(paddingBottom) {
      if (!lastState) return;
      const pts = [];
      if (lastState.dest) pts.push([lastState.dest.lat, lastState.dest.lng]);
      if (lastState.courier) pts.push([lastState.courier.lat, lastState.courier.lng]);
      if (lastState.routeCoords && lastState.routeCoords.length > 1) {
        lastState.routeCoords.forEach(function(p) { pts.push(p); });
      }
      if (pts.length === 0) return;
      if (pts.length === 1) {
        map.setView(pts[0], 17, { animate: true });
        return;
      }
      map.fitBounds(L.latLngBounds(pts), {
        paddingTopLeft: [44, 108],
        paddingBottomRight: [44, paddingBottom || 280],
        maxZoom: 18,
        animate: true
      });
    }

    window.updateNavMap = function(data) {
      if (!data) return;
      lastState = data;

      // Radius 100 m di sekitar rumah penerima
      radiusLayer.clearLayers();
      if (data.dest) {
        L.circle([data.dest.lat, data.dest.lng], {
          radius: data.radiusM || 100,
          color: data.withinRange ? "#19875b" : "#1e5bef",
          weight: 1.5,
          opacity: 0.45,
          fillColor: data.withinRange ? "#19875b" : "#1e5bef",
          fillOpacity: data.withinRange ? 0.14 : 0.08,
          dashArray: "5 5"
        }).addTo(radiusLayer);

        const pinHtml =
          '<div class="dest-wrap">' +
            '<div class="dest-label">' + escapeHtml(data.dest.label) + '</div>' +
            '<div class="dest-pin ' + (data.withinRange ? "ready" : "") + '">&#x2302;</div>' +
            '<div class="dest-tail"></div>' +
          '</div>';
        const destIcon = L.divIcon({
          className: "",
          html: pinHtml,
          iconSize: [180, 68],
          iconAnchor: [90, 66]
        });
        if (!destMarker) {
          destMarker = L.marker([data.dest.lat, data.dest.lng], { icon: destIcon, zIndexOffset: 200 }).addTo(map);
        } else {
          destMarker.setLatLng([data.dest.lat, data.dest.lng]).setIcon(destIcon);
        }
      }

      // Garis rute jalan raya (OSRM) atau cadangan garis lurus putus-putus
      routeLayer.clearLayers();
      if (data.routeCoords && data.routeCoords.length > 1) {
        const lineColor = data.withinRange ? "#19875b" : "#1e5bef";
        if (data.routeSource === "osrm") {
          L.polyline(data.routeCoords, {
            color: "#0b1d51",
            weight: 9,
            opacity: 0.28,
            lineCap: "round",
            lineJoin: "round"
          }).addTo(routeLayer);
          L.polyline(data.routeCoords, {
            color: lineColor,
            weight: 5,
            opacity: 0.96,
            lineCap: "round",
            lineJoin: "round"
          }).addTo(routeLayer);
        } else {
          L.polyline(data.routeCoords, {
            color: lineColor,
            weight: 4,
            opacity: 0.85,
            dashArray: "8 8",
            lineCap: "round"
          }).addTo(routeLayer);
        }
      }

      // Pin posisi kurir live
      if (data.courier) {
        const cIcon = L.divIcon({
          className: "",
          html: '<div class="courier-wrap"><div class="courier-pulse"></div><div class="courier-dot"><div class="courier-core"></div></div></div>',
          iconSize: [44, 44],
          iconAnchor: [22, 22]
        });
        if (!courierMarker) {
          courierMarker = L.marker([data.courier.lat, data.courier.lng], { icon: cIcon, zIndexOffset: 400 }).addTo(map);
        } else {
          courierMarker.setLatLng([data.courier.lat, data.courier.lng]);
        }
      }

      if (!hasFitted && (data.dest || data.courier)) {
        hasFitted = true;
        fitAll(data.paddingBottom || 280);
      }
    };

    window.fitNavRoute = function(paddingBottom) {
      fitAll(paddingBottom);
    };

    window.focusCourier = function() {
      if (!lastState || !lastState.courier) return;
      map.setView([lastState.courier.lat, lastState.courier.lng], 17, { animate: true });
    };

    window.focusDest = function() {
      if (!lastState || !lastState.dest) return;
      map.setView([lastState.dest.lat, lastState.dest.lng], 17, { animate: true });
    };
  </script>
</body>
</html>`;

function formatEta(durationSec: number): string {
  const minutes = Math.max(1, Math.round(durationSec / 60));
  if (minutes < 60) return `${minutes} mnt`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem ? `${hours} jam ${rem} mnt` : `${hours} jam`;
}

function makeStraightFallback(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number },
): RouteEstimate {
  const dist = Math.round(distanceM(from, to));
  // Perkiraan konservatif kecepatan motor dalam kota ~20 km/jam (5,5 m/s)
  const durationSec = Math.max(60, Math.round(dist / 5.5));
  return {
    coords: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    distanceMeter: dist,
    durationSec,
    source: "garis_lurus",
  };
}

export function NavigationScreen() {
  const insets = useSafeAreaInsets();
  const isFocused = useIsFocused();
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, "Navigation">>();
  const { packageId } = route.params;
  const { user, snapshot, locById, deliveryRadiusM } = useApp();
  const gps = useLiveLocation(isFocused);

  const webRef = useRef<{ injectJavaScript: (script: string) => void } | null>(null);
  const loadedRef = useRef(false);
  const lastRoutedRef = useRef<{ lat: number; lng: number } | null>(null);

  const [routeEst, setRouteEst] = useState<RouteEstimate | null>(null);
  const [routing, setRouting] = useState(false);
  const [sheetHeight, setSheetHeight] = useState(Math.max(insets.bottom, 12) + 272);

  const pkg = useMemo(
    () => snapshot.packages.find((p) => p.id === packageId) ?? null,
    [packageId, snapshot.packages],
  );
  const loc = locById.get(packageId) ?? null;

  const mapSource = useMemo(() => ({ html: NAV_MAP_HTML }), []);
  const bottomPad = sheetHeight;

  const fetchDrivingRoute = useCallback(
    async (origin: { lat: number; lng: number }, dest: { lat: number; lng: number }, force = false) => {
      if (!force && lastRoutedRef.current && distanceM(lastRoutedRef.current, origin) < 25) {
        return;
      }
      lastRoutedRef.current = origin;
      setRouting(true);

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${dest.lng},${dest.lat}?overview=full&geometries=geojson`;
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = (await res.json()) as {
          code?: string;
          routes?: {
            distance: number;
            duration: number;
            geometry?: { coordinates?: [number, number][] };
          }[];
        };
        const r = json.routes?.[0];
        const raw = r?.geometry?.coordinates;
        if (!r || !raw || raw.length < 2) throw new Error("Rute kosong");

        const coords: RouteCoords = raw.map(([lng, lat]) => [lat, lng]);
        setRouteEst({
          coords,
          distanceMeter: Math.round(r.distance),
          durationSec: Math.round(r.duration),
          source: "osrm",
        });
      } catch {
        setRouteEst(makeStraightFallback(origin, dest));
      } finally {
        clearTimeout(timer);
        setRouting(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!gps.point || !loc) return;
    void fetchDrivingRoute(gps.point, { lat: loc.lat, lng: loc.lng });
  }, [fetchDrivingRoute, gps.point?.lat, gps.point?.lng, loc?.lat, loc?.lng]);

  const directDistM =
    gps.point && loc ? Math.round(distanceM(gps.point, { lat: loc.lat, lng: loc.lng })) : null;
  const withinRange = directDistM !== null && directDistM <= deliveryRadiusM;

  const mapPayload = useMemo(() => {
    if (!loc || !pkg) return null;
    return JSON.stringify({
      courier: gps.point ? { lat: gps.point.lat, lng: gps.point.lng } : null,
      dest: {
        lat: loc.lat,
        lng: loc.lng,
        label: pkg.recipient_masked_name,
      },
      routeCoords: routeEst?.coords ?? (gps.point ? [[gps.point.lat, gps.point.lng], [loc.lat, loc.lng]] : []),
      routeSource: routeEst?.source ?? "garis_lurus",
      withinRange,
      radiusM: deliveryRadiusM,
      paddingBottom: bottomPad,
    });
  }, [bottomPad, deliveryRadiusM, gps.point, loc, pkg, routeEst, withinRange]);

  const pushMap = useCallback((payload: string) => {
    webRef.current?.injectJavaScript(
      `window.updateNavMap && window.updateNavMap(${payload}); true;`,
    );
  }, []);

  useEffect(() => {
    if (!loadedRef.current || !mapPayload) return;
    pushMap(mapPayload);
  }, [mapPayload, pushMap]);

  if (!pkg || !loc) {
    return (
      <View style={[styles.fallbackScreen, { paddingTop: insets.top + 16 }]}>
        <StatusBar style="dark" />
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Kembali"
          style={styles.backBtn}
        >
          <MaterialIcons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>
        <View style={{ marginTop: 24 }}>
          <EmptyBox
            icon="location-off"
            title="Lokasi penerima belum tersedia"
            body="Titik rumah penerima untuk paket ini belum tersimpan di database sehingga peta navigasi tidak dapat ditampilkan."
          />
        </View>
      </View>
    );
  }

  const displayDistM = routeEst?.distanceMeter ?? directDistM;
  const displayEta = routeEst
    ? formatEta(routeEst.durationSec)
    : directDistM !== null
      ? formatEta(Math.max(60, Math.round(directDistM / 5.5)))
      : null;
  const contact = buildRecipientContact(pkg, user?.name);

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />

      {/* Peta layar penuh */}
      <WebView
        ref={(r) => {
          webRef.current = r;
        }}
        source={mapSource}
        style={styles.webview}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        bounces={false}
        overScrollMode="never"
        onLoadEnd={() => {
          loadedRef.current = true;
          if (mapPayload) pushMap(mapPayload);
        }}
      />

      {/* Bilah atas melayang */}
      <View style={[styles.topBar, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Kembali ke daftar rute"
          style={({ pressed }) => [styles.backBtn, pressed && { opacity: 0.85 }]}
        >
          <MaterialIcons name="arrow-back" size={22} color={COLORS.navy} />
        </Pressable>

        <View
          style={[
            styles.gpsPill,
            gps.status === "ditolak" || gps.status === "galat"
              ? { borderColor: COLORS.warning, backgroundColor: COLORS.warningSoft }
              : null,
          ]}
        >
          <MaterialIcons
            name={gps.status === "siap" ? "gps-fixed" : "gps-not-fixed"}
            size={16}
            color={
              gps.status === "siap"
                ? COLORS.success
                : gps.status === "meminta"
                  ? COLORS.primary
                  : COLORS.onWarningSoft
            }
          />
          <Text style={styles.gpsPillText} numberOfLines={1}>
            {gps.status === "siap"
              ? `GPS aktif${gps.point?.accuracy_m ? ` (±${gps.point.accuracy_m} m)` : ""}`
              : gps.status === "meminta"
                ? "Mencari GPS..."
                : "GPS belum aktif"}
          </Text>
          {routing ? <ActivityIndicator size="small" color={COLORS.primary} /> : null}
        </View>
      </View>

      {/* Tombol kontrol peta di sisi kanan */}
      <View style={[styles.mapControls, { bottom: bottomPad + 12 }]} pointerEvents="box-none">
        <Pressable
          onPress={() => {
            void gps.refresh();
            if (gps.point) {
              void fetchDrivingRoute(gps.point, { lat: loc.lat, lng: loc.lng }, true);
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Segarkan GPS dan rute"
          style={({ pressed }) => [styles.mapBtn, pressed && { opacity: 0.85 }]}
        >
          <MaterialIcons name="refresh" size={22} color={COLORS.navy} />
        </Pressable>
        <Pressable
          onPress={() => {
            webRef.current?.injectJavaScript(
              `window.fitNavRoute && window.fitNavRoute(${bottomPad}); true;`,
            );
          }}
          accessibilityRole="button"
          accessibilityLabel="Lihat seluruh rute"
          style={({ pressed }) => [styles.mapBtn, pressed && { opacity: 0.85 }]}
        >
          <MaterialIcons name="zoom-out-map" size={22} color={COLORS.navy} />
        </Pressable>
        <Pressable
          onPress={() => {
            webRef.current?.injectJavaScript(`window.focusDest && window.focusDest(); true;`);
          }}
          accessibilityRole="button"
          accessibilityLabel="Fokus ke rumah penerima"
          style={({ pressed }) => [styles.mapBtn, pressed && { opacity: 0.85 }]}
        >
          <MaterialIcons name="home" size={22} color={withinRange ? COLORS.success : COLORS.primary} />
        </Pressable>
        <Pressable
          onPress={() => {
            if (gps.point) {
              webRef.current?.injectJavaScript(`window.focusCourier && window.focusCourier(); true;`);
            } else {
              void gps.refresh();
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Fokus ke posisi saya"
          style={({ pressed }) => [
            styles.mapBtn,
            styles.mapBtnPrimary,
            pressed && { opacity: 0.85 },
          ]}
        >
          <MaterialIcons name="my-location" size={22} color={COLORS.onPrimary} />
        </Pressable>
      </View>

      {/* Panel bawah ala Gojek */}
      <View
        onLayout={(e) => {
          const h = Math.round(e.nativeEvent.layout.height);
          if (h > 0 && Math.abs(h - sheetHeight) > 4) setSheetHeight(h);
        }}
        style={[
          styles.sheet,
          { paddingBottom: Math.max(insets.bottom, 14) },
          withinRange && { borderTopColor: COLORS.success, borderTopWidth: 2 },
        ]}
      >
        <View style={styles.sheetHandle} />

        {/* Baris jarak, ETA, dan sumber rute */}
        <View style={styles.etaRow}>
          <View style={styles.etaLeft}>
            <Text style={[styles.etaDist, withinRange && { color: COLORS.success }]}>
              {displayDistM !== null ? formatJarak(displayDistM) : "Menghitung..."}
            </Text>
            {displayEta && !withinRange ? (
              <Text style={styles.etaTime}>· Est. {displayEta}</Text>
            ) : null}
          </View>

          {withinRange ? (
            <Badge label={`Siap antar (≤${deliveryRadiusM} m)`} tone="success" icon="check-circle" />
          ) : routeEst?.source === "osrm" ? (
            <Badge label="Rute jalan" tone="primary" icon="directions" />
          ) : gps.point ? (
            <Badge label="Garis lurus" tone="neutral" icon="straighten" />
          ) : null}
        </View>

        {gps.error ? (
          <Text style={styles.gpsError}>{gps.error}</Text>
        ) : null}

        {/* Info penerima */}
        <View style={styles.infoBox}>
          <View style={styles.badgeRow}>
            <PackageCodePill code={pkg.id} surface="white" />
            {pkg.priority_reason ? (
              <PriorityBadge reason={pkg.priority_reason} surface="white" />
            ) : null}
            <Badge label={`Kel. ${pkg.kelurahan}`} tone="neutral" />
          </View>
          <Text style={styles.recipientName} numberOfLines={1}>
            {pkg.recipient_masked_name}
          </Text>
          <View style={styles.addrRow}>
            <MaterialIcons name="place" size={16} color={COLORS.primary} style={{ marginTop: 1 }} />
            <Text style={styles.addrText} numberOfLines={2}>
              {loc.patokan || loc.alamat_teks}
              {loc.patokan && loc.alamat_teks ? ` · ${loc.alamat_teks}` : ""}
            </Text>
          </View>
        </View>

        {/* Aksi utama langsung di dalam app */}
        <PrimaryButton
          title="Bukti terima"
          icon="fact-check"
          tone={withinRange ? "success" : "primary"}
          onPress={() => navigation.navigate("Deliver", { packageId: pkg.id })}
        />

        <View style={styles.contactRow}>
          <SecondaryButton
            title={`WA ${contact.displayPhone}`}
            icon="chat"
            compact
            onPress={() => void openRecipientWhatsApp(pkg, user?.name)}
            style={{
              flex: 1,
              backgroundColor: COLORS.successSoft,
              borderColor: COLORS.success,
            }}
          />
          <SecondaryButton
            title="SMS"
            icon="sms"
            compact
            onPress={() => void openRecipientSms(pkg, user?.name)}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#eef2ff",
  },
  fallbackScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingHorizontal: SPACING.lg,
  },
  webview: {
    flex: 1,
    backgroundColor: "#eef2ff",
  },
  topBar: {
    position: "absolute",
    left: SPACING.md,
    right: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  backBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.floating,
  },
  gpsPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    maxWidth: "80%",
    paddingHorizontal: 14,
    height: 40,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  gpsPillText: {
    fontSize: 13,
    fontWeight: "700",
    color: COLORS.navy,
  },
  mapControls: {
    position: "absolute",
    right: SPACING.md,
    gap: 10,
  },
  mapBtn: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.surface,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: COLORS.border,
    ...SHADOWS.card,
  },
  mapBtnPrimary: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primaryStrong,
  },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: RADIUS.xl,
    borderTopRightRadius: RADIUS.xl,
    paddingHorizontal: SPACING.lg,
    paddingTop: 10,
    gap: SPACING.sm,
    ...SHADOWS.floating,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.border,
    marginBottom: 2,
  },
  etaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    flexWrap: "wrap",
  },
  etaLeft: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  etaDist: {
    fontSize: 24,
    fontWeight: "800",
    color: COLORS.navy,
    letterSpacing: -0.3,
  },
  etaTime: {
    fontSize: 15,
    fontWeight: "700",
    color: COLORS.textMuted,
  },
  gpsError: {
    fontSize: 12,
    fontWeight: "600",
    color: COLORS.onWarningSoft,
    backgroundColor: COLORS.warningSoft,
    borderRadius: RADIUS.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  infoBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 6,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  badgeRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
  },
  recipientName: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
  },
  addrRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 5,
  },
  addrText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.textMuted,
    lineHeight: 18,
  },
  contactRow: {
    flexDirection: "row",
    gap: SPACING.sm,
  },
});
