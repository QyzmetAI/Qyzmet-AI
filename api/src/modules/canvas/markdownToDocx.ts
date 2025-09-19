import { marked, type Token, Tokens } from 'marked';

marked.setOptions({ gfm: true, breaks: true });

const MARKER_PATTERN = /\[(SIGN|STAMP|ATTACH|PAGEBREAK|CIT:\d+)\]/g;
const BULLET_LIST_NUM_ID = 1;
const ORDERED_LIST_NUM_ID = 5;
const LIST_LEVEL_INDENT_TWIPS = 360;

export interface DocxRun {
  text?: string;
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  style?: string;
  break?: boolean;
}

interface InlineMarker {
  marker: 'PAGEBREAK' | 'SIGN' | 'STAMP' | 'ATTACH';
}

type InlineNode = DocxRun | InlineMarker;

type ParagraphStyle = 'Normal' | 'Heading1' | 'Heading2' | 'Heading3' | 'ListParagraph' | 'Citation' | 'Signature';

interface ParagraphNode {
  type: 'paragraph';
  style: ParagraphStyle;
  runs: DocxRun[];
  numId?: number;
  indentLeft?: number;
}

interface PageBreakNode {
  type: 'pageBreak';
}

interface TableCellNode {
  paragraphs: ParagraphNode[];
  header?: boolean;
}

interface TableRowNode {
  cells: TableCellNode[];
  header?: boolean;
}

interface TableNode {
  type: 'table';
  rows: TableRowNode[];
}

type DocxNode = ParagraphNode | PageBreakNode | TableNode;

interface RenderContext {
  listLevel: number;
  paragraphStyle: ParagraphStyle;
}

interface InlineFormatting {
  bold?: boolean;
  italic?: boolean;
  code?: boolean;
  style?: string;
}

export function renderMarkdownToBodyXml(markdown: string): string {
  const normalized = normalizeMarkdown(markdown);

  if (!normalized) {
    return '';
  }

  const tokens = marked.lexer(normalized);
  const nodes = tokensToDocxNodes(tokens, { listLevel: 0, paragraphStyle: 'Normal' });

  return nodes.map(nodeToXml).join('');
}

function normalizeMarkdown(input: string): string {
  return input.replace(/\r\n?/g, '\n').replace(/\u00a0/g, ' ').trim();
}

function tokensToDocxNodes(tokens: Token[], context: RenderContext): DocxNode[] {
  const nodes: DocxNode[] = [];

  for (const token of tokens) {
    switch (token.type) {
      case 'space':
        break;
      case 'paragraph': {
        const paragraphToken = token as Tokens.Paragraph;
        nodes.push(...buildParagraphNodes(renderInlineTokens(paragraphToken.tokens, {}), context.paragraphStyle));
        break;
      }
      case 'text': {
        const textToken = token as Tokens.Text;
        nodes.push(...buildParagraphNodes(renderInlineText(textToken.text, {}), context.paragraphStyle));
        break;
      }
      case 'heading': {
        const headingToken = token as Tokens.Heading;
        const style = mapHeadingStyle(headingToken.depth);
        nodes.push(...buildParagraphNodes(renderInlineTokens(headingToken.tokens, {}), style));
        break;
      }
      case 'blockquote': {
        const blockToken = token as Tokens.Blockquote;
        nodes.push(...tokensToDocxNodes(blockToken.tokens, { listLevel: context.listLevel, paragraphStyle: 'Citation' }));
        break;
      }
      case 'list': {
        const listToken = token as Tokens.List;
        nodes.push(...renderList(listToken, context));
        break;
      }
      case 'code': {
        const codeToken = token as Tokens.Code;
        nodes.push(...buildParagraphNodes(renderInlineText(codeToken.text, { code: true }), context.paragraphStyle));
        break;
      }
      case 'hr': {
        nodes.push({ type: 'paragraph', style: context.paragraphStyle, runs: [{ text: '―' }] });
        break;
      }
      case 'table': {
        const tableToken = token as Tokens.Table;
        nodes.push(renderTable(tableToken, context));
        break;
      }
      default:
        break;
    }
  }

  return nodes;
}

function renderList(token: Tokens.List, context: RenderContext): DocxNode[] {
  const nodes: DocxNode[] = [];
  const numId = token.ordered ? ORDERED_LIST_NUM_ID : BULLET_LIST_NUM_ID;
  const indentBase = Math.max(0, context.listLevel);

  for (const item of token.items) {
    const childContext: RenderContext = {
      listLevel: indentBase + 1,
      paragraphStyle: 'ListParagraph',
    };

    const childNodes = tokensToDocxNodes(item.tokens, childContext);
    let firstParagraph: ParagraphNode | null = null;

    for (const child of childNodes) {
      if (child.type === 'paragraph') {
        if (!firstParagraph) {
          firstParagraph = child;
          child.numId = numId;
          child.indentLeft = indentBase * LIST_LEVEL_INDENT_TWIPS + LIST_LEVEL_INDENT_TWIPS;
          child.style = 'ListParagraph';
        } else if (child.numId === undefined) {
          child.indentLeft = (indentBase + 1) * LIST_LEVEL_INDENT_TWIPS + LIST_LEVEL_INDENT_TWIPS;
        }
      }

      nodes.push(child);
    }

    if (!firstParagraph) {
      nodes.push({
        type: 'paragraph',
        style: 'ListParagraph',
        numId,
        indentLeft: indentBase * LIST_LEVEL_INDENT_TWIPS + LIST_LEVEL_INDENT_TWIPS,
        runs: [{ text: '' }],
      });
    }
  }

  return nodes;
}

function renderTable(token: Tokens.Table, context: RenderContext): TableNode {
  const rows: TableRowNode[] = [];
  const headerCells = token.header.map((cell) => renderTableCell(cell, context, true));

  rows.push({ header: true, cells: headerCells });

  for (const row of token.rows) {
    rows.push({ cells: row.map((cell) => renderTableCell(cell, context, false)) });
  }

  return { type: 'table', rows };
}

function renderTableCell(cell: Tokens.TableCell, context: RenderContext, isHeader: boolean): TableCellNode {
  const nodes = buildParagraphNodes(renderInlineTokens(cell.tokens, {}), context.paragraphStyle);
  const paragraphs = nodes.filter(isParagraphNode);

  if (paragraphs.length === 0) {
    paragraphs.push(createEmptyParagraph(context.paragraphStyle));
  }

  if (isHeader) {
    for (const paragraph of paragraphs) {
      paragraph.runs = paragraph.runs.map((run) => ({ ...run, bold: true }));
    }
  }

  return { paragraphs, header: isHeader };
}

function mapHeadingStyle(depth: number): ParagraphStyle {
  if (depth <= 1) {
    return 'Heading1';
  }
  if (depth === 2) {
    return 'Heading2';
  }
  return 'Heading3';
}

function renderInlineTokens(tokens: Token[] | undefined, formatting: InlineFormatting): InlineNode[] {
  if (!tokens || tokens.length === 0) {
    return [];
  }

  const nodes: InlineNode[] = [];

  for (const child of tokens) {
    switch (child.type) {
      case 'text':
        nodes.push(...renderInlineText((child as Tokens.Text).text, formatting));
        break;
      case 'strong':
        nodes.push(...renderInlineTokens((child as Tokens.Strong).tokens, { ...formatting, bold: true }));
        break;
      case 'em':
        nodes.push(...renderInlineTokens((child as Tokens.Em).tokens, { ...formatting, italic: true }));
        break;
      case 'codespan':
        nodes.push(...renderInlineText((child as Tokens.Codespan).text, { ...formatting, code: true }));
        break;
      case 'br':
        nodes.push({ break: true });
        break;
      case 'link':
        nodes.push(...renderInlineTokens((child as Tokens.Link).tokens, formatting));
        break;
      case 'image':
        nodes.push(...renderInlineText((child as Tokens.Image).text, formatting));
        break;
      case 'escape':
        nodes.push(...renderInlineText((child as Tokens.Escape).text, formatting));
        break;
      case 'del':
        nodes.push(...renderInlineTokens((child as Tokens.Del).tokens, formatting));
        break;
      default: {
        const generic = child as Tokens.Generic;
        if (generic.tokens) {
          nodes.push(...renderInlineTokens(generic.tokens, formatting));
        }
      }
    }
  }

  return mergeInlineNodes(nodes);
}

function renderInlineText(text: string, formatting: InlineFormatting): InlineNode[] {
  if (!text) {
    return [];
  }

  const nodes: InlineNode[] = [];
  const markerRegex = new RegExp(MARKER_PATTERN.source, 'g');
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = markerRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      emitSegment(text.slice(lastIndex, match.index));
    }

    nodes.push(...markerToNodes(match[1], formatting));
    lastIndex = markerRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    emitSegment(text.slice(lastIndex));
  }

  return mergeInlineNodes(nodes);

  function emitSegment(segment: string): void {
    if (!segment) {
      return;
    }

    const lines = segment.split('\n');

    for (let index = 0; index < lines.length; index += 1) {
      if (index > 0) {
        nodes.push({ break: true });
      }

      const line = lines[index];

      if (!line) {
        continue;
      }

      nodes.push({
        text: line,
        bold: formatting.bold,
        italic: formatting.italic,
        code: formatting.code,
        style: formatting.style,
      });
    }
  }
}

function markerToNodes(marker: string, formatting: InlineFormatting): InlineNode[] {
  if (marker.startsWith('CIT:')) {
    const label = marker.slice(4) || '?';
    return [
      {
        text: `[${label}]`,
        italic: true,
        bold: formatting.bold,
        style: 'CitationChar',
      },
    ];
  }

  return [{ marker: marker as InlineMarker['marker'] }];
}

function buildParagraphNodes(inlineNodes: InlineNode[], defaultStyle: ParagraphStyle): DocxNode[] {
  const nodes: DocxNode[] = [];
  let currentRuns: DocxRun[] = [];

  const flush = (style: ParagraphStyle) => {
    const runs = mergeDocxRuns(currentRuns);
    nodes.push({ type: 'paragraph', style, runs: runs.length > 0 ? runs : [{ text: '' }] });
    currentRuns = [];
  };

  for (const node of inlineNodes) {
    if (isMarkerNode(node)) {
      if (currentRuns.length > 0) {
        flush(defaultStyle);
      }

      switch (node.marker) {
        case 'PAGEBREAK':
          nodes.push({ type: 'pageBreak' });
          break;
        case 'SIGN':
          nodes.push({ type: 'paragraph', style: 'Signature', runs: [{ text: '[SIGN]' }] });
          break;
        case 'STAMP':
          nodes.push({ type: 'paragraph', style: defaultStyle, runs: [{ text: '[STAMP]', bold: true }] });
          break;
        case 'ATTACH':
          nodes.push({ type: 'paragraph', style: defaultStyle, runs: [{ text: '[ATTACH]' }] });
          break;
        default:
          break;
      }

      continue;
    }

    currentRuns.push(node);
  }

  if (currentRuns.length > 0) {
    flush(defaultStyle);
  }

  return nodes;
}

function mergeDocxRuns(runs: DocxRun[]): DocxRun[] {
  if (runs.length === 0) {
    return [];
  }

  return mergeInlineNodes(runs) as DocxRun[];
}

function mergeInlineNodes(nodes: InlineNode[]): InlineNode[] {
  const merged: InlineNode[] = [];

  for (const node of nodes) {
    if (isMarkerNode(node)) {
      merged.push(node);
      continue;
    }

    if (node.break) {
      merged.push({ break: true });
      continue;
    }

    const previous = merged[merged.length - 1];

    if (previous && !isMarkerNode(previous) && !(previous as DocxRun).break && canMergeRuns(previous as DocxRun, node)) {
      (previous as DocxRun).text = ((previous as DocxRun).text ?? '') + (node.text ?? '');
    } else {
      merged.push({ ...node });
    }
  }

  return merged;
}

function canMergeRuns(left: DocxRun, right: DocxRun): boolean {
  return (
    (left.text ?? '').length > 0 &&
    (right.text ?? '').length > 0 &&
    left.bold === right.bold &&
    left.italic === right.italic &&
    left.code === right.code &&
    left.style === right.style
  );
}

function isMarkerNode(node: InlineNode): node is InlineMarker {
  return (node as InlineMarker).marker !== undefined;
}

function isParagraphNode(node: DocxNode): node is ParagraphNode {
  return node.type === 'paragraph';
}

function createEmptyParagraph(style: ParagraphStyle): ParagraphNode {
  return { type: 'paragraph', style, runs: [{ text: '' }] };
}

function nodeToXml(node: DocxNode): string {
  switch (node.type) {
    case 'paragraph':
      return paragraphToXml(node);
    case 'pageBreak':
      return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
    case 'table':
      return tableToXml(node);
    default:
      return '';
  }
}

function paragraphToXml(paragraph: ParagraphNode): string {
  const pPrParts: string[] = [];

  if (paragraph.style) {
    pPrParts.push(`<w:pStyle w:val="${paragraph.style}"/>`);
  }

  if (typeof paragraph.numId === 'number') {
    pPrParts.push(`<w:numPr><w:ilvl w:val="0"/><w:numId w:val="${paragraph.numId}"/></w:numPr>`);
  }

  if (typeof paragraph.indentLeft === 'number') {
    pPrParts.push(`<w:ind w:left="${paragraph.indentLeft}" w:hanging="360"/>`);
  }

  const pPr = pPrParts.length > 0 ? `<w:pPr>${pPrParts.join('')}</w:pPr>` : '';
  const runsXml = paragraph.runs.length > 0 ? paragraph.runs.map(runToXml).join('') : '<w:r><w:t/></w:r>';

  return `<w:p>${pPr}${runsXml}</w:p>`;
}

function runToXml(run: DocxRun): string {
  if (run.break) {
    return '<w:r><w:br/></w:r>';
  }

  const text = run.text ?? '';
  const escaped = escapeXml(text);
  const needsPreserve = /^\s|\s$/.test(text) || text.includes('  ');

  const rPrParts: string[] = [];

  if (run.style && run.style !== 'Normal') {
    rPrParts.push(`<w:rStyle w:val="${run.style}"/>`);
  }

  if (run.bold) {
    rPrParts.push('<w:b/>');
  }

  if (run.italic) {
    rPrParts.push('<w:i/>');
  }

  if (run.code) {
    rPrParts.push('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New" w:cs="Courier New"/>');
  }

  const rPr = rPrParts.length > 0 ? `<w:rPr>${rPrParts.join('')}</w:rPr>` : '';
  const textTag = needsPreserve ? `<w:t xml:space="preserve">${escaped}</w:t>` : `<w:t>${escaped}</w:t>`;

  return `<w:r>${rPr}${textTag}</w:r>`;
}

function tableToXml(table: TableNode): string {
  const rowsXml = table.rows.map((row) => tableRowToXml(row)).join('');
  return `<w:tbl><w:tblPr><w:tblStyle w:val="Table"/><w:tblW w:w="0" w:type="auto"/></w:tblPr>${rowsXml}</w:tbl>`;
}

function tableRowToXml(row: TableRowNode): string {
  const trPr = row.header ? '<w:trPr><w:tblHeader/></w:trPr>' : '';
  const cellsXml = row.cells.map((cell) => tableCellToXml(cell)).join('');
  return `<w:tr>${trPr}${cellsXml}</w:tr>`;
}

function tableCellToXml(cell: TableCellNode): string {
  const tcPr = cell.header ? '<w:tcPr><w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/></w:tcPr>' : '<w:tcPr/>';
  const paragraphsXml = cell.paragraphs.map((paragraph) => paragraphToXml(paragraph)).join('');
  return `<w:tc>${tcPr}${paragraphsXml}</w:tc>`;
}

function escapeXml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}
