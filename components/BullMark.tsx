import React from "react";
import { View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Path } from "react-native-svg";
import { DarkColors } from "@/lib/theme";

// Geometric bull, the same outline as scripts/make_bull_assets.py (1024 canvas,
// symmetric about x = 512). Drawn here so the in-app mark can ship as JS.
// The v2 emblem is a luminous indigo-to-violet squircle; the bull geometry
// stays the icon's. White on that fill is the pairing that stays readable.

const BRAND = DarkColors.brand;
const MARK = DarkColors.onBrand;
const EYE = "#2E2585";

const LEFT_HORN =
  "M311.85 292.97C292.23 315.36 274.79 348.72 282.72 374.77C291.47 403.48 327.70 414.56 356.41 420.22L373.26 489.26C326.52 479.42 269.39 459.59 249.64 414.92C227.72 365.36 263.77 317.87 311.85 292.97Z";
const RIGHT_HORN =
  "M712.15 292.97C731.77 315.36 749.21 348.72 741.28 374.77C732.53 403.48 696.30 414.56 667.59 420.22L650.74 489.26C697.48 479.42 754.61 459.59 774.36 414.92C796.28 365.36 760.23 317.87 712.15 292.97Z";
const HEAD = "M369.79 419.81L654.21 419.81L578.27 730.90L445.73 730.90Z";
const LEFT_EYE = "M423.02 515.52L467.17 530.87L471.10 547.16L433.77 547.12Z";
const RIGHT_EYE = "M600.98 515.52L556.83 530.87L552.90 547.16L590.23 547.12Z";

export function BullMark({ size = 28 }: { size?: number }) {
  const radius = Math.round(size * 0.3);
  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        overflow: "hidden",
        shadowColor: "#4338CA",
        shadowOpacity: 0.38,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 4,
      }}
    >
      <LinearGradient
        colors={["#6366F1", "#4338CA", "#231B6B"]}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.9, y: 1 }}
        style={{ width: size, height: size, alignItems: "center", justifyContent: "center" }}
      >
        <View
          pointerEvents="none"
          style={{
            position: "absolute",
            top: 0,
            left: 0,
            right: 0,
            height: 1,
            backgroundColor: "rgba(255,255,255,0.35)",
          }}
        />
        <Svg width={size} height={size} viewBox="192 192 640 640">
          <Path d={LEFT_HORN} fill={MARK} />
          <Path d={RIGHT_HORN} fill={MARK} />
          <Path d={HEAD} fill={MARK} />
          <Path d={LEFT_EYE} fill={EYE} />
          <Path d={RIGHT_EYE} fill={EYE} />
        </Svg>
      </LinearGradient>
    </View>
  );
}

export { BRAND };
