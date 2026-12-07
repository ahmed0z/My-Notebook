import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  TextInputProps,
  TouchableOpacity,
  TouchableOpacityProps,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';

const focusedControl = {
  borderWidth: 3,
  elevation: 3,
  shadowColor: '#000',
  shadowOffset: { width: 0, height: 1 },
  shadowOpacity: 0.18,
  shadowRadius: 3,
};

export const MobileFocusableTouchable: React.FC<TouchableOpacityProps> = ({
  onFocus,
  onBlur,
  style,
  ...props
}) => {
  const [focused, setFocused] = useState(false);
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        style,
        focused && [
          styles.focusedControl,
          { borderColor: colors.accent },
        ],
      ]}
    />
  );
};

export const MobileFocusableTextInput: React.FC<TextInputProps> = ({
  onFocus,
  onBlur,
  style,
  ...props
}) => {
  const [focused, setFocused] = useState(false);
  const { colors } = useTheme();

  return (
    <TextInput
      {...props}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        style,
        focused && [
          styles.focusedControl,
          { borderColor: colors.accent },
        ],
      ]}
    />
  );
};

const styles = StyleSheet.create({
  focusedControl: {
    ...focusedControl,
  },
});
