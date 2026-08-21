import { View } from 'react-native';
import { Tabs } from 'expo-router';
import { Compass, ClipboardList, Landmark, UserRound } from 'lucide-react-native';
import { cn } from '@/lib/cn';
import { colors, font } from '@/theme/tokens';

function TabIcon({ Icon, focused }: { Icon: typeof Compass; focused: boolean }) {
  return (
    <View className={cn('rounded-full px-3.5 py-[3px]', focused ? 'border-2 border-ink bg-brand' : 'bg-transparent')}>
      <Icon size={21} color={focused ? colors.ink : colors.muted} strokeWidth={2.4} />
    </View>
  );
}

// The Tabs screenOptions below are navigation CONFIG — react-navigation takes
// the tab bar and label styling as option objects, not classes.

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
  );
}
