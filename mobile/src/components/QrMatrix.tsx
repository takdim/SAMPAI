import React, { useMemo } from "react";
import { StyleSheet, View } from "react-native";

interface QrModules {
  size: number;
  data: Uint8Array | number[];
}

interface QrCore {
  create: (
    text: string,
    opts?: { errorCorrectionLevel?: "L" | "M" | "Q" | "H" },
  ) => { modules: QrModules };
}

// Pakai modul inti pure-JS agar bebas dependensi native/Node di Android, iOS, dan Web.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const QrCoreLib = require("qrcode/lib/core/qrcode") as QrCore;

interface Run {
  start: number;
  length: number;
}

export function QrMatrix({
  value,
  size = 220,
  color = "#0F172A",
  backgroundColor = "#FFFFFF",
}: {
  value: string;
  size?: number;
  color?: string;
  backgroundColor?: string;
}) {
  const layout = useMemo(() => {
    const qr = QrCoreLib.create(value, { errorCorrectionLevel: "M" });
    const count = qr.modules.size;
    const data = qr.modules.data;
    const rows: Run[][] = [];
    for (let r = 0; r < count; r++) {
      const runs: Run[] = [];
      let start = -1;
      for (let c = 0; c < count; c++) {
        const dark = Boolean(data[r * count + c]);
        if (dark && start === -1) {
          start = c;
        } else if (!dark && start !== -1) {
          runs.push({ start, length: c - start });
          start = -1;
        }
      }
      if (start !== -1) {
        runs.push({ start, length: count - start });
      }
      rows.push(runs);
    }
    return { count, rows };
  }, [value]);

  const quiet = 2;
  const totalModules = layout.count + quiet * 2;
  // Bulatkan ukuran sel ke bilangan bulat agar tepi QR tajam tanpa celah sub-pixel di Android.
  const cell = Math.max(2, Math.floor(size / totalModules));
  const innerSize = cell * layout.count;
  const padding = cell * quiet;

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel={`Kode QR untuk ${value}`}
      style={[
        styles.wrapper,
        {
          backgroundColor,
          padding,
          width: innerSize + padding * 2,
          height: innerSize + padding * 2,
        },
      ]}
    >
      <View style={{ width: innerSize, height: innerSize }}>
        {layout.rows.map((runs, rowIdx) => (
          <View
            key={rowIdx}
            style={{
              height: cell,
              width: innerSize,
              position: "relative",
            }}
          >
            {runs.map((run) => (
              <View
                key={run.start}
                style={{
                  position: "absolute",
                  left: run.start * cell,
                  top: 0,
                  width: run.length * cell,
                  // Tambah overlap 0.25px tidak perlu jika integer; tetap presisi dengan pixel rounding.
                  height: cell,
                  backgroundColor: color,
                }}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
