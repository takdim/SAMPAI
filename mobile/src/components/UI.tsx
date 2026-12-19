import React from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { MaterialIcons } from "@expo/vector-icons";
import { COLORS, MONO_FONT, RADIUS, SHADOWS, SPACING } from "../theme";
import { STATUS_LABEL } from "../lib/domain";
import type { PackageStatus, PriorityReason } from "../types";

export type IconName = React.ComponentProps<typeof MaterialIcons>["name"];

export function Card({
  children,
  style,
  elevated = true,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  elevated?: boolean;
}) {
  return <View style={[styles.card, elevated && SHADOWS.card, style]}>{children}</View>;
}

export function HeroBackdrop({
  children,
  topInset = 0,
  bottomPadding = 56,
  style,
}: {
  children: React.ReactNode;
  topInset?: number;
  bottomPadding?: number;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        styles.heroBackdrop,
        { paddingTop: topInset + 12, paddingBottom: bottomPadding },
        style,
      ]}
    >
      <View style={styles.heroOrbTopRight} pointerEvents="none" />
      <View style={styles.heroOrbBottomLeft} pointerEvents="none" />
      {children}
    </View>
  );
}

export function GlassPill({
  children,
  onPress,
  style,
}: {
  children: React.ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={({ pressed }) => [styles.glassPill, pressed && { opacity: 0.85 }, style]}
      >
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.glassPill, style]}>{children}</View>;
}

export function ProgressBar({
  ratio,
  trackColor = COLORS.primarySoft,
  fillColor = COLORS.primary,
  height = 8,
  showDot = false,
}: {
  ratio: number;
  trackColor?: string;
  fillColor?: string;
  height?: number;
  showDot?: boolean;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  const pct = clamped > 0 ? Math.max(6, Math.round(clamped * 100)) : 0;
  return (
    <View style={[styles.progressTrack, { backgroundColor: trackColor, height }]}>
      <View
        style={[
          styles.progressFill,
          { backgroundColor: fillColor, width: `${pct}%`, height },
        ]}
      />
      {showDot ? (
        <View
          style={[
            styles.progressDot,
            { backgroundColor: fillColor, width: height * 0.75, height: height * 0.75 },
          ]}
        />
      ) : null}
    </View>
  );
}

export function PrimaryButton({
  title,
  icon,
  onPress,
  disabled,
  loading,
  tone = "primary",
  compact = false,
  style,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  loading?: boolean;
  tone?: "primary" | "danger" | "navy" | "success";
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const bg =
    tone === "danger"
      ? COLORS.dangerStrong
      : tone === "navy"
        ? COLORS.navy
        : tone === "success"
          ? COLORS.success
          : COLORS.primary;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
      style={({ pressed }) => [
        styles.primaryBtn,
        compact && styles.primaryBtnCompact,
        { backgroundColor: bg },
        (disabled || loading) && styles.btnDisabled,
        pressed && !disabled && !loading && { opacity: 0.9, transform: [{ scale: 0.985 }] },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={COLORS.onPrimary} />
      ) : (
        <>
          {icon ? (
            <MaterialIcons name={icon} size={compact ? 18 : 21} color={COLORS.onPrimary} />
          ) : null}
          <Text style={[styles.primaryBtnText, compact && styles.primaryBtnTextCompact]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

export function SecondaryButton({
  title,
  icon,
  onPress,
  disabled,
  compact = false,
  style,
}: {
  title: string;
  icon?: IconName;
  onPress: () => void;
  disabled?: boolean;
  compact?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: Boolean(disabled) }}
      style={({ pressed }) => [
        styles.secondaryBtn,
        compact && styles.secondaryBtnCompact,
        disabled && styles.btnDisabled,
        pressed && !disabled && { backgroundColor: COLORS.primarySoft },
        style,
      ]}
    >
      {icon ? (
        <MaterialIcons name={icon} size={compact ? 17 : 19} color={COLORS.navy} />
      ) : null}
      <Text style={[styles.secondaryBtnText, compact && styles.secondaryBtnTextCompact]}>
        {title}
      </Text>
    </Pressable>
  );
}

export function FilterChip({
  label,
  active,
  count,
  onPress,
}: {
  label: string;
  active: boolean;
  count?: number;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={typeof count === "number" && count > 0 ? `${label}, ${count}` : label}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.filterChip,
        active ? styles.filterChipActive : styles.filterChipIdle,
        !active && SHADOWS.subtle,
        pressed && { opacity: 0.88 },
      ]}
    >
      <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
        {label}
        {typeof count === "number" && count > 0 ? ` (${count})` : ""}
      </Text>
    </Pressable>
  );
}

export function Badge({
  label,
  tone = "neutral",
  icon,
  surface = "soft",
}: {
  label: string;
  tone?: "neutral" | "primary" | "success" | "warning" | "danger";
  icon?: IconName;
  surface?: "soft" | "white";
}) {
  const palette = {
    neutral: { bg: COLORS.background, fg: COLORS.textMuted },
    primary: { bg: COLORS.primarySoft, fg: COLORS.onPrimarySoft },
    success: { bg: COLORS.successSoft, fg: COLORS.onSuccessSoft },
    warning: { bg: COLORS.warningSoft, fg: COLORS.onWarningSoft },
    danger: { bg: COLORS.dangerSoft, fg: COLORS.onDangerSoft },
  }[tone];

  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: surface === "white" ? COLORS.surface : palette.bg },
      ]}
    >
      {icon ? <MaterialIcons name={icon} size={14} color={palette.fg} /> : null}
      <Text style={[styles.badgeText, { color: palette.fg }]}>{label}</Text>
    </View>
  );
}

export function PackageCodePill({
  code,
  large = false,
  surface = "soft",
}: {
  code: string;
  large?: boolean;
  surface?: "soft" | "white";
}) {
  return (
    <View
      style={[
        styles.codePill,
        surface === "white" && styles.codePillWhite,
        large && styles.codePillLg,
      ]}
    >
      <Text style={[styles.codeText, large && styles.codeTextLg]}>{code}</Text>
    </View>
  );
}

export function StatusBadge({
  status,
  surface = "soft",
}: {
  status: PackageStatus;
  surface?: "soft" | "white";
}) {
  const tone =
    status === "DITERIMA_WARGA"
      ? "success"
      : status === "DIJADWALKAN_ULANG"
        ? "warning"
        : status === "DALAM_PENGANTARAN"
          ? "primary"
          : "neutral";
  return <Badge label={STATUS_LABEL[status]} tone={tone} surface={surface} />;
}

export function PriorityBadge({
  reason,
  surface = "soft",
}: {
  reason: PriorityReason;
  surface?: "soft" | "white";
}) {
  return (
    <Badge
      label={reason === "LANSIA" ? "Lansia" : "Disabilitas"}
      tone="warning"
      icon="accessible"
      surface={surface}
    />
  );
}

export function Banner({
  text,
  tone = "info",
  icon,
}: {
  text: string;
  tone?: "info" | "success" | "warning" | "danger";
  icon?: IconName;
}) {
  const palette = {
    info: { bg: COLORS.primarySoft, fg: COLORS.onPrimarySoft, border: COLORS.primary },
    success: { bg: COLORS.successSoft, fg: COLORS.onSuccessSoft, border: COLORS.success },
    warning: { bg: COLORS.warningSoft, fg: COLORS.onWarningSoft, border: COLORS.warning },
    danger: { bg: COLORS.dangerSoft, fg: COLORS.onDangerSoft, border: COLORS.danger },
  }[tone];
  const defaultIcon: IconName =
    tone === "success"
      ? "check-circle"
      : tone === "danger"
        ? "error-outline"
        : tone === "warning"
          ? "warning-amber"
          : "info-outline";

  return (
    <View style={[styles.banner, { backgroundColor: palette.bg, borderColor: palette.border }]}>
      <MaterialIcons name={icon ?? defaultIcon} size={20} color={palette.fg} style={{ marginTop: 1 }} />
      <Text style={[styles.bannerText, { color: palette.fg }]}>{text}</Text>
    </View>
  );
}

export function EmptyBox({
  icon,
  title,
  body,
}: {
  icon: IconName;
  title: string;
  body: string;
}) {
  return (
    <Card style={styles.emptyBox}>
      <View style={styles.emptyIconWrap}>
        <MaterialIcons name={icon} size={30} color={COLORS.primary} />
      </View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
    </Card>
  );
}

export function SectionTitle({
  title,
  count,
  subtitle,
  right,
}: {
  title: string;
  count?: number;
  subtitle?: string;
  right?: React.ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.sectionTitle}>
          {title}
          {typeof count === "number" ? <Text style={styles.sectionCount}> ({count})</Text> : null}
        </Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function IconSquare({
  icon,
  bg,
  color,
  size = 44,
}: {
  icon: IconName;
  bg: string;
  color: string;
  size?: number;
}) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.34),
        backgroundColor: bg,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <MaterialIcons name={icon} size={Math.round(size * 0.5)} color={color} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.lg,
  },
  heroBackdrop: {
    backgroundColor: COLORS.navy,
    borderBottomLeftRadius: RADIUS.hero,
    borderBottomRightRadius: RADIUS.hero,
    paddingHorizontal: SPACING.lg,
    overflow: "hidden",
  },
  heroOrbTopRight: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: COLORS.primary,
    opacity: 0.22,
    top: -70,
    right: -50,
  },
  heroOrbBottomLeft: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: COLORS.navyLight,
    opacity: 0.65,
    bottom: -65,
    left: -40,
  },
  glassPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.full,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.24)",
  },
  progressTrack: {
    width: "100%",
    borderRadius: RADIUS.full,
    overflow: "hidden",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  progressFill: {
    borderRadius: RADIUS.full,
  },
  progressDot: {
    borderRadius: RADIUS.full,
    marginRight: 2,
  },
  primaryBtn: {
    minHeight: 52,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  primaryBtnCompact: {
    minHeight: 48,
    paddingHorizontal: SPACING.md,
    borderRadius: RADIUS.full,
  },
  primaryBtnText: {
    color: COLORS.onPrimary,
    fontSize: 15,
    fontWeight: "700",
  },
  primaryBtnTextCompact: {
    fontSize: 13,
  },
  secondaryBtn: {
    minHeight: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surface,
    paddingHorizontal: SPACING.md,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: SPACING.sm,
  },
  secondaryBtnCompact: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: RADIUS.full,
  },
  secondaryBtnText: {
    color: COLORS.navy,
    fontSize: 14,
    fontWeight: "700",
  },
  secondaryBtnTextCompact: {
    fontSize: 13,
  },
  btnDisabled: {
    opacity: 0.45,
  },
  filterChip: {
    minHeight: 48,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: RADIUS.full,
    alignItems: "center",
    justifyContent: "center",
  },
  filterChipActive: {
    backgroundColor: COLORS.primary,
    borderWidth: 1,
    borderColor: COLORS.primary,
  },
  filterChipIdle: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipText: {
    fontSize: 14,
    fontWeight: "600",
    color: COLORS.text,
  },
  filterChipTextActive: {
    color: COLORS.onPrimary,
    fontWeight: "700",
  },
  badge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.full,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: "700",
  },
  codePill: {
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.full,
  },
  codePillWhite: {
    backgroundColor: COLORS.surface,
  },
  codePillLg: {
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  codeText: {
    fontFamily: MONO_FONT,
    fontSize: 12,
    fontWeight: "700",
    color: COLORS.navy,
  },
  codeTextLg: {
    fontSize: 16,
  },
  banner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
  },
  bannerText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: "600",
  },
  emptyBox: {
    alignItems: "center",
    paddingVertical: SPACING.xxl,
    gap: SPACING.sm,
  },
  emptyIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: COLORS.primaryTint,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: "800",
    color: COLORS.navy,
    textAlign: "center",
  },
  emptyBody: {
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: "800",
    color: COLORS.navy,
    letterSpacing: -0.2,
  },
  sectionCount: {
    color: COLORS.textMuted,
    fontWeight: "700",
    fontSize: 16,
  },
  sectionSubtitle: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
