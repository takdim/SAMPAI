import React, { useEffect, useState } from "react";
import { Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MaterialIcons } from "@expo/vector-icons";
import { useApp } from "../context/AppContext";
import { COLORS, RADIUS, SHADOWS } from "../theme";
import type { IconName } from "./UI";

const PILL_TABS: { name: "Beranda" | "Rute" | "Riwayat"; label: string; icon: IconName }[] = [
  { name: "Beranda", label: "Beranda", icon: "explore" },
  { name: "Rute", label: "Rute", icon: "near-me" },
  { name: "Riwayat", label: "Profil", icon: "person-outline" },
];

export const FLOATING_BAR_CLEARANCE = 96;

export function FloatingTabBar({ state, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { queue } = useApp();
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const currentRouteName = state.routes[state.index]?.name;
  const isScanActive = currentRouteName === "Scan";

  useEffect(() => {
    const showEvt = Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
    const hideEvt = Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";
    const s1 = Keyboard.addListener(showEvt, () => setKeyboardVisible(true));
    const s2 = Keyboard.addListener(hideEvt, () => setKeyboardVisible(false));
    return () => {
      s1.remove();
      s2.remove();
    };
  }, []);

  if (keyboardVisible) return null;

  const navigateTo = (routeName: string) => {
    const target = state.routes.find((r) => r.name === routeName);
    if (!target) return;
    const isFocused = currentRouteName === routeName;
    const event = navigation.emit({
      type: "tabPress",
      target: target.key,
      canPreventDefault: true,
    });
    if (!isFocused && !event.defaultPrevented) {
      navigation.navigate(routeName);
    }
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrap, { bottom: Math.max(insets.bottom, 12) + 6 }]}
    >
      <View style={[styles.pillDock, SHADOWS.floating]}>
        {PILL_TABS.map((tab) => {
          const active = currentRouteName === tab.name;
          const showQueueBadge = tab.name === "Riwayat" && queue.length > 0;
          return (
            <Pressable
              key={tab.name}
              onPress={() => navigateTo(tab.name)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.label}
              style={({ pressed }) => [
                styles.pillItem,
                active && styles.pillItemActive,
                pressed && { opacity: 0.85 },
              ]}
            >
              <View style={styles.iconWrap}>
                <MaterialIcons
                  name={tab.icon}
                  size={23}
                  color={active ? COLORS.onPrimary : COLORS.onNavyMuted}
                />
                {showQueueBadge ? (
                  <View style={styles.badgeDot}>
                    <Text style={styles.badgeDotText}>
                      {queue.length > 9 ? "9+" : queue.length}
                    </Text>
                  </View>
                ) : null}
              </View>
              {active ? <Text style={styles.pillLabel}>{tab.label}</Text> : null}
            </Pressable>
          );
        })}
      </View>

      <Pressable
        onPress={() => navigateTo("Scan")}
        accessibilityRole="tab"
        accessibilityState={{ selected: isScanActive }}
        accessibilityLabel="Scan QR Paket"
        style={({ pressed }) => [
          styles.qrFab,
          SHADOWS.floating,
          isScanActive && styles.qrFabActive,
          pressed && { transform: [{ scale: 0.94 }] },
        ]}
      >
        <MaterialIcons name="qr-code-scanner" size={27} color={COLORS.onPrimary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "absolute",
    left: 16,
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  pillDock: {
    flex: 1,
    height: 64,
    borderRadius: RADIUS.full,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 8,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
  },
  pillItem: {
    height: 48,
    minWidth: 52,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  pillItemActive: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 18,
  },
  pillLabel: {
    color: COLORS.onPrimary,
    fontSize: 14,
    fontWeight: "700",
  },
  iconWrap: {
    position: "relative",
  },
  badgeDot: {
    position: "absolute",
    top: -6,
    right: -10,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: COLORS.warning,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  badgeDotText: {
    fontSize: 10,
    fontWeight: "800",
    color: COLORS.onWarning,
  },
  qrFab: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  qrFabActive: {
    backgroundColor: COLORS.primaryStrong,
    borderWidth: 3,
    borderColor: COLORS.surface,
  },
});
