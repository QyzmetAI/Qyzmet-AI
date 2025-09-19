"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiClient } from "../../lib/apiClient";
import { ExportButtons } from "../../features/analytics/ExportButtons";
import { AnalyticsCharts } from "../../features/analytics/Charts";

// Короткие русские комментарии

type AnalyticsSummaryResult = {
  range: { from: string; to: string; days: number };
  totals: {
    requests: number;
    imConversations: number;
    imMessages: number;
    complaintsRateAvg: number; // 0..1
    messagesPerUserAvg: number;
  };
  perEmployee: { userId: string; requests: number }[];
};

const formatDateInput = (d: Date) => d.toISOString().slice(0, 10);

export default function AnalyticsPage() {
  const today = useMemo(() => new Date(), []);
  const weekAgo = useMemo(() => new Date(Date.now() - 6 * 24 * 60 * 60 * 1000), []);

  const [from, setFrom] = useState<string>(formatDateInput(weekAgo));
  const [to, setTo] = useState<string>(formatDateInput(today));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<AnalyticsSummaryResult | null>(null);

  const chartRef = useRef<SVGSVGElement | null>(null);

  const fetchSummary = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiClient.get<AnalyticsSummaryResult>("/api/analytics/summary", {
        params: { from, to },
      });
      setData(res.data);
    } catch (e) {
      setError("Не удалось загрузить сводку");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main className="mx-auto max-w-5xl space-y-8 px-6 py-12">
      <section className="rounded-2xl bg-white p-10 shadow-xl">
        <h1 className="m-0 text-2xl font-semibold">Аналитика</h1>
        <p className="m-0 text-gray-600">Сводные метрики за период</p>

        <div className="mt-6 grid gap-4 sm:grid-cols-[1fr_auto_auto_auto]">
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">С даты</span>
            <input
              type="date"
              className="rounded-lg border border-gray-300 px-3 py-2"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-sm text-gray-600">По дату</span>
            <input
              type="date"
              className="rounded-lg border border-gray-300 px-3 py-2"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
          <button
            className="self-end rounded-lg bg-blue-600 px-4 py-2 font-medium text-white hover:bg-blue-700"
            onClick={fetchSummary}
            disabled={loading}
          >
            {loading ? "Загрузка..." : "Обновить"}
          </button>
          <ExportButtons data={data} svgRef={chartRef} csvFileName={`analytics_${from}_${to}.csv`} pngFileName={`analytics_${from}_${to}.png`} />
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700">{error}</div>
        )}

        {data && (
          <div className="mt-8">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <MetricCard label="Запросов (LLM)" value={data.totals.requests} />
              <MetricCard label="IM бесед" value={data.totals.imConversations} />
              <MetricCard label="IM сообщений" value={data.totals.imMessages} />
              <MetricCard
                label="Жалобы, средн."
                value={`${Math.round(data.totals.complaintsRateAvg * 100)}%`}
              />
            </div>

            <div className="mt-10">
              <h2 className="mb-3 text-lg font-semibold">Сообщения по сотрудникам (топ-10)</h2>
              <AnalyticsCharts data={data} svgRef={chartRef} />
            </div>

            <div className="mt-10">
              <h2 className="mb-3 text-lg font-semibold">Таблица (все сотрудники)</h2>
              <EmployeeTable items={data.perEmployee} />
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

function MetricCard({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-gray-900">{value}</div>
    </div>
  );
}

function EmployeeTable({ items }: { items: { userId: string; requests: number }[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="min-w-full divide-y divide-gray-200">
        <thead>
          <tr className="bg-gray-50 text-left text-sm font-medium text-gray-600">
            <th className="px-4 py-2">Пользователь</th>
            <th className="px-4 py-2">Сообщений</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((row) => (
            <tr key={row.userId} className="text-sm">
              <td className="px-4 py-2 font-mono text-gray-800">{row.userId}</td>
              <td className="px-4 py-2">{row.requests}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

