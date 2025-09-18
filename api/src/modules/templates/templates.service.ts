import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { LanguageCode, Prisma, Template, TemplateSpec, TemplateStatus } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

import { TemplateFrontMatter, parseTemplateMarkdown } from './frontmatter';

type SpecPayload = {
  markdown: string;
  frontMatter: TemplateFrontMatter;
};

export interface TemplateSpecInput {
  markdown: string;
}

export interface TemplateSpecsInput {
  ru: TemplateSpecInput;
  kz: TemplateSpecInput;
}

export interface CreateTemplateInput {
  ownerId: string;
  titleRu: string;
  titleKz: string;
  descriptionRu?: string | null;
  descriptionKz?: string | null;
  tags?: string[];
  status?: TemplateStatus;
  specs: TemplateSpecsInput;
}

export interface UpdateTemplateInput {
  titleRu?: string;
  titleKz?: string;
  descriptionRu?: string | null;
  descriptionKz?: string | null;
  tags?: string[];
  status?: TemplateStatus;
  specs?: Partial<TemplateSpecsInput>;
}

export interface TemplateSpecView {
  lang: LanguageCode;
  markdown: string;
  frontMatter: TemplateFrontMatter;
}

export interface TemplateView {
  id: string;
  titleRu: string;
  titleKz: string;
  descriptionRu: string | null;
  descriptionKz: string | null;
  status: TemplateStatus;
  version: number;
  tags: string[];
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
  specs: {
    ru: TemplateSpecView;
    kz: TemplateSpecView;
  };
}

interface TemplateWithSpecs extends Template {
  specs: TemplateSpec[];
}

@Injectable()
export class TemplatesService {
  private readonly logger = new Logger(TemplatesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async listTemplates(params: { status?: TemplateStatus; search?: string } = {}): Promise<TemplateView[]> {
    return this.runWithTrace('list', async () => {
      const where: Prisma.TemplateWhereInput = { deletedAt: null };

      if (params.status) {
        where.status = params.status;
      }

      if (params.search) {
        const search = this.normalizeSearch(params.search);
        where.OR = [
          { titleRu: { contains: search, mode: 'insensitive' } },
          { titleKz: { contains: search, mode: 'insensitive' } },
          { tags: { has: search.toLowerCase() } },
        ];
      }

      const templates = await this.prisma.template.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        include: {
          specs: {
            where: { deletedAt: null },
            orderBy: { version: 'desc' },
          },
        },
      });

      return templates.map((item) => this.mapTemplate(item));
    });
  }

  async getTemplateById(id: string): Promise<TemplateView> {
    return this.runWithTrace('get', async () => {
      const template = await this.findTemplateOrThrow(id);
      return this.mapTemplate(template);
    });
  }

  async createTemplate(payload: CreateTemplateInput): Promise<TemplateView> {
    return this.runWithTrace('create', async () => {
      const tags = this.normalizeTags(payload.tags ?? []);
      const titleRu = this.normalizeTitle(payload.titleRu, LanguageCode.RU);
      const titleKz = this.normalizeTitle(payload.titleKz, LanguageCode.KZ);
      const descriptionRu = this.normalizeDescription(payload.descriptionRu, LanguageCode.RU);
      const descriptionKz = this.normalizeDescription(payload.descriptionKz, LanguageCode.KZ);
      const ruSpec = this.parseSpec(payload.specs.ru, LanguageCode.RU);
      const kzSpec = this.parseSpec(payload.specs.kz, LanguageCode.KZ);

      this.ensurePlaceholdersMatch(ruSpec.frontMatter, kzSpec.frontMatter);

      const status = payload.status ?? TemplateStatus.DRAFT;

      const created = await this.prisma.$transaction(async (tx) => {
        const template = await tx.template.create({
          data: {
            titleRu,
            titleKz,
            descriptionRu,
            descriptionKz,
            tags,
            version: 1,
            status,
            ownerId: payload.ownerId,
          },
        });

        await tx.templateSpec.createMany({
          data: [
            {
              templateId: template.id,
              lang: LanguageCode.RU,
              version: 1,
              markdown: ruSpec.markdown,
              frontMatter: this.toJsonFrontMatter(ruSpec.frontMatter),
            },
            {
              templateId: template.id,
              lang: LanguageCode.KZ,
              version: 1,
              markdown: kzSpec.markdown,
              frontMatter: this.toJsonFrontMatter(kzSpec.frontMatter),
            },
          ],
        });

        return template;
      });

      const templateWithSpecs = await this.findTemplateOrThrow(created.id);
      return this.mapTemplate(templateWithSpecs);
    });
  }

  async updateTemplate(id: string, payload: UpdateTemplateInput): Promise<TemplateView> {
    return this.runWithTrace('update', async () => {
      const existing = await this.findTemplateOrThrow(id);

      const updateData: Prisma.TemplateUpdateInput = {};
      const statusToSet = payload.status;

      if (payload.titleRu !== undefined) {
        updateData.titleRu = this.normalizeTitle(payload.titleRu, LanguageCode.RU);
      }

      if (payload.titleKz !== undefined) {
        updateData.titleKz = this.normalizeTitle(payload.titleKz, LanguageCode.KZ);
      }

      if (payload.descriptionRu !== undefined) {
        updateData.descriptionRu = this.normalizeDescription(payload.descriptionRu, LanguageCode.RU);
      }

      if (payload.descriptionKz !== undefined) {
        updateData.descriptionKz = this.normalizeDescription(payload.descriptionKz, LanguageCode.KZ);
      }

      if (payload.tags !== undefined) {
        updateData.tags = this.normalizeTags(payload.tags);
      }

      let shouldBumpVersion = false;
      let nextVersion = existing.version;
      let ruSpec: SpecPayload | null = null;
      let kzSpec: SpecPayload | null = null;

      if (payload.specs?.ru) {
        ruSpec = this.parseSpec(payload.specs.ru, LanguageCode.RU);
        shouldBumpVersion = true;
      }

      if (payload.specs?.kz) {
        kzSpec = this.parseSpec(payload.specs.kz, LanguageCode.KZ);
        shouldBumpVersion = true;
      }

      const latestSpecs = this.getLatestSpecs(existing.specs);

      const nextRu = ruSpec ?? latestSpecs.ru;
      const nextKz = kzSpec ?? latestSpecs.kz;

      if (!nextRu || !nextKz) {
        throw new ConflictException('Отсутствуют версии шаблонов для одного из языков');
      }

      this.ensurePlaceholdersMatch(nextRu.frontMatter, nextKz.frontMatter);

      if (statusToSet) {
        if (statusToSet === TemplateStatus.PUBLISHED && (!nextRu || !nextKz)) {
          throw new ConflictException('Перед публикацией нужны обе языковые версии');
        }
        updateData.status = statusToSet;
      }

      if (shouldBumpVersion) {
        nextVersion = existing.version + 1;
        updateData.version = nextVersion;
      }

      await this.prisma.$transaction(async (tx) => {
        await tx.template.update({ where: { id }, data: updateData });

        if (shouldBumpVersion) {
          await tx.templateSpec.createMany({
            data: [
              {
                templateId: id,
                lang: LanguageCode.RU,
                version: nextVersion,
                markdown: nextRu.markdown,
                frontMatter: this.toJsonFrontMatter(nextRu.frontMatter),
              },
              {
                templateId: id,
                lang: LanguageCode.KZ,
                version: nextVersion,
                markdown: nextKz.markdown,
                frontMatter: this.toJsonFrontMatter(nextKz.frontMatter),
              },
            ],
          });
        }
      });

      const updated = await this.findTemplateOrThrow(id);
      return this.mapTemplate(updated);
    });
  }

  async deleteTemplate(id: string, actorId: string): Promise<void> {
    await this.runWithTrace('delete', async () => {
      await this.findTemplateOrThrow(id);

      await this.prisma.$transaction(async (tx) => {
        await tx.template.update({
          where: { id },
          data: {
            deletedAt: new Date(),
            status: TemplateStatus.ARCHIVED,
          },
        });

        await tx.templateSpec.updateMany({
          where: { templateId: id, deletedAt: null },
          data: { deletedAt: new Date() },
        });
      });
    });

    this.logger.log(`Шаблон ${id} удален администратором ${actorId}`);
  }

  private async findTemplateOrThrow(id: string): Promise<TemplateWithSpecs> {
    const template = await this.prisma.template.findFirst({
      where: { id, deletedAt: null },
      include: {
        specs: {
          where: { deletedAt: null },
          orderBy: { version: 'desc' },
        },
      },
    });

    if (!template) {
      throw new NotFoundException('Шаблон не найден');
    }

    return template;
  }

  private mapTemplate(template: TemplateWithSpecs): TemplateView {
    const specsMap = this.getLatestSpecs(template.specs);

    if (!specsMap.ru || !specsMap.kz) {
      throw new ConflictException('У шаблона отсутствуют версии для обоих языков');
    }

    return {
      id: template.id,
      titleRu: template.titleRu,
      titleKz: template.titleKz,
      descriptionRu: template.descriptionRu ?? null,
      descriptionKz: template.descriptionKz ?? null,
      status: template.status,
      version: template.version,
      tags: template.tags,
      ownerId: template.ownerId,
      createdAt: template.createdAt,
      updatedAt: template.updatedAt,
      specs: {
        ru: {
          lang: LanguageCode.RU,
          markdown: specsMap.ru.markdown,
          frontMatter: specsMap.ru.frontMatter,
        },
        kz: {
          lang: LanguageCode.KZ,
          markdown: specsMap.kz.markdown,
          frontMatter: specsMap.kz.frontMatter,
        },
      },
    };
  }

  private getLatestSpecs(specs: TemplateSpec[]): Record<'ru' | 'kz', SpecPayload | null> {
    const result: Record<'ru' | 'kz', SpecPayload | null> = { ru: null, kz: null };

    for (const spec of specs) {
      if (spec.lang === LanguageCode.RU && !result.ru) {
        result.ru = this.toSpecPayload(spec);
      }

      if (spec.lang === LanguageCode.KZ && !result.kz) {
        result.kz = this.toSpecPayload(spec);
      }

      if (result.ru && result.kz) {
        break;
      }
    }

    return result;
  }

  private toSpecPayload(spec: TemplateSpec): SpecPayload {
    const frontMatter = spec.frontMatter as TemplateFrontMatter | null;

    if (!frontMatter || typeof frontMatter !== 'object') {
      throw new ConflictException('Сохраненный front matter поврежден');
    }

    return {
      markdown: spec.markdown,
      frontMatter,
    };
  }

  private parseSpec(input: TemplateSpecInput, lang: LanguageCode): SpecPayload {
    if (!input?.markdown) {
      throw new BadRequestException('Отсутствует тело шаблона');
    }

    return parseTemplateMarkdown(input.markdown, lang);
  }

  private normalizeTitle(value: string, lang: LanguageCode): string {
    if (typeof value !== 'string') {
      throw new BadRequestException('Заголовок должен быть строкой');
    }

    const trimmed = value.trim();

    if (!trimmed) {
      throw new BadRequestException('Заголовок не может быть пустым');
    }

    if (trimmed.length > 255) {
      throw new BadRequestException('Заголовок превышает 255 символов');
    }

    this.ensureLanguageForText(trimmed, lang);

    return trimmed;
  }

  private normalizeDescription(value: string | null | undefined, lang: LanguageCode): string | null {
    if (value === null || value === undefined) {
      return null;
    }

    if (typeof value !== 'string') {
      throw new BadRequestException('Описание должно быть строкой');
    }

    const trimmed = value.trim();

    if (!trimmed) {
      return null;
    }

    if (trimmed.length > 2000) {
      throw new BadRequestException('Описание превышает 2000 символов');
    }

    this.ensureLanguageForText(trimmed, lang);

    return trimmed;
  }

  private normalizeTags(value: string[]): string[] {
    if (!Array.isArray(value)) {
      throw new BadRequestException('Теги должны быть массивом строк');
    }

    const normalized = value
      .map((item) => (typeof item === 'string' ? item.trim().toLowerCase() : ''))
      .filter((item) => item.length > 0);

    if (normalized.length > 16) {
      throw new BadRequestException('Допустимо не более 16 тегов');
    }

    for (const tag of normalized) {
      if (tag.length > 32) {
        throw new BadRequestException('Каждый тег не должен превышать 32 символа');
      }

      if (/[^a-z0-9а-яё\s._-]/i.test(tag)) {
        throw new BadRequestException(`Тег ${tag} содержит недопустимые символы`);
      }
    }

    return Array.from(new Set(normalized));
  }

  private ensurePlaceholdersMatch(ru: TemplateFrontMatter, kz: TemplateFrontMatter): void {
    const ruPlaceholders = new Set(ru.placeholders ?? []);
    const kzPlaceholders = new Set(kz.placeholders ?? []);

    if (ruPlaceholders.size !== kzPlaceholders.size) {
      throw new ConflictException('Наборы плейсхолдеров в RU/KZ версиях должны совпадать');
    }

    for (const placeholder of ruPlaceholders) {
      if (!kzPlaceholders.has(placeholder)) {
        throw new ConflictException(`Плейсхолдер ${placeholder} отсутствует в казахской версии`);
      }
    }
  }

  private normalizeSearch(search: string): string {
    const trimmed = search.trim();

    if (!trimmed) {
      throw new BadRequestException('Параметр поиска не может быть пустым');
    }

    if (trimmed.length > 64) {
      throw new BadRequestException('Параметр поиска не должен превышать 64 символа');
    }

    return trimmed;
  }

  private toJsonFrontMatter(frontMatter: TemplateFrontMatter): Prisma.JsonObject {
    return JSON.parse(JSON.stringify(frontMatter)) as Prisma.JsonObject;
  }
  private ensureLanguageForText(value: string, lang: LanguageCode): void {
    const combined = value.replace(/[0-9_*`>\[\]#\-]/g, '');

    if (lang === LanguageCode.RU && !/[А-ЯЁа-яё]/.test(combined)) {
      throw new BadRequestException('Текст должен содержать кириллицу (RU)');
    }

    if (lang === LanguageCode.KZ && !/[ӘәҒғҚқҢңӨөҰұҮүҺһІіА-ЯЁа-яё]/.test(combined)) {
      throw new BadRequestException('Текст должен содержать кириллицу (KZ)');
    }
  }

  private async runWithTrace<T>(operation: string, fn: () => Promise<T>): Promise<T> {
    const started = process.hrtime.bigint();

    try {
      const result = await fn();
      const duration = Number(process.hrtime.bigint() - started) / 1_000_000;
      this.logger.debug(`templates.${operation} завершен за ${duration.toFixed(1)} мс`);
      return result;
    } catch (error) {
      const duration = Number(process.hrtime.bigint() - started) / 1_000_000;
      this.logger.warn(`templates.${operation} завершился ошибкой за ${duration.toFixed(1)} мс`);
      throw error;
    }
  }
}


