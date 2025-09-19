import { Injectable, Logger, PayloadTooLargeException } from '@nestjs/common';
import PizZip from 'pizzip';

import {
  DOCX_STYLE_PACK_CONTENT_TYPE,
  getDocxStylePackBuffer,
} from '../templates/docxStylePack';
import { renderMarkdownToBodyXml } from './markdownToDocx';

const DOCX_DOCUMENT_PATH = 'word/document.xml';
const MAX_DOCX_FILE_SIZE = 50 * 1024 * 1024;

export interface DocxExportPayload {
  markdown: string;
}

export interface DocxExportResult {
  buffer: Buffer;
  byteLength: number;
  contentType: string;
}

@Injectable()
export class CanvasDocxExporter {
  private readonly logger = new Logger(CanvasDocxExporter.name);
  private readonly templateXml: string;
  private readonly sectionXml: string;

  constructor() {
    const zip = new PizZip(getDocxStylePackBuffer());
    const documentFile = zip.file(DOCX_DOCUMENT_PATH);

    if (!documentFile) {
      throw new Error('DOCX style pack поврежден: нет document.xml');
    }

    this.templateXml = documentFile.asText();

    const sectionMatch = this.templateXml.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/);

    if (!sectionMatch) {
      throw new Error('DOCX style pack поврежден: нет секции');
    }

    // кешируем секцию, чтобы не парсить на каждой операции
    this.sectionXml = sectionMatch[0];
  }

  exportMarkdown(payload: DocxExportPayload): DocxExportResult {
    const startedAt = Date.now();
    const markdown = payload.markdown ?? '';
    const bodyXml = renderMarkdownToBodyXml(markdown);
    const zip = new PizZip(getDocxStylePackBuffer());
    const documentXml = this.composeDocument(bodyXml);

    zip.file(DOCX_DOCUMENT_PATH, documentXml);

    const buffer = zip.generate({ type: 'nodebuffer' });

    if (buffer.length > MAX_DOCX_FILE_SIZE) {
      throw new PayloadTooLargeException('Размер DOCX превышает 50 МБ');
    }

    const duration = Date.now() - startedAt;
    this.logger.debug(`canvas.docx size=${buffer.length}B durationMs=${duration}`);

    return {
      buffer,
      byteLength: buffer.length,
      contentType: DOCX_STYLE_PACK_CONTENT_TYPE,
    };
  }

  private composeDocument(bodyXml: string): string {
    const trimmed = bodyXml.trim();
    const content = trimmed.length > 0 ? bodyXml : '<w:p><w:r><w:t/></w:t></w:r></w:p>';
    const body = `<w:body>\n${content}${this.sectionXml}\n</w:body>`;

    return this.templateXml.replace(/<w:body>[\s\S]*?<\/w:body>/, body);
  }
}

export const DOCX_MAX_BYTES = MAX_DOCX_FILE_SIZE;
