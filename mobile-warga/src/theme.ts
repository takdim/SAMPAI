import { Platform } from "react-native";

export const COLORS = {
  primary: "#1E5BEF",
  primaryStrong: "#1747C4",
  onPrimary: "#FFFFFF",
  primarySoft: "#DCE7FF",
  primaryTint: "#EDF3FF",
  onPrimarySoft: "#0B1D51",

  navy: "#0B1D51",
  onNavy: "#FFFFFF",
  navyMuted: "#1D2D61",
  onNavyMuted: "#C9D4F5",

  background: "#F4F7FF",
  surface: "#FFFFFF",
  surfaceAlt: "#F8FAFF",
  text: "#1B2440",
  textMuted: "#4F5A78",
  border: "#DCE7FF",
  borderStrong: "#5B6683",

  success: "#19875B",
  successSoft: "#E6F7F0",
  onSuccessSoft: "#005233",

  warning: "#FFC233",
  onWarning: "#261900",
  warningSoft: "#FFEFD6",
  onWarningSoft: "#5C4200",

  danger: "#D64037",
  dangerStrong: "#B7211E",
  dangerSoft: "#FDECEA",
  onDangerSoft: "#93000A",
} as const;

export const SPACING = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20 } as const;
export const RADIUS = { sm: 10, md: 14, lg: 20, full: 999 } as const;
export const MONO_FONT = Platform.select({ ios: "Menlo", android: "monospace", default: "monospace" });
