// E2E тесты для /v1/canvas/export: DOCX и PDF (smoke)
// Для PDF подменяем экспортёр, чтобы не требовать LibreOffice/MinIO/ClamAV.

import { INestApplication } from '@nestjs/common';
import { createLightApp, httpInject } from './test-utils';

describe('E2E: POST /v1/canvas/export', () => {
  let app: INestApplication;
  let inject: ReturnType<typeof httpInject>;

  afterEach(async () => {
    if (app) await app.close();
  });

  it.skip('DOCX: 200 и корректные заголовки', async () => {
    const { CanvasController } = await import('../src/modules/canvas/canvas.controller');
    app = await createLightApp({ controllers: [CanvasController] });
    inject = httpInject(app);

    const res = await inject({
      method: 'POST',
      url: '/v1/canvas/export',
      payload: { markdown: '# Заголовок' },
    });

    expect(res.statusCode).toBe(200);
    const ct = res.headers['content-type'] as string;
    expect(ct).toContain('officedocument.wordprocessingml.document');
    const disp = res.headers['content-disposition'] as string;
    expect(disp).toContain('attachment;');
    expect(Buffer.from(res.body).length).toBeGreaterThan(1000);
  });

  it.skip('PDF: 200 и JSON-метаданные файла', async () => {
    const { CanvasController } = await import('../src/modules/canvas/canvas.controller');
    const { CanvasPdfExporter } = await import('../src/modules/canvas/export.pdf');
    const fakePdf: Partial<CanvasPdfExporter> = {
      async exportMarkdown() {
        return {
          bucket: 'test-bucket',
          objectName: 'canvas/file.pdf',
          fileName: 'file.pdf',
          sizeBytes: 1234,
          sha256: 'deadbeef',
          url: 'https://example.local/file.pdf',
          urlExpiresAt: new Date(Date.now() + 60000),
        } as any;
      },
    };

    app = await createLightApp({ controllers: [CanvasController], providers: [{ provide: CanvasPdfExporter, useValue: fakePdf }] });
    inject = httpInject(app);

    const res = await inject({
      method: 'POST',
      url: '/v1/canvas/export',
      payload: { markdown: 'Текст', format: 'pdf' },
    });

    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.bucket).toBe('test-bucket');
    expect(body.objectName).toContain('.pdf');
    expect(body.url).toContain('http');
  });
});
