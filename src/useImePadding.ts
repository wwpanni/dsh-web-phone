import { useEffect, useRef, useState } from 'react';
import { Keyboard, Platform, useWindowDimensions } from 'react-native';

/**
 * Tracks the soft keyboard so the layout can keep inputs above the IME.
 *
 * On most Android builds `adjustResize` shrinks the window already, so no
 * extra padding is needed. Under edge-to-edge the window is not resized and
 * we pad by the keyboard height ourselves. iOS always overlays the keyboard,
 * so it gets the padding.
 */
export function useImePadding(): {
  keyboardVisible: boolean;
  imePadding: number;
} {
  const { height: windowHeight } = useWindowDimensions();
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const baseHeightRef = useRef(windowHeight);

  useEffect(() => {
    if (keyboardHeight === 0) {
      baseHeightRef.current = windowHeight;
    }
  }, [keyboardHeight, windowHeight]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
    const show = Keyboard.addListener(showEvent, (event) => {
      setKeyboardHeight(event.endCoordinates.height);
    });
    const hide = Keyboard.addListener(hideEvent, () => {
      setKeyboardHeight(0);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const resizedBySystem =
    keyboardHeight > 0 && windowHeight < baseHeightRef.current - 80;
  const imePadding = keyboardHeight > 0 && !resizedBySystem ? keyboardHeight : 0;

  return {
    keyboardVisible: keyboardHeight > 0,
    imePadding,
  };
}
