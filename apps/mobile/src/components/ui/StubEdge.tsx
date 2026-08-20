import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line } from 'react-native-svg';
import { colors } from '@/theme/tokens';

const R = 7;

// react-native-svg components are not NativeWind interop targets, so the
// overhang that pulls the right notch off the card edge stays in a StyleSheet.
const styles = StyleSheet.create({ rightNotch: { position: 'absolute', right: -R } });

// A ticket perforation: dashed tear line with semicircular notches punched
// out of each edge. SVG because RN's dashed borderStyle is unreliable on
// partial borders. `bg` must match the color behind the card so the notches
// read as cut-outs.
export function StubEdge({ bg = colors.paper }: { bg?: string }) {
  return (
    <View className="my-0.5 h-3.5 justify-center">
      <Svg height={R * 2} width="100%">
        <Line x1={R + 4} y1={R} x2="100%" y2={R} stroke={colors.line} strokeWidth={2} strokeDasharray="6 5" />
        <Circle cx={0} cy={R} r={R} fill={bg} stroke={colors.ink} strokeWidth={2} />
      </Svg>
      <Svg height={R * 2} width={R * 2} style={styles.rightNotch}>
        <Circle cx={R} cy={R} r={R} fill={bg} stroke={colors.ink} strokeWidth={2} />
      </Svg>
    </View>
  );
}
