import React from 'react';
import { View, Text, ScrollView, StyleSheet } from 'react-native';
import {
  MobileFocusableTextInput as TextInput,
  MobileFocusableTouchable as TouchableOpacity,
} from '../MobileFocusable';
import {
  ANCHOR_RADII,
  StyleRun,
  TableBlockContent,
  resolveBgColorHex,
  splitTextByRuns,
} from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { fontFamilies } from '../../theme/fonts';
import {
  mapInlineStyleToTextStyle,
  remapMobileTableOnAddCol,
  remapMobileTableOnAddRow,
  remapMobileTableOnDeleteCol,
  remapMobileTableOnDeleteRow,
  updateMobileTableCellBg,
  updateMobileTableCellRuns,
  useMobileRichTextTarget,
  useSafeEffect,
  useSafeId,
  useSafeRef,
  useSafeState,
} from './formattingUtils';

interface MobileTableBlockProps {
  content: TableBlockContent;
  onChange: (updated: TableBlockContent) => void;
}

interface TableCellCoord {
  row: number;
  col: number;
}

const TABLE_BASE_FONT_SIZE = 12;

function renderFormattedTableSpans(
  text: string,
  runs: StyleRun[] | undefined,
  isDark: boolean,
) {
  return splitTextByRuns(text, runs).map((seg) => (
    <Text
      key={`${seg.start}-${seg.end}`}
      style={mapInlineStyleToTextStyle(seg.style, TABLE_BASE_FONT_SIZE, isDark)}
    >
      {seg.text}
    </Text>
  ));
}

export const MobileTableBlock: React.FC<MobileTableBlockProps> = ({ content, onChange }) => {
  const { isDark, colors } = useTheme();
  const headerBg = colors.subtle ?? colors.inputBg;
  const columns = content?.columns?.length ? content.columns : ['Col 1', 'Col 2'];
  const rows = content?.rows?.length
    ? content.rows
    : [new Array(Math.max(1, columns.length)).fill('')];

  const [editingCell, setEditingCell] = useSafeState<TableCellCoord | null>(null);
  const editingCellRef = useSafeRef<TableCellCoord | null>(null);
  const contentRef = useSafeRef(content);
  contentRef.current = content;
  const onChangeRef = useSafeRef(onChange);
  onChangeRef.current = onChange;

  const isCellValid =
    editingCell !== null &&
    editingCell.col >= 0 &&
    editingCell.col < columns.length &&
    editingCell.row >= -1 &&
    editingCell.row < rows.length;

  const validEditingCell = isCellValid ? editingCell : null;
  if (editingCell !== null && !isCellValid) {
    editingCellRef.current = null;
  }

  const activeText = validEditingCell
    ? validEditingCell.row === -1
      ? (columns[validEditingCell.col] ?? '')
      : (rows[validEditingCell.row]?.[validEditingCell.col] ?? '')
    : '';

  const activeRuns = validEditingCell
    ? validEditingCell.row === -1
      ? content?.columnRuns?.[validEditingCell.col]
      : content?.cellRuns?.[validEditingCell.row]?.[validEditingCell.col]
    : undefined;

  const activeCellBg = validEditingCell
    ? content?.cellBackgrounds?.[`${validEditingCell.row},${validEditingCell.col}`]
    : undefined;

  const targetId = useSafeId('mobile-table');
  const richText = useMobileRichTextTarget({
    targetId,
    fieldKey: validEditingCell ? `${validEditingCell.row},${validEditingCell.col}` : 'none',
    text: activeText,
    runs: activeRuns,
    isCellTarget: true,
    cellBg: activeCellBg,
    onTextAndRunsChange: (nextText, nextRuns) => {
      const cell = editingCellRef.current;
      if (!cell) return;
      const latest = contentRef.current;
      const latestCols = latest?.columns?.length ? [...latest.columns] : ['Col 1', 'Col 2'];
      const latestRows = latest?.rows?.length
        ? latest.rows.map((r) => [...r])
        : [new Array(latestCols.length).fill('')];

      if (cell.col < 0 || cell.col >= latestCols.length || cell.row < -1 || cell.row >= latestRows.length) {
        return;
      }

      let nextContent: TableBlockContent = {
        ...latest,
        columns: latestCols,
        rows: latestRows,
      };
      if (cell.row === -1) {
        latestCols[cell.col] = nextText;
        nextContent = { ...nextContent, columns: latestCols };
      } else {
        latestRows[cell.row][cell.col] = nextText;
        nextContent = { ...nextContent, rows: latestRows };
      }

      nextContent = updateMobileTableCellRuns(nextContent, cell.row, cell.col, nextRuns);
      contentRef.current = nextContent;
      onChangeRef.current(nextContent);
    },
    onApplyCellBg: (bg) => {
      const cell = editingCellRef.current;
      if (!cell) return;
      const nextContent = updateMobileTableCellBg(contentRef.current, cell.row, cell.col, bg);
      contentRef.current = nextContent;
      onChangeRef.current(nextContent);
    },
    onClearCellFormatting: (nextRuns) => {
      const cell = editingCellRef.current;
      if (!cell) return;
      const withoutBg = updateMobileTableCellBg(contentRef.current, cell.row, cell.col, 'none');
      const nextContent = updateMobileTableCellRuns(withoutBg, cell.row, cell.col, nextRuns);
      contentRef.current = nextContent;
      onChangeRef.current(nextContent);
    },
  });

  useSafeEffect(() => {
    if (editingCell !== null && !isCellValid) {
      editingCellRef.current = null;
      setEditingCell(null);
      richText.handleBlur();
    }
  }, [editingCell, isCellValid, richText.handleBlur]);

  const startEditingCell = (row: number, col: number) => {
    const cellText = row === -1 ? (columns[col] ?? '') : (rows[row]?.[col] ?? '');
    const coord = { row, col };
    editingCellRef.current = coord;
    setEditingCell(coord);
    richText.activateField(cellText.length);
  };

  const handleCellBlur = (row: number, col: number) => {
    if (editingCellRef.current?.row === row && editingCellRef.current?.col === col) {
      editingCellRef.current = null;
      setEditingCell(null);
      richText.handleBlur();
    }
  };

  const addColumn = () => {
    const updated = remapMobileTableOnAddCol(contentRef.current);
    contentRef.current = updated;
    onChangeRef.current(updated);
  };

  const addRow = () => {
    const updated = remapMobileTableOnAddRow(contentRef.current);
    contentRef.current = updated;
    onChangeRef.current(updated);
  };

  const deleteColumn = (colIndex: number) => {
    if (columns.length <= 1) return;
    if (editingCellRef.current) {
      if (editingCellRef.current.col === colIndex) {
        editingCellRef.current = null;
        setEditingCell(null);
        richText.handleBlur();
      } else if (editingCellRef.current.col > colIndex) {
        const shifted = {
          row: editingCellRef.current.row,
          col: editingCellRef.current.col - 1,
        };
        editingCellRef.current = shifted;
        setEditingCell(shifted);
      }
    }
    const updated = remapMobileTableOnDeleteCol(contentRef.current, colIndex);
    contentRef.current = updated;
    onChangeRef.current(updated);
  };

  const deleteRow = (rowIndex: number) => {
    if (rows.length <= 1) return;
    if (editingCellRef.current && editingCellRef.current.row >= 0) {
      if (editingCellRef.current.row === rowIndex) {
        editingCellRef.current = null;
        setEditingCell(null);
        richText.handleBlur();
      } else if (editingCellRef.current.row > rowIndex) {
        const shifted = {
          row: editingCellRef.current.row - 1,
          col: editingCellRef.current.col,
        };
        editingCellRef.current = shifted;
        setEditingCell(shifted);
      }
    }
    const updated = remapMobileTableOnDeleteRow(contentRef.current, rowIndex);
    contentRef.current = updated;
    onChangeRef.current(updated);
  };

  return (
    <View style={styles.container}>
      <ScrollView horizontal showsHorizontalScrollIndicator>
        <View style={[styles.table, { borderColor: colors.border, backgroundColor: colors.surface }]}>
          {/* Header */}
          <View style={[styles.headerRow, { backgroundColor: headerBg, borderBottomColor: colors.border }]}>
            {columns.map((col, ci) => {
              const isEditing = validEditingCell?.row === -1 && validEditingCell?.col === ci;
              const headerBgHex = resolveBgColorHex(
                content?.cellBackgrounds?.[`-1,${ci}`],
                isDark,
              );

              return (
                <View
                  key={ci}
                  testID={`mobile-table-header-cell-${ci}`}
                  style={[
                    styles.headerCell,
                    { borderRightColor: colors.border },
                    headerBgHex ? { backgroundColor: headerBgHex } : null,
                  ]}
                >
                  {isEditing ? (
                    <TextInput
                      autoFocus
                      style={[styles.headerInput, { color: colors.text }]}
                      value={col}
                      placeholder={`Col ${ci + 1}`}
                      placeholderTextColor={colors.textMuted}
                      onFocus={richText.handleFocus}
                      onBlur={() => handleCellBlur(-1, ci)}
                      onSelectionChange={(e: { nativeEvent?: { selection?: { start: number; end: number } } }) => {
                        if (e?.nativeEvent?.selection) {
                          richText.handleSelectionChange(e.nativeEvent.selection);
                        }
                      }}
                      onChangeText={richText.handleChangeText}
                    />
                  ) : (
                    <TouchableOpacity
                      testID={`mobile-table-header-touch-${ci}`}
                      activeOpacity={0.8}
                      onPress={() => startEditingCell(-1, ci)}
                      style={styles.headerCellTouch}
                    >
                      {col.length === 0 ? (
                        <Text style={[styles.headerText, { color: colors.textMuted }]}>
                          {`Col ${ci + 1}`}
                        </Text>
                      ) : (
                        <Text style={[styles.headerText, { color: colors.text }]}>
                          {renderFormattedTableSpans(col, content?.columnRuns?.[ci], isDark)}
                        </Text>
                      )}
                    </TouchableOpacity>
                  )}

                  {columns.length > 1 && (
                    <TouchableOpacity
                      onPress={() => deleteColumn(ci)}
                      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      style={styles.deleteColBtn}
                      accessibilityLabel={`Delete column ${col || ci + 1}`}
                    >
                      <Text style={[styles.deleteBtnText, { color: colors.textMuted }]}>×</Text>
                    </TouchableOpacity>
                  )}
                </View>
              );
            })}
            <TouchableOpacity
              onPress={addColumn}
              style={[styles.addColBtn, { borderRightColor: colors.border }]}
              accessibilityLabel="Add column"
            >
              <Text style={[styles.btnText, { color: colors.textMuted }]}>+ Col</Text>
            </TouchableOpacity>
            <View style={styles.actionColHeader} />
          </View>

          {/* Rows */}
          {rows.map((row, ri) => (
            <View key={ri} style={[styles.row, { borderBottomColor: colors.border }]}>
              {row.map((cell, ci) => {
                const isEditing = validEditingCell?.row === ri && validEditingCell?.col === ci;
                const cellBgHex = resolveBgColorHex(
                  content?.cellBackgrounds?.[`${ri},${ci}`],
                  isDark,
                );

                return (
                  <View
                    key={ci}
                    testID={`mobile-table-cell-${ri}-${ci}`}
                    style={[
                      styles.cell,
                      { borderRightColor: colors.border },
                      cellBgHex ? { backgroundColor: cellBgHex } : null,
                    ]}
                  >
                    {isEditing ? (
                      <TextInput
                        autoFocus
                        style={[styles.cellInput, { color: colors.text }]}
                        value={cell}
                        placeholder="Empty"
                        placeholderTextColor={colors.textMuted}
                        onFocus={richText.handleFocus}
                        onBlur={() => handleCellBlur(ri, ci)}
                        onSelectionChange={(e: { nativeEvent?: { selection?: { start: number; end: number } } }) => {
                          if (e?.nativeEvent?.selection) {
                            richText.handleSelectionChange(e.nativeEvent.selection);
                          }
                        }}
                        onChangeText={richText.handleChangeText}
                      />
                    ) : (
                      <TouchableOpacity
                        testID={`mobile-table-cell-touch-${ri}-${ci}`}
                        activeOpacity={0.8}
                        onPress={() => startEditingCell(ri, ci)}
                        style={styles.cellTouch}
                      >
                        {cell.length === 0 ? (
                          <Text style={[styles.cellText, { color: colors.textMuted }]}>Empty</Text>
                        ) : (
                          <Text style={[styles.cellText, { color: colors.text }]}>
                            {renderFormattedTableSpans(cell, content?.cellRuns?.[ri]?.[ci], isDark)}
                          </Text>
                        )}
                      </TouchableOpacity>
                    )}
                  </View>
                );
              })}
              <View style={[styles.addColSpacer, { borderRightColor: colors.border }]} />
              <View style={styles.deleteRowCell}>
                {rows.length > 1 && (
                  <TouchableOpacity
                    onPress={() => deleteRow(ri)}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={styles.deleteRowBtn}
                    accessibilityLabel={`Delete row ${ri + 1}`}
                  >
                    <Text style={[styles.deleteBtnText, { color: colors.textMuted }]}>×</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Action buttons below table */}
      <View style={styles.bottomActions}>
        <TouchableOpacity
          onPress={addRow}
          style={[styles.actionBtn, { borderColor: colors.border }]}
          accessibilityLabel="Add row"
        >
          <Text style={[styles.btnText, { color: colors.textMuted }]}>+ Add Row</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginVertical: 6,
  },
  table: {
    borderWidth: 1,
    borderRadius: ANCHOR_RADII.sm,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    alignItems: 'stretch',
  },
  row: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    alignItems: 'stretch',
  },
  headerCell: {
    width: 110,
    borderRightWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  headerCellTouch: {
    flex: 1,
    padding: 2,
    justifyContent: 'center',
  },
  headerText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 12,
  },
  cell: {
    width: 110,
    borderRightWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 4,
    justifyContent: 'center',
  },
  cellTouch: {
    width: '100%',
    padding: 2,
    justifyContent: 'center',
  },
  cellText: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
  },
  headerInput: {
    fontFamily: fontFamilies.sansSemiBold,
    flex: 1,
    fontSize: 12,
    padding: 2,
  },
  cellInput: {
    fontFamily: fontFamilies.sans,
    fontSize: 12,
    padding: 2,
  },
  deleteColBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  deleteRowCell: {
    width: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  deleteRowBtn: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  deleteBtnText: {
    fontFamily: fontFamilies.sansBold,
    fontSize: 15,
    lineHeight: 16,
  },
  addColBtn: {
    width: 50,
    borderRightWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  addColSpacer: {
    width: 50,
    borderRightWidth: 1,
  },
  actionColHeader: {
    width: 32,
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  actionBtn: {
    borderWidth: 1,
    borderRadius: ANCHOR_RADII.xs,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  btnText: {
    fontFamily: fontFamilies.sansSemiBold,
    fontSize: 12,
  },
});
