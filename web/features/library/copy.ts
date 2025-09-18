import type { AppLanguage } from "@qyzmet/i18n";

export type LibraryText = {
  title: string;
  subtitle: string;
  tabs: {
    templates: string;
    canvases: string;
  };
  filters: {
    reset: string;
    searchPlaceholder: string;
    status: {
      label: string;
      all: string;
      published: string;
      draft: string;
      archived: string;
    };
    tags: string;
    noTags: string;
  };
  actions: {
    generate: string;
    download: string;
    retry: string;
  };
  status: {
    draft: string;
    published: string;
    archived: string;
  };
  fields: {
    version: string;
    updatedAt: string;
    noTags: string;
  };
  state: {
    loading: string;
    error: string;
    emptyTitle: string;
    empty: string;
    emptyFiltered: string;
    downloadInfo: string;
    downloadTitle: string;
  };
  canvases: {
    placeholderTitle: string;
    placeholderBody: string;
  };
};

export const LIBRARY_COPY: Record<AppLanguage, LibraryText> = {
  ru: {
    title: "Библиотека шаблонов",
    subtitle:
      "Используйте готовые шаблоны и канвасы, чтобы быстрее готовить официальные письма и документы в нужном стиле.",
    tabs: {
      templates: "Шаблоны",
      canvases: "Канвасы",
    },
    filters: {
      reset: "Сбросить фильтры",
      searchPlaceholder: "Поиск по названию, тегам или описанию",
      status: {
        label: "Статус",
        all: "Все",
        published: "Опубликованные",
        draft: "Черновики",
        archived: "Архив",
      },
      tags: "Теги",
      noTags: "Теги пока не назначены",
    },
    actions: {
      generate: "Сгенерировать",
      download: "Скачать DOCX",
      retry: "Повторить",
    },
    status: {
      draft: "Черновик",
      published: "Опубликован",
      archived: "Архивирован",
    },
    fields: {
      version: "Версия {{version}}",
      updatedAt: "Обновлено {{date}}",
      noTags: "Теги не указаны",
    },
    state: {
      loading: "Загружаем библиотеку…",
      error: "Не удалось загрузить библиотеку. Повторите попытку позже.",
      emptyTitle: "Ничего не найдено",
      empty: "Пока нет опубликованных шаблонов. Проверьте позже или уточните у администратора.",
      emptyFiltered: "Фильтры не дали результатов. Сбросьте фильтры или измените условия поиска.",
      downloadInfo: "Скачивание пустого DOCX появится после настройки экспорта.",
      downloadTitle: "Скоро будет доступно",
    },
    canvases: {
      placeholderTitle: "Канвасы появятся позднее",
      placeholderBody:
        "После настройки редактора вы увидите здесь сохранённые канвасы. Пока доступен только каталог шаблонов.",
    },
  },
  kz: {
    title: "Шаблондар кітапханасы",
    subtitle: "Дайын шаблондар мен канвастарды пайдаланып, ресми құжаттарды жылдам жасаңыз.",
    tabs: {
      templates: "Шаблондар",
      canvases: "Канвастар",
    },
    filters: {
      reset: "Фильтрлерді тазарту",
      searchPlaceholder: "Атауы, тегтер немесе сипаттама бойынша іздеу",
      status: {
        label: "Күйі",
        all: "Барлығы",
        published: "Жарияланған",
        draft: "Жобалар",
        archived: "Архив",
      },
      tags: "Тегтер",
      noTags: "Тегтер әлі қосылмады",
    },
    actions: {
      generate: "Құрастыру",
      download: "DOCX жүктеу",
      retry: "Қайталау",
    },
    status: {
      draft: "Жоба",
      published: "Жарияланған",
      archived: "Архивтелген",
    },
    fields: {
      version: "{{version}} нұсқа",
      updatedAt: "{{date}} жаңартылды",
      noTags: "Тегтер көрсетілмеген",
    },
    state: {
      loading: "Кітапхана жүктелуде…",
      error: "Кітапхананы жүктеу мүмкін болмады. Кейінірек қайталаңыз.",
      emptyTitle: "Ештеңе табылмады",
      empty: "Әзірге жарияланған шаблондар жоқ. Кейін тексеріңіз немесе әкімшіге жазыңыз.",
      emptyFiltered: "Фильтр нәтижесі табылмады. Фильтрлерді тазартып немесе іздеуді өзгертіңіз.",
      downloadInfo: "Бос DOCX жүктеу экспорт бапталғаннан кейін ашылады.",
      downloadTitle: "Жақында қолжетімді",
    },
    canvases: {
      placeholderTitle: "Канвастар кейінірек қосылады",
      placeholderBody:
        "Редактор бапталған соң осында сақталған канвастар көрсетіледі. Қазір тек шаблондар каталогы қолжетімді.",
    },
  },
};
