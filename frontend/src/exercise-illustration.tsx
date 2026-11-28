import Svg, { Circle, Path } from "react-native-svg";
import { View } from "react-native";

import type { WorkoutGroup } from "./workout-data";
import { makeStyles, radius, useTheme } from "./theme";

const HIGHLIGHTS: Record<WorkoutGroup, [number, number][]> = {
  full: [[48, 40], [39, 67], [57, 67]], chest: [[48, 38]], back: [[48, 45]], shoulders: [[34, 31], [62, 31]],
  arms: [[29, 46], [67, 46]], legs: [[39, 68], [57, 68]], core: [[48, 52]],
};

export function ExerciseIllustration({ group = "full", size = 78 }: { group?: WorkoutGroup; size?: number }) {
  const { colors } = useTheme();
  const s = useS();
  return <View style={[s.frame, { width: size, height: size }]} accessibilityLabel={`${group} exercise illustration`}>
    <Svg width={size * 0.72} height={size * 0.88} viewBox="0 0 96 104" accessibilityElementsHidden>
      <Circle cx="48" cy="13" r="9" fill={colors.onSurfaceSecondary} />
      <Path d="M39 26 Q48 22 57 26 L63 52 Q59 59 55 58 L54 45 L57 63 L69 94 Q70 99 64 100 L53 77 L49 62 L45 77 L34 100 Q28 99 29 94 L41 63 L42 45 L41 58 Q36 59 33 52 Z" fill={colors.onSurfaceSecondary} />
      <Path d="M35 30 L24 47 L18 64 M61 30 L72 47 L78 64" fill="none" stroke={colors.onSurfaceSecondary} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
      {HIGHLIGHTS[group].map(([cx, cy], i) => <Circle key={`${cx}-${cy}-${i}`} cx={cx} cy={cy} r="7" fill={colors.brandPrimary} opacity="0.92" />)}
    </Svg>
  </View>;
}

const useS = makeStyles((c) => ({ frame: { borderRadius: radius.md, backgroundColor: c.surfaceTertiary, alignItems: "center", justifyContent: "center", overflow: "hidden" } }));
