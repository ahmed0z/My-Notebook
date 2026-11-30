import React, { useRef, useState } from 'react';
import { View, PanResponder, StyleSheet, LayoutChangeEvent } from 'react-native';
import { ColumnsBlockContent, NestedBlock } from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { MobileNestedBlockList } from './MobileNestedBlockList';

export const MOBILE_MIN_COLUMNS_RATIO = 0.25;
export const MOBILE_MAX_COLUMNS_RATIO = 0.75;

export function clampMobileColumnRatio(ratio: unknown): number {
  if (typeof ratio !== 'number' || Number.isNaN(ratio) || !Number.isFinite(ratio)) {
    return 0.5;
  }
  return Math.min(MOBILE_MAX_COLUMNS_RATIO, Math.max(MOBILE_MIN_COLUMNS_RATIO, ratio));
}

export interface MobileColumnsBlockProps {
  content: ColumnsBlockContent;
  onChange: (updated: ColumnsBlockContent) => void;
  onOpenNote?: (targetTitleOrId: string) => void;
}

export const MobileColumnsBlock: React.FC<MobileColumnsBlockProps> = ({
  content,
  onChange,
  onOpenNote,
}) => {
  const { colors } = useTheme();

  const safeContent: ColumnsBlockContent = {
    leftRatio: clampMobileColumnRatio(content?.leftRatio),
    left: Array.isArray(content?.left) ? content.left : [],
    right: Array.isArray(content?.right) ? content.right : [],
  };

  const [dragRatio, setDragRatio] = useState<number | null>(null);
  const containerWidthRef = useRef<number>(0);
  const startRatioRef = useRef<number>(safeContent.leftRatio);
  const dragRatioRef = useRef<number | null>(null);
  const safeContentRef = useRef<ColumnsBlockContent>(safeContent);
  safeContentRef.current = safeContent;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const finishResize = () => {
    const finalRatio = dragRatioRef.current;
    dragRatioRef.current = null;
    setDragRatio(null);
    if (finalRatio !== null) {
      onChangeRef.current({
        ...safeContentRef.current,
        leftRatio: clampMobileColumnRatio(finalRatio),
      });
    }
  };

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        const current = safeContentRef.current.leftRatio;
        startRatioRef.current = current;
        dragRatioRef.current = current;
        setDragRatio(current);
      },
      onPanResponderMove: (_evt: unknown, gestureState: { dx: number }) => {
        const width = containerWidthRef.current;
        if (width <= 0) return;
        const raw = startRatioRef.current + gestureState.dx / width;
        const clamped = Math.round(clampMobileColumnRatio(raw) * 1000) / 1000;
        dragRatioRef.current = clamped;
        setDragRatio(clamped);
      },
      onPanResponderRelease: finishResize,
      onPanResponderTerminate: finishResize,
    })
  ).current;

  const handleLayout = (event: LayoutChangeEvent) => {
    const width = event.nativeEvent.layout.width;
    if (width > 0) {
      containerWidthRef.current = width;
    }
  };

  const handleLeftChange = (left: NestedBlock[]) => {
    onChange({ ...safeContent, left });
  };

  const handleRightChange = (right: NestedBlock[]) => {
    onChange({ ...safeContent, right });
  };

  const activeRatio = dragRatio ?? safeContent.leftRatio;

  return (
    <View
      testID="columns-container"
      onLayout={handleLayout}
      style={styles.container}
    >
      <View
        testID="columns-left-pane"
        style={[styles.pane, { flex: activeRatio }]}
      >
        <MobileNestedBlockList
          blocks={safeContent.left}
          onChange={handleLeftChange}
          depth={1}
          onOpenNote={onOpenNote}
          emptyPlaceholder="Left column"
        />
      </View>

      <View
        {...panResponder.panHandlers}
        accessibilityLabel="Resize columns"
        accessibilityRole="adjustable"
        style={styles.barrier}
      >
        <View
          style={[
            styles.barrierHandle,
            { backgroundColor: dragRatio !== null ? colors.accent : colors.border },
          ]}
        />
      </View>

      <View
        testID="columns-right-pane"
        style={[styles.pane, { flex: Math.round((1 - activeRatio) * 1000) / 1000 }]}
      >
        <MobileNestedBlockList
          blocks={safeContent.right}
          onChange={handleRightChange}
          depth={1}
          onOpenNote={onOpenNote}
          emptyPlaceholder="Right column"
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'stretch',
    width: '100%',
  },
  pane: {
    minWidth: 0,
    paddingHorizontal: 4,
  },
  barrier: {
    width: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  barrierHandle: {
    width: 3,
    flex: 1,
    minHeight: 28,
    borderRadius: 2,
  },
});
