import { TextInput, View, type TextStyle, type ViewStyle } from 'react-native';
import { Search } from 'lucide-react-native';
import { colors, font } from '@/theme/tokens';

// Shared pixel-parity pieces of the web /rank add flow (rank.tsx class
// constants), one place so the pickers stay in lockstep with the web:
//   card shadow      shadow-[4px_4px_0_0_#222222]
//   card hover/press -translate-x-px -translate-y-px + shadow-[6px_6px_0_0_#f7df02]
//   .rk-step         13px bold uppercase tracking-[.4px] muted
//   .rk-loading      16px semibold muted, py-[34px]
//   .rk-empty        15px semibold muted, py-[18px]
//   search Label     rounded-md border-[3px] border-ink-soft bg-white
//                    px-[14px] py-[9px] shadow-[4px_4px_0_0_#222222]

export const cardShadow: ViewStyle = { boxShadow: '4px 4px 0 0 #222222' };
export const cardShadowLift: ViewStyle = {
  boxShadow: '6px 6px 0 0 #f7df02',
  transform: [{ translateX: -1 }, { translateY: -1 }],
};

export const stepText: TextStyle = {
  fontFamily: font.sansBold,
  fontSize: 13,
  letterSpacing: 0.4,
  textTransform: 'uppercase',
  color: colors.muted,
};

export const loadingText: TextStyle = {
  fontFamily: font.sansSemi,
  fontSize: 16,
  color: colors.muted,
  paddingVertical: 34,
  paddingHorizontal: 2,
};

export const emptyText: TextStyle = {
  fontFamily: font.sansSemi,
  fontSize: 15,
  color: colors.muted,
  paddingVertical: 18,
  paddingHorizontal: 2,
};

export function SearchBox({
  value,
  onChangeText,
  placeholder,
}: {
  value: string;
  onChangeText: (s: string) => void;
  placeholder: string;
}) {
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 9,
        backgroundColor: '#fff',
        borderWidth: 3,
        borderColor: colors.inkSoft,
        borderRadius: 6,
        paddingHorizontal: 14,
        paddingVertical: 9,
        ...cardShadow,
      }}
    >
      <Search size={16} color={colors.inkSoft} strokeWidth={2.5} style={{ opacity: 0.7 }} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9a9a9a"
        autoCorrect={false}
        style={{
          flex: 1,
          paddingVertical: 0,
          fontFamily: font.sansSemi,
          fontSize: 16,
          color: colors.inkSoft,
        }}
      />
    </View>
  );
}
