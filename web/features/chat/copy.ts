import type { AppLanguage } from "@qyzmet/i18n";

export type ChatTip = {
  id: string;
  title: string;
  body: string;
};

export type ChatText = {
  title: string;
  subtitle: string;
  state: {
    creating: string;
    loading: string;
    emptyTitle: string;
    emptyDescription: string;
    awaitingModel: string;
    limitReached: string;
  };
  composer: {
    placeholder: string;
    send: string;
    mentorToggleLabel: string;
    mentorToggleDescription: string;
    mentorHint: string;
    mentorBadge: string;
  };
  messages: {
    userLabel: string;
    assistantLabel: string;
    archivedBadge: string;
    reportedBadge: string;
  };
  limitModal: {
    title: string;
    description: string;
    startNew: string;
    cancel: string;
  };
  errors: {
    generic: string;
    limit: string;
    quota: string;
    invalid: string;
    language: string;
  };
  actions: {
    openInCanvas: string;
    archive: string;
    report: string;
    delete: string;
  };
  tips: {
    heading: string;
    caption: string;
    stage: string;
    items: ChatTip[];
  };
};

export const CHAT_COPY: Record<AppLanguage, ChatText> = {
  ru: {
    title: "Диалоги",
    subtitle: "Ведите переписку с наставником и сохраняйте ответы для Canvas.",
    state: {
      creating: "Готовим новый чат…",
      loading: "Загружаем сообщения…",
      emptyTitle: "Начните диалог",
      emptyDescription: "Опишите задачу или вставьте черновик — наставник поможет оформить документ.",
      awaitingModel: "Модель готовит ответ…",
      limitReached: "Лимит 10 сообщений исчерпан. Создайте новый чат.",
    },
    composer: {
      placeholder: "Опишите запрос или задачу на русском или казахском языке.",
      send: "Отправить",
      mentorToggleLabel: "Режим наставника",
      mentorToggleDescription: "Включите, чтобы получить рекомендации по структуре, тону и цитированию.",
      mentorHint: "Помогает оформить ответ и избежать типичных ошибок.",
      mentorBadge: "Наставник",
    },
    messages: {
      userLabel: "Вы",
      assistantLabel: "Наставник",
      archivedBadge: "В архиве",
      reportedBadge: "Жалоба отправлена",
    },
    limitModal: {
      title: "Достигнут предел диалога",
      description:
        "В одном чате можно отправить до 10 сообщений. Чтобы продолжить, создайте новый диалог — контекст не переносится.",
      startNew: "Новый чат",
      cancel: "Отмена",
    },
    errors: {
      generic: "Не удалось отправить запрос. Попробуйте ещё раз.",
      limit: "Достигнут лимит 10 сообщений. Начните новый чат.",
      quota: "Превышен дневной лимит обращений. Попробуйте позже или обратитесь к администратору.",
      invalid: "Ответ модели не прошёл проверку. Попробуйте сформулировать запрос иначе.",
      language: "Ответ не совпадает с выбранным языком. Попробуйте повторить запрос.",
    },
    actions: {
      openInCanvas: "Открыть в Canvas",
      archive: "Архивировать",
      report: "Пожаловаться",
      delete: "Удалить",
    },
    tips: {
      heading: "Подсказки наставника",
      caption: "Пока модель отвечает, используйте эти советы.",
      stage: "Совет {{current}} из {{total}}",
      items: [
        {
          id: "context",
          title: "Уточняйте контекст",
          body: "Опишите цель письма, адресата и сроки — так наставник выберет правильный тон.",
        },
        {
          id: "citations",
          title: "Готовьте ссылки заранее",
          body: "Если нужны цитаты из нормативных актов, перечислите коды или названия документов.",
        },
        {
          id: "limit",
          title: "Следите за лимитом",
          body: "В одном чате доступно до 10 сообщений пользователя. Планируйте вопросы заранее.",
        },
      ],
    },
  },
  kz: {
    title: "Диалогтар",
    subtitle: "Кеңесшімен сөйлесіп, алынған жауаптарды Canvas-та пайдаланыңыз.",
    state: {
      creating: "Жаңа чат дайындалып жатыр…",
      loading: "Хабарламалар жүктелуде…",
      emptyTitle: "Диалог бастаңыз",
      emptyDescription:
        "Тапсырманы сипаттаңыз немесе қарапайым мәтінді енгізіңіз — кеңесші құжатты рәсімдеуге көмектеседі.",
      awaitingModel: "Модель жауап дайындап жатыр…",
      limitReached: "10 хабарлама лимиті аяқталды. Жаңа чат бастаңыз.",
    },
    composer: {
      placeholder: "Сұрағыңызды немесе тапсырманы қазақ не орыс тілінде жазыңыз.",
      send: "Жіберу",
      mentorToggleLabel: "Кеңесші режимі",
      mentorToggleDescription: "Құрылым, стиль және дәйексөздер бойынша ұсыныстар алу үшін қосыңыз.",
      mentorHint: "Жауапты рәсімдеуге және қателерден сақтануға көмектеседі.",
      mentorBadge: "Кеңесші",
    },
    messages: {
      userLabel: "Сіз",
      assistantLabel: "Кеңесші",
      archivedBadge: "Мұрағатта",
      reportedBadge: "Шағым жіберілді",
    },
    limitModal: {
      title: "Диалог лимитіне жетті",
      description:
        "Бір чатта қолданушының 10 хабарламасына дейін рұқсат. Жалғастыру үшін жаңа диалог бастаңыз — контекст көшірілмейді.",
      startNew: "Жаңа чат",
      cancel: "Болдырмау",
    },
    errors: {
      generic: "Сұранысты жіберу мүмкін болмады. Қайта көріңіз.",
      limit: "10 хабарлама лимиті аяқталды. Жаңа чат бастаңыз.",
      quota: "Күндік лимит асырылды. Кейінірек қайта көріңіз немесе әкімшіге жазыңыз.",
      invalid: "Модель жауабы тексеруден өтпеді. Сұранысты басқа түрде құрастырып көріңіз.",
      language: "Жауап таңдалған тілге сәйкес емес. Өтінімді қайталаңыз.",
    },
    actions: {
      openInCanvas: "Canvas-та ашу",
      archive: "Мұрағаттау",
      report: "Шағым жіберу",
      delete: "Жою",
    },
    tips: {
      heading: "Кеңесшінің кеңестері",
      caption: "Модель жауап дайындағанша, осы ұсыныстарды пайдаланыңыз.",
      stage: "Кеңес {{current}} / {{total}}",
      items: [
        {
          id: "context",
          title: "Контекстті нақтылаңыз",
          body: "Хаттың мақсатын, алушыны және мерзімін көрсетіңіз — сонда кеңесші дұрыс стильді таңдайды.",
        },
        {
          id: "citations",
          title: "Нормативке сілтемелер",
          body: "Егер нормативтік акт керек болса, құжаттың кодын немесе атауын алдын ала жазыңыз.",
        },
        {
          id: "limit",
          title: "Лимитті бақылаңыз",
          body: "Бір чатта қолданушының 10 хабарламасы ғана рұқсат. Сұрақтарыңызды алдын ала жоспарлаңыз.",
        },
      ],
    },
  },
};
