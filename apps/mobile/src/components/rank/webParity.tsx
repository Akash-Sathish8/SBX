import { TextInput, View } from 'react-native';
import { Search } from 'lucide-react-native';
import { colors } from '@/theme/tokens';

// Shared pixel-parity pieces of the web /rank add flow (rank.tsx class
// constants), one place so the pickers stay in lockstep with the web. These
// are now the web's own class strings rather than transcriptions of them:
//   card shadow      shadow-[4px_4px_0_0_#222222]
//   card hover/press -translate-x-px -translate-y-px + shadow-[6px_6px_0_0_#f7df02]
//   .rk-step         13px bold uppercase tracking-[.4px] muted
//   .rk-loading      16px semibold muted, py-[34px]
//   .rk-empty        15px semibold muted, py-[18px]
//   search Label     rounded-md border-[3px] border-ink-soft bg-white
//                    px-[14px] py-[9px] shadow-[4px_4px_0_0_#222222]

export const CARD_SHADOW = 'shadow-[4px_4px_0_0_#222222]';
export const CARD_SHADOW_LIFT = '-translate-x-px -translate-y-px shadow-[6px_6px_0_0_#f7df02]';

export const STEP_TEXT = 'font-body-bold text-[13px] uppercase tracking-[.4px] text-muted';
export const LOADING_TEXT = 'font-body-semi text-[16px] text-muted px-0.5 py-[34px]';
export const EMPTY_TEXT = 'font-body-semi text-[15px] text-muted px-0.5 py-[18px]';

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
      className={`flex-row items-center gap-[9px] rounded-[6px] border-[3px] border-ink-soft bg-white px-3.5 py-[9px] ${CARD_SHADOW}`}
    >
      {/* lucide icons render an <Svg>, which takes props rather than classes. */}
      <Search size={16} color={colors.inkSoft} strokeWidth={2.5} opacity={0.7} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#9a9a9a"
        autoCorrect={false}
        className="flex-1 py-0 font-body-semi text-[16px] text-ink-soft"
      />
    </View>
  );
}
