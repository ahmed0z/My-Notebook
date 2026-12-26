import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  Image,
  StyleSheet,
} from 'react-native';
import {
  MobileFocusableTextInput as TextInput,
  MobileFocusableTouchable as TouchableOpacity,
} from '../MobileFocusable';
import { ANCHOR_RADII, ImageBlockContent, resolveNotePalette } from '@notebook/shared';
import { getServerUrl } from '../../storage/authStorage';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';

export interface MobileImageBlockProps {
  content: ImageBlockContent;
  onChange: (updated: ImageBlockContent) => void;
  onDelete?: () => void;
}

export function resolveImageUrl(url: string, serverUrl?: string): string {
  if (!url) return '';
  if (url.startsWith('/')) {
    const base = (serverUrl || '').replace(/\/+$/, '');
    return base ? `${base}${url}` : url;
  }
  return url;
}

export const MobileImageBlock: React.FC<MobileImageBlockProps> = ({
  content,
  onChange,
  onDelete,
}) => {
  const { url = '', caption = '' } = content || {};
  const [urlInput, setUrlInput] = useState('');
  const [resolvedUrl, setResolvedUrl] = useState<string>(() => resolveImageUrl(url));
  const { colors, isDark } = useTheme();
  const subtleBg = colors.subtle ?? colors.inputBg;
  const dangerColor = colors.danger ?? '#c0392b';
  const primaryButtonBg = colors.inverse ?? colors.buttonBg;
  const primaryButtonText = colors.onInverse ?? colors.buttonText;

  useEffect(() => {
    let isMounted = true;
    if (url.startsWith('/')) {
      getServerUrl().then((serverUrl) => {
        if (isMounted) {
          setResolvedUrl(resolveImageUrl(url, serverUrl));
        }
      });
    } else {
      setResolvedUrl(url);
    }
    return () => {
      isMounted = false;
    };
  }, [url]);

  const handleSetUrl = () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    onChange({
      ...(content || {}),
      url: trimmed,
    });
    setUrlInput('');
  };

  const handleClear = () => {
    onChange({
      ...(content || {}),
      url: '',
    });
  };

  // Empty state: prompt for URL
  if (!url) {
    return (
      <View style={styles.container}>
        <View style={[styles.emptyCard, { backgroundColor: colors.inputBg, borderColor: colors.border }]}>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Add Image</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>Enter an image URL to embed:</Text>

          <View style={styles.inputRow}>
            <TextInput
              style={[styles.input, { backgroundColor: colors.surface, borderColor: colors.border, color: colors.text }]}
              placeholder="Paste image URL (http://...)"
              accessibilityLabel="Image URL"
              placeholderTextColor={colors.textMuted}
              value={urlInput}
              onChangeText={setUrlInput}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: primaryButtonBg }, !urlInput.trim() && styles.disabledBtn]}
              disabled={!urlInput.trim()}
              onPress={handleSetUrl}
              accessibilityLabel="Add image"
            >
              <Text style={[styles.addBtnText, { color: primaryButtonText }]}>Add</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // Loaded state: display image, caption, and actions
  return (
    <View style={styles.container}>
      <View style={[styles.imageCard, { backgroundColor: subtleBg, borderColor: colors.border }]}>
        <Image
          source={{ uri: resolvedUrl || url }}
          style={[styles.image, { backgroundColor: colors.surface }]}
          resizeMode="contain"
          accessibilityLabel={caption || 'Note image'}
        />

        <TextInput
          style={[styles.captionInput, { color: colors.textSecondary, borderBottomColor: colors.divider ?? colors.border }]}
          placeholder="Add caption..."
          accessibilityLabel="Image caption"
          placeholderTextColor={colors.textMuted}
          value={caption}
          onChangeText={(newCaption) => onChange({ ...(content || {}), caption: newCaption })}
        />

        <View style={styles.actionRow}>
          <TouchableOpacity
            onPress={handleClear}
            style={[styles.actionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            accessibilityLabel="Replace image"
          >
            <Text style={[styles.actionBtnText, { color: colors.textSecondary }]}>Replace</Text>
          </TouchableOpacity>
          {onDelete && (
            <TouchableOpacity
              onPress={onDelete}
              style={[
                styles.actionBtn,
                {
                  backgroundColor: resolveNotePalette('red', isDark).bg,
                  borderColor: dangerColor,
                },
              ]}
              accessibilityLabel="Remove image"
            >
              <Text style={[styles.actionBtnText, { color: dangerColor }]}>Remove</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 6,
    width: '100%',
  },
  emptyCard: {
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: ANCHOR_RADII.lg,
    padding: 14,
    alignItems: 'center',
  },
  emptyTitle: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 14,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    marginBottom: 10,
  },
  inputRow: {
    flexDirection: 'row',
    width: '100%',
    gap: 8,
  },
  input: {
    fontFamily: fontFamilies.sans,
    flex: 1,
    borderWidth: 1,
    borderRadius: ANCHOR_RADII.sm,
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontSize: 13,
  },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: ANCHOR_RADII.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabledBtn: {
    opacity: 0.4,
  },
  addBtnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 12,
  },
  imageCard: {
    borderRadius: ANCHOR_RADII.lg,
    overflow: 'hidden',
    borderWidth: 1,
    paddingBottom: 8,
  },
  image: {
    width: '100%',
    height: 220,
  },
  captionInput: {
    fontFamily: fontFamilies.sans,
    fontSize: 13,
    textAlign: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderBottomWidth: 1,
  },
  actionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 6,
  },
  actionBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: ANCHOR_RADII.xs,
    borderWidth: 1,
  },
  actionBtnText: {
    fontFamily: fontFamilies.sansMedium,
    fontSize: 11,
  },
});
