import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { LanguageCode, Prisma } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';
import type { TemplateFrontMatter } from './frontmatter';

type PlaceholderDescriptor = {
  sample: string;
  descriptionRu: string;
  descriptionKk: string;
};

type ResolvePlaceholderResult = {
  placeholder: TemplatePreviewPlaceholder;
  warning?: TemplatePreviewWarning;
};

const KNOWN_PLACEHOLDERS: Record<string, PlaceholderDescriptor> = {
  citizen_full_name: {
    sample: 'Иванов Иван Сергеевич',
    descriptionRu: 'ФИО заявителя',
    descriptionKk: 'Өтініш берушінің ТАӘ',
  },
  citizen_address: {
    sample: 'г. Астана, ул. Кунаева, 45',
    descriptionRu: 'Адрес заявителя',
    descriptionKk: 'Өтініш берушінің мекенжайы',
  },
  citizen_phone: {
    sample: '+7 (701) 123-45-67',
    descriptionRu: 'Телефон заявителя',
    descriptionKk: 'Өтініш берушінің телефоны',
  },
  citizen_email: {
    sample: 'citizen@example.kz',
    descriptionRu: 'Электронная почта заявителя',
    descriptionKk: 'Өтініш берушінің эл. поштасы',
  },
  citizen_iin: {
    sample: '880101300123',
    descriptionRu: 'ИИН заявителя',
    descriptionKk: 'Өтініш берушінің ЖСН',
  },
  department_name: {
    sample: 'Департамент цифровизации г. Астана',
    descriptionRu: 'Название ведомства',
    descriptionKk: 'Ведомствоның атауы',
  },
  organization_name: {
    sample: 'ГУ «Отдел цифрового развития»',
    descriptionRu: 'Название организации',
    descriptionKk: 'Ұйымның атауы',
  },
  case_number: {
    sample: '№ 2024-15/Б-123',
    descriptionRu: 'Номер обращения',
    descriptionKk: 'Өтініш нөмірі',
  },
  case_title: {
    sample: 'Жалоба на качество обслуживания',
    descriptionRu: 'Тема обращения',
    descriptionKk: 'Өтініштің тақырыбы',
  },
  case_summary: {
    sample: 'Краткое описание ситуации и требований заявителя.',
    descriptionRu: 'Краткое содержание',
    descriptionKk: 'Қысқаша мазмұны',
  },
  request_number: {
    sample: 'ИСХ-24-0156',
    descriptionRu: 'Номер исходящего письма',
    descriptionKk: 'Шығыс хат нөмірі',
  },
  request_date: {
    sample: '15.09.2024',
    descriptionRu: 'Дата исходящего письма',
    descriptionKk: 'Шығыс хат күні',
  },
  response_deadline: {
    sample: '29.09.2024',
    descriptionRu: 'Срок ответа',
    descriptionKk: 'Жауап мерзімі',
  },
  executor_full_name: {
    sample: 'Серикова Айжан Жанатовна',
    descriptionRu: 'Исполнитель (ФИО)',
    descriptionKk: 'Орындаушының ТАӘ',
  },
  executor_position: {
    sample: 'Руководитель отдела документооборота',
    descriptionRu: 'Должность исполнителя',
    descriptionKk: 'Орындаушының лауазымы',
  },
  contact_phone: {
    sample: '+7 (7172) 55-55-55',
    descriptionRu: 'Контактный телефон',
    descriptionKk: 'Байланыс телефоны',
  },
  contact_email: {
    sample: 'info@agency.kz',
    descriptionRu: 'Контактный e-mail',
    descriptionKk: 'Байланыс электрон поштасы',
  },
  signatory_full_name: {
    sample: 'Алиев Нурлан Ерланович',
    descriptionRu: 'Подписант (ФИО)',
    descriptionKk: 'Қолы қоюшының ТАӘ',
  },
  signatory_position: {
    sample: 'Заместитель председателя комитета',
    descriptionRu: 'Должность подписанта',
    descriptionKk: 'Қолы қоюшының лауазымы',
  },
  current_date: {
    sample: '25.09.2024',
    descriptionRu: 'Текущая дата',
    descriptionKk: 'Ағымдағы күн',
  },
  document_title: {
    sample: 'Служебная записка',
    descriptionRu: 'Название документа',
    descriptionKk: 'Құжаттың атауы',
  },
};

const PLACEHOLDER_TOKEN_REGEX = /\{\{([a-zA-Z0-9_.-]+)\}\}/g;
const PLACEHOLDER_VALIDATION_REGEX = /^\{\{[a-zA-Z0-9_.-]+\}\}$/;

const UNKNOWN_PLACEHOLDER_DESCRIPTION_RU = 'Неизвестный плейсхолдер';
const UNKNOWN_PLACEHOLDER_DESCRIPTION_KK = 'Белгісіз плейсхолдер';

export type TemplatePreviewWarningCode = 'UNKNOWN_PLACEHOLDER';

export interface TemplatePreviewWarning {
  code: TemplatePreviewWarningCode;
  placeholder?: string;
  messageRu: string;
  messageKk: string;
}

export interface TemplatePreviewPlaceholder {
  token: string;
  sample: string;
  status: 'ok' | 'unknown';
  descriptionRu: string;
  descriptionKk: string;
}

export interface TemplatePreviewPayload {
  templateId: string;
  templateVersion: number;
  titles: Record<'ru' | 'kz', string>;
  descriptions: Record<'ru' | 'kz', string | null>;
  language: LanguageCode;
  metadata: TemplateFrontMatter;
  placeholders: TemplatePreviewPlaceholder[];
  warnings: TemplatePreviewWarning[];
  previewMarkdown: string;
  generatedAt: string;
}

@Injectable()
export class TemplatePreviewService {
  private readonly logger = new Logger(TemplatePreviewService.name);

  constructor(private readonly prisma: PrismaService) {}

  async generatePreview(templateId: string, language: LanguageCode = LanguageCode.RU): Promise<TemplatePreviewPayload> {
    const template = await this.prisma.template.findFirst({
      where: { id: templateId, deletedAt: null },
      include: {
        specs: {
          where: { deletedAt: null, lang: language },
          orderBy: { version: 'desc' },
          take: 1,
        },
      },
    });

    if (!template) {
      throw new NotFoundException('Шаблон не найден или удалён');
    }

    const spec = template.specs[0];

    if (!spec) {
      throw new NotFoundException('Версия шаблона для выбранного языка не найдена');
    }

    const frontMatter = this.toFrontMatter(spec.frontMatter);
    const tokens = this.collectTokens(frontMatter, spec.markdown);
    const { placeholders, warnings, preview } = this.buildPreview(spec.markdown, tokens);

    this.logger.debug(
      `template.preview: шаблон ${templateId} версия ${spec.version} язык ${language} плейсхолдеров ${placeholders.length}`,
    );

    return {
      templateId: template.id,
      templateVersion: spec.version,
      titles: {
        ru: template.titleRu,
        kz: template.titleKz,
      },
      descriptions: {
        ru: template.descriptionRu ?? null,
        kz: template.descriptionKz ?? null,
      },
      language,
      metadata: frontMatter,
      placeholders,
      warnings,
      previewMarkdown: preview,
      generatedAt: new Date().toISOString(),
    };
  }

  private toFrontMatter(raw: Prisma.JsonValue | null): TemplateFrontMatter {
    if (!raw || typeof raw !== 'object') {
      throw new NotFoundException('Данные шаблона повреждены');
    }

    return JSON.parse(JSON.stringify(raw)) as TemplateFrontMatter;
  }

  private collectTokens(frontMatter: TemplateFrontMatter, markdown: string): string[] {
    const tokens = new Set<string>();

    if (Array.isArray(frontMatter.placeholders)) {
      for (const rawToken of frontMatter.placeholders) {
        if (typeof rawToken === 'string' && PLACEHOLDER_VALIDATION_REGEX.test(rawToken)) {
          tokens.add(rawToken);
        }
      }
    }

    for (const match of markdown.matchAll(PLACEHOLDER_TOKEN_REGEX)) {
      tokens.add(`{{${match[1]}}}`);
    }

    return Array.from(tokens).sort((a, b) => a.localeCompare(b));
  }

  private buildPreview(markdown: string, tokens: string[]): {
    placeholders: TemplatePreviewPlaceholder[];
    warnings: TemplatePreviewWarning[];
    preview: string;
  } {
    let preview = markdown;
    const placeholders: TemplatePreviewPlaceholder[] = [];
    const warnings: TemplatePreviewWarning[] = [];

    for (const token of tokens) {
      const { placeholder, warning } = this.resolvePlaceholder(token);
      placeholders.push(placeholder);

      if (warning) {
        warnings.push(warning);
      }

      preview = preview.replace(new RegExp(this.escapeRegExp(token), 'g'), placeholder.sample);
    }

    return {
      placeholders,
      warnings: warnings.sort((a, b) => (a.placeholder ?? '').localeCompare(b.placeholder ?? '')),
      preview,
    };
  }

  private resolvePlaceholder(token: string): ResolvePlaceholderResult {
    const key = this.normalizePlaceholderKey(token);
    const descriptor = KNOWN_PLACEHOLDERS[key];

    if (descriptor) {
      return {
        placeholder: {
          token,
          sample: descriptor.sample,
          status: 'ok' as const,
          descriptionRu: descriptor.descriptionRu,
          descriptionKk: descriptor.descriptionKk,
        },
      };
    }

    const sample = this.buildFallbackSample(key);

    const placeholder: TemplatePreviewPlaceholder = {
      token,
      sample,
      status: 'unknown',
      descriptionRu: UNKNOWN_PLACEHOLDER_DESCRIPTION_RU,
      descriptionKk: UNKNOWN_PLACEHOLDER_DESCRIPTION_KK,
    };

    const warning: TemplatePreviewWarning = {
      code: 'UNKNOWN_PLACEHOLDER',
      placeholder: token,
      messageRu: `Плейсхолдер ${token} не поддерживается предпросмотром. Проверьте шаблон.`,
      messageKk: `${token} плэйсхолдері алдын ала қарау үшін қолжетімсіз. Шаблонды тексеріңіз.`,
    };

    return { placeholder, warning };
  }

  private normalizePlaceholderKey(token: string): string {
    return token.replace(/^\{\{|\}\}$/g, '').trim().toLowerCase().replace(/[.\s-]+/g, '_');
  }

  private buildFallbackSample(key: string): string {
    const words = key
      .split(/[_]+/)
      .map((word) => word.trim())
      .filter((word) => word.length > 0);

    if (words.length === 0) {
      return 'Пример значения';
    }

    return `Пример ${words.map((word) => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}`;
  }

  private escapeRegExp(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
}
