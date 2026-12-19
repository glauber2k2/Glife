export { markdownBlocks, nextCodeFence, inlineCodeSpans, fencedCodeText, type MarkdownBlock } from './markdownCode.ts';
export { GLIFE_SCHEME, isEntityType, isValidRef, parseUri, toUri, type EntityAddress } from './uri.ts';
export {
  convertLegacyWikilinks,
  formatWikilink,
  parseTarget,
  parseWikilinks,
  type LinkOrigin,
  type LinkRelation,
  type Wikilink,
  type WikilinkTarget,
} from './wikilinks.ts';
export {
  desiredLinks,
  diffMarkdownLinks,
  type DesiredLink,
  type LinkDiff,
  type LinkRow,
  type TitleResolver,
} from './sync.ts';
export {
  desiredLinkSchema,
  sourceAddressSchema,
  validateNewLink,
  type Link,
  type LinksRepository,
  type SourceAddress,
  type SourceType,
} from './repository.ts';
export { NOTE_LINK_RELATION, isManualNoteLink, citingNoteIds,
  linkedNoteIds, noteLinkChange, type NoteLinkChange } from './noteLinks.ts';
export { inlinePieces, markdownToPlain, previewPieces, type PreviewLink, type PreviewPiece, type PreviewStyle } from './livePreview.ts';
