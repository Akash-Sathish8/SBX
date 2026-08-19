import { View } from 'react-native'
import Svg, { Circle, Line } from 'react-native-svg'
import { colors } from '@/theme/tokens'

// A ticket perforation: dashed tear line with semicircular notches punched
// out of each edge. SVG because RN's dashed borderStyle is unreliable on
// partial borders. `bg` must match the color behind the card so the notches
// read as cut-outs.
export function StubEdge({ bg = colors.paper }: { bg?: string }) {
  const r = 7
  return (
    <View style={{ height: r * 2, marginVertical: 2, justifyContent: 'center' }}>
      <Svg height={r * 2} width="100%">
        <Line
          x1={r + 4}
          y1={r}
          x2="100%"
          y2={r}
          stroke={colors.line}
          strokeWidth={2}
          strokeDasharray="6 5"
        />
        <Circle cx={0} cy={r} r={r} fill={bg} stroke={colors.ink} strokeWidth={2} />
      </Svg>
      <Svg height={r * 2} width={r * 2} style={{ position: 'absolute', right: -r }}>
        <Circle cx={r} cy={r} r={r} fill={bg} stroke={colors.ink} strokeWidth={2} />
      </Svg>
    </View>
  )
}
