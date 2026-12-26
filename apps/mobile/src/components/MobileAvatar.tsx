import React, { useState, useEffect } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { getServerUrl } from '../storage/authStorage';
import { useTheme } from '../context/ThemeContext';
import { fontFamilies } from '../theme/fonts';
import { resolveImageUrl } from './editor/MobileImageBlock';

export interface GeometricAvatarPreset {
  id: string;
  value: string;
  label: string;
}

export const GEOMETRIC_AVATAR_PRESETS: GeometricAvatarPreset[] = [
  { id: 'orb', value: 'shape:orb', label: 'Orb' },
  { id: 'prism', value: 'shape:prism', label: 'Prism' },
  { id: 'wave', value: 'shape:wave', label: 'Wave' },
  { id: 'hex', value: 'shape:hex', label: 'Hex' },
  { id: 'arch', value: 'shape:arch', label: 'Arch' },
  { id: 'grid', value: 'shape:grid', label: 'Grid' },
  { id: 'ring', value: 'shape:ring', label: 'Ring' },
  { id: 'kite', value: 'shape:kite', label: 'Kite' },
  { id: 'aurora', value: 'shape:aurora', label: 'Aurora' },
  { id: 'cube', value: 'shape:cube', label: 'Cube' },
  { id: 'bloom', value: 'shape:bloom', label: 'Bloom' },
  { id: 'crest', value: 'shape:crest', label: 'Crest' },
];

const SHAPE_IDS = new Set(GEOMETRIC_AVATAR_PRESETS.map((p) => p.id));

export interface MobileAvatarProps {
  avatarUrl?: string | null;
  username?: string | null;
  size?: number;
}

function isImageUrl(value: string): boolean {
  return value.startsWith('http') || value.startsWith('/') || value.startsWith('data:');
}

function getShapeId(value: string): string | null {
  if (!value.startsWith('shape:')) return null;
  const id = value.slice('shape:'.length);
  return SHAPE_IDS.has(id) ? id : null;
}

function renderShapeGeometry(shapeId: string, size: number): React.ReactNode {
  const s = size;
  switch (shapeId) {
    case 'orb':
      return (
        <View style={[styles.fill, { backgroundColor: '#4F46E5' }]}>
          <View
            style={{
              position: 'absolute',
              width: s * 0.56,
              height: s * 0.56,
              borderRadius: s * 0.28,
              backgroundColor: '#38BDF8',
              top: s * 0.22,
              left: s * 0.22,
              opacity: 0.9,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: s * 0.26,
              height: s * 0.26,
              borderRadius: s * 0.13,
              backgroundColor: '#FFFFFF',
              top: s * 0.52,
              left: s * 0.52,
              opacity: 0.35,
            }}
          />
        </View>
      );
    case 'prism':
      return (
        <View style={[styles.fill, { backgroundColor: '#F59E0B' }]}>
          <View
            style={{
              position: 'absolute',
              width: s * 0.58,
              height: s * 0.58,
              backgroundColor: '#FEF3C7',
              transform: [{ rotate: '45deg' }],
              top: s * 0.28,
              left: s * 0.21,
              opacity: 0.9,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: s * 0.5,
              height: s * 0.5,
              backgroundColor: '#EF4444',
              top: s * 0.55,
              left: 0,
              opacity: 0.35,
            }}
          />
        </View>
      );
    case 'wave':
      return (
        <View style={[styles.fill, { backgroundColor: '#0F766E' }]}>
          <View
            style={{
              position: 'absolute',
              width: s * 1.2,
              height: s * 0.55,
              borderRadius: s * 0.3,
              backgroundColor: '#2DD4BF',
              bottom: -s * 0.12,
              left: -s * 0.1,
              opacity: 0.75,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: s * 1.1,
              height: s * 0.38,
              borderRadius: s * 0.25,
              backgroundColor: '#CCFBF1',
              bottom: -s * 0.1,
              right: -s * 0.15,
              opacity: 0.65,
            }}
          />
        </View>
      );
    case 'hex':
      return (
        <View style={[styles.fill, { backgroundColor: '#3B82F6', alignItems: 'center', justifyContent: 'center' }]}>
          <View
            style={{
              width: s * 0.58,
              height: s * 0.58,
              borderRadius: s * 0.14,
              backgroundColor: '#EDE9FE',
              transform: [{ rotate: '30deg' }],
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: s * 0.3,
                height: s * 0.3,
                borderRadius: s * 0.08,
                backgroundColor: '#6366F1',
              }}
            />
          </View>
        </View>
      );
    case 'arch':
      return (
        <View style={[styles.fill, { backgroundColor: '#D97706', alignItems: 'center', justifyContent: 'flex-end' }]}>
          <View
            style={{
              width: s * 0.52,
              height: s * 0.65,
              borderTopLeftRadius: s * 0.26,
              borderTopRightRadius: s * 0.26,
              backgroundColor: '#FEF3C7',
              alignItems: 'center',
              justifyContent: 'flex-end',
            }}
          >
            <View
              style={{
                width: s * 0.24,
                height: s * 0.36,
                borderTopLeftRadius: s * 0.12,
                borderTopRightRadius: s * 0.12,
                backgroundColor: '#92400E',
              }}
            />
          </View>
        </View>
      );
    case 'grid': {
      const tile = s * 0.32;
      const gap = s * 0.08;
      return (
        <View style={[styles.fill, { backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center', gap }]}>
          <View style={{ flexDirection: 'row', gap }}>
            <View style={{ width: tile, height: tile, borderRadius: s * 0.07, backgroundColor: '#38BDF8' }} />
            <View style={{ width: tile, height: tile, borderRadius: s * 0.07, backgroundColor: '#818CF8' }} />
          </View>
          <View style={{ flexDirection: 'row', gap }}>
            <View style={{ width: tile, height: tile, borderRadius: s * 0.07, backgroundColor: '#34D399' }} />
            <View style={{ width: tile, height: tile, borderRadius: s * 0.07, backgroundColor: '#FBBF24' }} />
          </View>
        </View>
      );
    }
    case 'ring':
      return (
        <View style={[styles.fill, { backgroundColor: '#EC4899', alignItems: 'center', justifyContent: 'center' }]}>
          <View
            style={{
              width: s * 0.62,
              height: s * 0.62,
              borderRadius: s * 0.31,
              borderWidth: Math.max(2, s * 0.11),
              borderColor: '#FCE7F3',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: s * 0.2,
                height: s * 0.2,
                borderRadius: s * 0.1,
                backgroundColor: '#FFFFFF',
              }}
            />
          </View>
        </View>
      );
    case 'kite':
      return (
        <View style={[styles.fill, { backgroundColor: '#10B981', alignItems: 'center', justifyContent: 'center' }]}>
          <View
            style={{
              width: s * 0.52,
              height: s * 0.52,
              backgroundColor: '#ECFDF5',
              transform: [{ rotate: '45deg' }],
              overflow: 'hidden',
            }}
          >
            <View
              style={{
                width: '50%',
                height: '100%',
                backgroundColor: '#A7F3D0',
              }}
            />
          </View>
        </View>
      );
    case 'aurora':
      return (
        <View style={[styles.fill, { backgroundColor: '#312E81' }]}>
          <View
            style={{
              position: 'absolute',
              width: s * 1.1,
              height: s * 0.65,
              borderRadius: s * 0.35,
              backgroundColor: '#7C3AED',
              top: s * 0.15,
              left: -s * 0.1,
              opacity: 0.65,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: s * 1.1,
              height: s * 0.45,
              borderRadius: s * 0.25,
              backgroundColor: '#10B981',
              bottom: -s * 0.08,
              right: -s * 0.1,
              opacity: 0.7,
            }}
          />
          <View
            style={{
              position: 'absolute',
              width: s * 0.16,
              height: s * 0.16,
              borderRadius: s * 0.08,
              backgroundColor: '#FDE68A',
              top: s * 0.2,
              right: s * 0.22,
            }}
          />
        </View>
      );
    case 'cube':
      return (
        <View style={[styles.fill, { backgroundColor: '#292524', alignItems: 'center', justifyContent: 'center' }]}>
          <View
            style={{
              width: s * 0.54,
              height: s * 0.54,
              backgroundColor: '#FBBF24',
              borderRadius: s * 0.08,
              overflow: 'hidden',
              flexDirection: 'row',
            }}
          >
            <View style={{ flex: 1, backgroundColor: '#D97706' }} />
            <View style={{ flex: 1, backgroundColor: '#F59E0B' }} />
          </View>
        </View>
      );
    case 'bloom': {
      const petal = s * 0.3;
      return (
        <View style={[styles.fill, { backgroundColor: '#FB7185', alignItems: 'center', justifyContent: 'center' }]}>
          <View style={{ position: 'absolute', width: petal, height: petal, borderRadius: petal / 2, backgroundColor: '#FFF1F2', top: s * 0.18, opacity: 0.85 }} />
          <View style={{ position: 'absolute', width: petal, height: petal, borderRadius: petal / 2, backgroundColor: '#FFF1F2', bottom: s * 0.18, opacity: 0.85 }} />
          <View style={{ position: 'absolute', width: petal, height: petal, borderRadius: petal / 2, backgroundColor: '#FFF1F2', left: s * 0.18, opacity: 0.75 }} />
          <View style={{ position: 'absolute', width: petal, height: petal, borderRadius: petal / 2, backgroundColor: '#FFF1F2', right: s * 0.18, opacity: 0.75 }} />
          <View style={{ width: s * 0.22, height: s * 0.22, borderRadius: s * 0.11, backgroundColor: '#FDE047' }} />
        </View>
      );
    }
    case 'crest':
    default:
      return (
        <View style={[styles.fill, { backgroundColor: '#0EA5E9', alignItems: 'center', justifyContent: 'center' }]}>
          <View
            style={{
              width: s * 0.54,
              height: s * 0.58,
              borderTopLeftRadius: s * 0.08,
              borderTopRightRadius: s * 0.08,
              borderBottomLeftRadius: s * 0.27,
              borderBottomRightRadius: s * 0.27,
              backgroundColor: '#EFF6FF',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <View
              style={{
                width: s * 0.22,
                height: s * 0.22,
                backgroundColor: '#2563EB',
                transform: [{ rotate: '45deg' }],
              }}
            />
          </View>
        </View>
      );
  }
}

/**
 * Pure React Native avatar component supporting 12 `shape:<id>` geometric presets,
 * remote/data image URLs, and uppercase initial fallbacks.
 */
export const MobileAvatar: React.FC<MobileAvatarProps> = ({
  avatarUrl,
  username,
  size = 36,
}) => {
  const { colors } = useTheme();
  const trimmedAvatar = avatarUrl?.trim() || '';
  const shapeId = trimmedAvatar ? getShapeId(trimmedAvatar) : null;
  const isImage = Boolean(trimmedAvatar && isImageUrl(trimmedAvatar));
  const [resolvedUri, setResolvedUri] = useState<string>(() =>
    isImage ? resolveImageUrl(trimmedAvatar) : ''
  );

  useEffect(() => {
    let isMounted = true;
    if (!isImage) {
      setResolvedUri('');
      return () => {
        isMounted = false;
      };
    }
    if (trimmedAvatar.startsWith('/')) {
      getServerUrl()
        .then((serverUrl) => {
          if (isMounted) {
            setResolvedUri(resolveImageUrl(trimmedAvatar, serverUrl));
          }
        })
        .catch(() => {});
    } else {
      setResolvedUri(trimmedAvatar);
    }
    return () => {
      isMounted = false;
    };
  }, [isImage, trimmedAvatar]);

  if (shapeId) {
    return (
      <View
        testID={`mobile-avatar-shape-${shapeId}`}
        accessibilityLabel={username ? `${username} avatar` : `${shapeId} avatar`}
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        {renderShapeGeometry(shapeId, size)}
      </View>
    );
  }

  if (isImage) {
    return (
      <Image
        source={{ uri: resolvedUri || trimmedAvatar }}
        accessibilityLabel={username || 'Avatar'}
        style={{
          width: size,
          height: size,
          borderRadius: size / 2,
        }}
      />
    );
  }

  const initial = (username?.trim().charAt(0) || 'U').toUpperCase();
  return (
    <View
      accessibilityLabel={username ? `${username} avatar` : 'User avatar'}
      style={[
        styles.circle,
        styles.fallbackCircle,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.subtle ?? colors.border,
          borderColor: colors.border,
        },
      ]}
    >
      <Text
        style={[
          styles.fallbackText,
          {
            color: colors.text,
            fontSize: Math.max(11, Math.round(size * 0.44)),
          },
        ]}
      >
        {initial}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  circle: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fill: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  fallbackCircle: {
    borderWidth: 1,
  },
  fallbackText: {
    fontFamily: fontFamilies.sansBold,
  },
});
