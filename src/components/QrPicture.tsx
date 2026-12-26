/** A QR code. Always dark on white, in dark mode too, because scanners need it. */
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { QUIET, qrPath, qrSize } from "@/lib/qr";
import { radius } from "@/theme";

export function QrPicture({ dots, label }: { dots: string; label: string }) {
  const side = qrSize(dots) + 2 * QUIET;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: "100%", maxWidth: 360, aspectRatio: 1, alignSelf: "center", backgroundColor: "#ffffff", borderRadius: radius.input, overflow: "hidden" }}>
      <Svg width="100%" height="100%" viewBox={`0 0 ${side} ${side}`}><Path d={qrPath(dots)} fill="#000000" /></Svg>
    </View>
  );
}
