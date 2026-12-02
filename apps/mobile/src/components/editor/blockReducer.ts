import { BlockDto, BlockContent } from '@notebook/shared';

export type BlockAction =
  | { type: 'SET_BLOCKS'; payload: BlockDto[] }
  | { type: 'ADD_BLOCK'; payload: BlockDto }
  | { type: 'UPDATE_BLOCK_CONTENT'; payload: { id: string; content: BlockContent } }
  | { type: 'DELETE_BLOCK'; payload: string }
  | { type: 'REORDER_BLOCKS'; payload: { fromIndex: number; toIndex: number } }
  | { type: 'REMAP_BLOCK_ID'; payload: { oldId: string; newId: string } };

/**
 * Ensures `content` and `contentJson` stay synchronized on blocks loaded or restored into state.
 */
export function syncBlockContentFields(block: BlockDto): BlockDto {
  const rawJson = (block as unknown as { contentJson?: unknown }).contentJson;
  let parsedContent = block.content;

  if (!parsedContent || typeof parsedContent !== 'object' || Array.isArray(parsedContent)) {
    if (typeof rawJson === 'string' && rawJson.trim().length > 0) {
      try {
        const parsed: unknown = JSON.parse(rawJson);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          parsedContent = parsed as BlockContent;
        }
      } catch {
        // Ignore malformed JSON and fall back to existing content
      }
    }
  }

  const normalizedContent =
    parsedContent && typeof parsedContent === 'object' && !Array.isArray(parsedContent)
      ? parsedContent
      : ({} as BlockContent);

  return {
    ...block,
    content: normalizedContent,
    contentJson: JSON.stringify(normalizedContent),
  } as BlockDto;
}

export function reorderBlocks(blocks: BlockDto[], fromIndex: number, toIndex: number): BlockDto[] {
  if (fromIndex < 0 || fromIndex >= blocks.length || toIndex < 0 || toIndex >= blocks.length) {
    return blocks;
  }
  const result = [...blocks];
  const [removed] = result.splice(fromIndex, 1);
  result.splice(toIndex, 0, removed);
  return result.map((b, idx) => ({ ...b, position: idx }));
}

export function blockReducer(state: BlockDto[], action: BlockAction): BlockDto[] {
  switch (action.type) {
    case 'SET_BLOCKS':
      return [...action.payload]
        .sort((a, b) => a.position - b.position)
        .map(syncBlockContentFields);

    case 'ADD_BLOCK':
      return [...state, syncBlockContentFields(action.payload)].map((b, idx) => ({
        ...b,
        position: idx,
      }));

    case 'UPDATE_BLOCK_CONTENT':
      return state.map(b =>
        b.id === action.payload.id
          ? ({
              ...b,
              content: action.payload.content,
              contentJson: JSON.stringify(action.payload.content),
            } as BlockDto)
          : b
      );

    case 'DELETE_BLOCK':
      return state
        .filter(b => b.id !== action.payload)
        .map((b, idx) => ({ ...b, position: idx }));

    case 'REORDER_BLOCKS':
      return reorderBlocks(state, action.payload.fromIndex, action.payload.toIndex);

    case 'REMAP_BLOCK_ID': {
      const { oldId, newId } = action.payload;
      if (oldId === newId || !state.some((b) => b.id === oldId)) {
        return state;
      }
      return state.map((b) => (b.id === oldId ? { ...b, id: newId } : b));
    }

    default:
      return state;
  }
}
