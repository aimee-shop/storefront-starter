import type { Block } from '@aimee.shop/blocks';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Coerce CMS blocks into the shape BlockRenderer expects. */
export function toBlocks(raw: unknown): Block[] {
  if (!Array.isArray(raw)) return [];
  const blocks: Block[] = [];
  for (const [index, item] of raw.entries()) {
    if (!isRecord(item)) continue;
    const type = item.type;
    const content = item.content;
    if (typeof type !== 'string' || !isRecord(content)) continue;
    const sortOrder = typeof item.sortOrder === 'number' ? item.sortOrder : index;
    const id = typeof item.id === 'string' ? item.id : `cms-block-${index}`;
    const settings = isRecord(item.settings) ? item.settings : undefined;
    blocks.push({ id, type, sortOrder, content, settings });
  }
  return blocks;
}
