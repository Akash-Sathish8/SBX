import { useCallback, type RefObject } from 'react';
import { Keyboard, type TextInput } from 'react-native';
import { useFocusEffect } from 'expo-router';

/**
 * Drop the keyboard when a screen loses focus.
 *
 * The tab screens set `keyboardShouldPersistTaps="handled"` so a result can be
 * tapped without first dismissing the keyboard — which also means you navigate
 * away with the input still focused. Nothing put it back down, so returning to
 * the tab brought the keyboard with it, covering the bottom tab bar.
 *
 * Pass the input's ref: dismissing alone isn't enough, because a still-focused
 * TextInput re-raises the keyboard when the screen mounts again.
 */
export function useDismissKeyboardOnBlur(ref?: RefObject<TextInput | null>): void {
  useFocusEffect(
    useCallback(() => {
      return () => {
        ref?.current?.blur();
        Keyboard.dismiss();
      };
    }, [ref])
  );
}
