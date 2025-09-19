"use client";

import { forwardRef, useMemo } from "react";

// Короткие русские комментарии

type PerEmployeeItem = { userId: string; requests: number };
type AnalyticsSummaryResult = {
  range: { from: string; to: string; days: number };
  totals: {
    requests: number;
    imConversations: number;
    imMessages: number;
    complaintsRateAvg: number;
    messagesPerUserAvg: number;
  };
  perEmployee: PerEmployeeItem[];
};

export function AnalyticsCharts({
  data,
  svgRef,
}: {
  data: AnalyticsSummaryResult;
  svgRef: React.Ref<SVGSVGElement>;
}) {
  const top = useMemo<PerEmployeeItem[]>(() => {
    const sorted = [...data.perEmployee].sort((a, b) => b.requests - a.requests);
    return sorted.slice(0, 10);
  }, [data.perEmployee]);

  const max = top.length > 0 ? Math.max(...top.map((i) => i.requests)) : 1;

  const width = 820;
  const barH = 28;
  const gap = 10;
  const leftPad = 220;
  const rightPad = 24;
  const topPad = 10;
  const height = top.length * (barH + gap) + topPad;

  return (
    <div className="overflow-x-auto">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        height={height}
        role="img"
        aria-label="Гистограмма по сотрудникам"
      >
        {top.map((row, idx) => {
          const y = topPad + idx * (barH + gap);
          const w = Math.max(2, Math.round(((width - leftPad - rightPad) * row.requests) / max));
          return (
            <g key={row.userId} transform={`translate(0, ${y})`}>
              <text
                x={8}
                y={barH / 2}
                alignmentBaseline="middle"
                className="fill-gray-700"
                style={{ fontSize: 12, fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace" }}
              >
                {row.userId}
              </text>
              <rect
                x={leftPad}
                y={0}
                width={w}
                height={barH}
                rx={6}
                className="fill-blue-600"
              />
              <text
                x={leftPad + w + 8}
                y={barH / 2}
                alignmentBaseline="middle"
                className="fill-gray-800"
                style={{ fontSize: 12, fontWeight: 600 }}
              >
                {row.requests}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

