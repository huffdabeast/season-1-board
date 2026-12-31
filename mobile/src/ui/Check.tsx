import { View } from "react-native";
import Svg, { Path } from "react-native-svg";

import { colors } from "./theme";

export function Check({ on, color = colors.go }: { on: boolean; color?: string }) {
  return (
    <View
      style={{
        width: 19,
        height: 19,
        borderWidth: 1.5,
        borderColor: on ? color : colors.mute,
        backgroundColor: on ? color : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {on ? (
        <Svg width={12} height={12} viewBox="0 0 12 12">
          <Path d="M2 6.2 L4.6 9 L10 3" fill="none" stroke={colors.bg} strokeWidth={2} />
        </Svg>
      ) : null}
    </View>
  );
}
