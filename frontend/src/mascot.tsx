import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from "react-native-reanimated";
import { Image } from "react-native";

const MascotImage = Animated.createAnimatedComponent(Image);

export function NushMascot({ size = 150 }: { size?: number }) {
  const bounce = useSharedValue(0);
  bounce.value = withRepeat(withSequence(withTiming(-5, { duration: 850 }), withTiming(0, { duration: 850 })), -1, true);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: bounce.value }, { scale: 1 + Math.abs(bounce.value) / 180 }] }));
  return <MascotImage source={require("../assets/nush-mascot.png")} resizeMode="contain" style={[{ width: size * 1.35, height: size * 1.35 }, style]} />;
}
