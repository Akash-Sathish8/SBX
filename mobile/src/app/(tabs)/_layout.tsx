import { View } from 'react-native'
import { Tabs } from 'expo-router'
import { Compass, ClipboardList, Landmark, UserRound } from 'lucide-react-native'
import { colors, font } from '@/theme/tokens'

function TabIcon({
  Icon,
  focused,
}: {
  Icon: typeof Compass
  focused: boolean
}) {
  return (
    <View
      style={{
        paddingHorizontal: 14,
        paddingVertical: 3,
        borderRadius: 50,
        backgroundColor: focused ? colors.brand : 'transparent',
        borderWidth: focused ? 2 : 0,
        borderColor: colors.ink,
      }}
    >
      <Icon size={21} color={focused ? colors.ink : colors.muted} strokeWidth={2.4} />
    </View>
  )
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: colors.cream,
          borderTopWidth: 2,
          borderTopColor: colors.ink,
          height: 84,
          paddingTop: 6,
        },
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: {
          fontFamily: font.display,
          fontSize: 10,
          letterSpacing: 1,
          textTransform: 'uppercase',
          marginTop: 2,
        },
        sceneStyle: { backgroundColor: colors.paper },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'EXPLORE',
          tabBarIcon: ({ focused }) => <TabIcon Icon={Compass} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="rank"
        options={{
          title: 'LOG',
          tabBarIcon: ({ focused }) => <TabIcon Icon={ClipboardList} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="stadiums"
        options={{
          title: 'STADIUMS',
          tabBarIcon: ({ focused }) => <TabIcon Icon={Landmark} focused={focused} />,
        }}
      />
      <Tabs.Screen
        name="you"
        options={{
          title: 'YOU',
          tabBarIcon: ({ focused }) => <TabIcon Icon={UserRound} focused={focused} />,
        }}
      />
    </Tabs>
  )
}
