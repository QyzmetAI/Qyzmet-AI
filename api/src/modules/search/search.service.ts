import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';

import { PrismaService } from '../../db/prisma.service';

export type SearchSource = 'chat' | 'im' | 'template' | 'canvas' | 'case';

export interface SearchParams {
  userId: string;
  userRole: 'employee' | 'supervisor' | 'admin';
  q: string;
  types?: SearchSource[];
  from?: Date;
  to?: Date;
  page?: number;
  pageSize?: number;
}

export interface SearchItemDto {
  source: SearchSource;
  id: string;
  title: string | null;
  snippet: string | null;
  createdAt: Date;
  rank: number;
}

@Injectable()
export class SearchService {
  constructor(private readonly prisma: PrismaService) {}

  // Поиск по объединенному представлению (CTE+UNION), с проверкой доступа
  async search(params: SearchParams): Promise<SearchItemDto[]> {
    const q = params.q.trim();
    // Ограничения пагинации
    const page = Math.max(1, params.page ?? 1);
    const rawPageSize = Math.min(Math.max(1, params.pageSize ?? 20), 50);
    const offset = (page - 1) * rawPageSize;

    // Фильтр типов
    const typesArray = params.types && params.types.length > 0 ? params.types : undefined;

    // Даты
    const from = params.from ?? null;
    const to = params.to ?? null;

    const role = params.userRole;
    const userId = params.userId;

    // Используем plainto_tsquery('simple') как базовый RU/KZ (без стеммера для KZ)
    // Короткие русские комментарии по делу
    const result = await this.prisma.$queryRaw<SearchItemDto[]>(Prisma.sql`
      WITH q AS (
        SELECT plainto_tsquery('simple', ${q}) AS query
      )
      SELECT su.source::text AS source,
             su.id::uuid::text AS id,
             su.title,
             -- Подсветка
             ts_headline('simple', COALESCE(su.body, ''), (SELECT query FROM q), 'StartSel=<b>,StopSel=</b>,MaxFragments=2,MaxWords=20') AS snippet,
             su.created_at AS "createdAt",
             ts_rank(su.tsv, (SELECT query FROM q)) AS rank
      FROM v_search_unified su
      WHERE 
        -- FTS условие
        su.tsv @@ (SELECT query FROM q)
        -- Права доступа по типам
        AND (
          (su.source = 'chat' AND su.owner_id = ${userId}) OR
          (su.source = 'im' AND EXISTS (
            SELECT 1 FROM im_memberships mb
            WHERE mb.conversation_id = su.conversation_id
              AND mb.user_id = ${userId}
              AND mb.deleted_at IS NULL
          )) OR
          (su.source = 'canvas' AND su.owner_id = ${userId}) OR
          (su.source = 'case' AND su.owner_id = ${userId}) OR
          (su.source = 'template' AND (
            ${role}::text = 'admin' OR su.status = 'published' OR su.owner_id = ${userId}
          ))
        )
        -- Фильтр дат
        AND (${from}::timestamp IS NULL OR su.created_at >= ${from})
        AND (${to}::timestamp IS NULL OR su.created_at <= ${to})
        -- Фильтр типов (опционально)
        AND (${typesArray ? Prisma.sql`su.source = ANY(${typesArray}::text[])` : Prisma.sql`TRUE`})
      ORDER BY rank DESC, su.created_at DESC
      LIMIT ${rawPageSize} OFFSET ${offset}
    `);

    return result;
  }
}

