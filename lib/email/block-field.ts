/** DOM id for one input inside a block, unique even when blocks are reordered. */
export const blockFieldId = (blockId: string, name: string) =>
  `block-${blockId}-${name}`;

/** Key the form validator uses for a block's error, such as `blocks.2.url`. */
export const blockErrorKey = (index: number, name: string) =>
  `blocks.${index}.${name}`;
