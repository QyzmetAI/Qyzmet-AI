"use client";

import { useCallback } from "react";

// Короткие русские комментарии

type AnalyticsSummaryResult = {
  range: { from: string; to: string; days: number };
  totals: {
    requests: number;
    imConversations: number;
    imMessages: number;
    complaintsRateAvg: number;
    messagesPerUserAvg: number;
  };
  perEmployee: { userId: string; requests: number }[];
};

export function ExportButtons({
  data,
  svgRef,
  csvFileName = "analytics.csv",
  pngFileName = "analytics.png",
}: {
  data: AnalyticsSummaryResult | null;
  svgRef: React.RefObject<SVGSVGElement | null>;
  csvFileName?: string;
  pngFileName?: string;
}) {
  const exportCSV = useCallback(() => {
    if (!data) return;

    // Заголовки CSV
    const lines: string[] = [];
    lines.push("section,key,value");
    lines.push(`range,from,${data.range.from}`);
    lines.push(`range,to,${data.range.to}`);
    lines.push(`range,days,${data.range.days}`);
    lines.push(`totals,requests,${data.totals.requests}`);
    lines.push(`totals,imConversations,${data.totals.imConversations}`);
    lines.push(`totals,imMessages,${data.totals.imMessages}`);
    lines.push(`totals,complaintsRateAvg,${data.totals.complaintsRateAvg}`);
    lines.push(`totals,messagesPerUserAvg,${data.totals.messagesPerUserAvg}`);
    lines.push("perEmployee,userId,requests");
    data.perEmployee.forEach((row) => {
      lines.push(`perEmployee,${row.userId},${row.requests}`);
    });

    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = csvFileName;
    a.click();
    URL.revokeObjectURL(url);
  }, [data, csvFileName]);

  const exportPNG = useCallback(async () => {
    const svg = svgRef.current;
    if (!svg) return;

    // Сериализуем SVG → Canvas → PNG без внешних зависимостей
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svg);
    const svgBlob = new Blob([svgString], { type: "image/svg+xml;charset=utf-8" });
    const svgUrl = URL.createObjectURL(svgBlob);

    const img = new Image();
    const rect = svg.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width || parseInt(svg.getAttribute("width") || "820", 10)));
    const height = Math.max(1, Math.floor(rect.height || parseInt(svg.getAttribute("height") || "300", 10)));

    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("image load error"));
      img.src = svgUrl;
    });

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff"; // белый фон
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = pngFileName;
      a.click();
      URL.revokeObjectURL(url);
    }, "image/png");

    URL.revokeObjectURL(svgUrl);
  }, [pngFileName, svgRef]);

  const disabled = !data;

  return (
    <div className="flex items-end gap-3 justify-self-end">
      <button
        type="button"
        className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        onClick={exportCSV}
        disabled={disabled}
      >
        Скачать CSV
      </button>
      <button
        type="button"
        className="rounded-lg bg-blue-50 px-4 py-2 text-blue-700 ring-1 ring-inset ring-blue-600/20 hover:bg-blue-100 disabled:opacity-50"
        onClick={exportPNG}
        disabled={disabled}
      >
        Скачать PNG
      </button>
    </div>
  );
}

