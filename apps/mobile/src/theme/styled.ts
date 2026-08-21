import type { ComponentProps, ComponentType } from 'react';
import { Image as ExpoImage } from 'expo-image';
import { styled } from 'nativewind';

// NativeWind's `globalClassNamePolyfill` only teaches React Native's own
// primitives to read `className`. Third-party components need an explicit
// interop wrapper, so the one we style — expo-image, used across ~15 screens —
// lives here rather than being re-wrapped (and re-created, remounting its
// subtree) at every call site.
//
// `styled()` is typed as `any`, so the wrapper is cast back to the component's
// real props + className; without the cast every expo-image prop in the app
// would silently stop being typechecked.
export const Image = styled(ExpoImage) as ComponentType<ComponentProps<typeof ExpoImage> & { className?: string }>;
