"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  Smile,
  TrendingUp,
  TrendingDown,
  Building2,
  Network,
  AlertTriangle,
  Award,
  RefreshCw,
  Users,
  Calendar,
  ArrowUpRight,
} from "lucide-react";
import { api } from "@/lib/api";
import { DashboardAnalytics, Factory } from "@/types/api";

export const SmileAnalyticsView: React.FC = () => {
  const [period, setPeriod] = useState<"daily" | "weekly" | "monthly">("daily");
  const [factoryFilter, setFactoryFilter] = useState<string>("");
  const [factories, setFactories] = useState<Factory[]>([]);
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const loadFactories = useCallback(async () => {
    try {
      const facs = await api.getFactories();
      setFactories(facs);
    } catch {
      // Ignored
    }
  }, []);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getDashboardAnalytics(period, factoryFilter || undefined);
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [period, factoryFilter]);

  useEffect(() => {
    loadFactories();
  }, [loadFactories]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  // SVG Chart Geometry
  const chartW = 720;
  const chartH = 220;
  const padL = 38;
  const padR = 16;
  const padT = 18;
  const padB = 34;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const series = data?.trend_series || [];
  const points = series.map((pt, idx) => {
    const x =
      series.length > 1
        ? padL + (idx / (series.length - 1)) * innerW
        : padL + innerW / 2;
    const clampedScore = Math.max(0, Math.min(100, pt.average_score));
    const y = padT + innerH - (clampedScore / 100) * innerH;
    return { x, y, ...pt };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(" ");

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${points[0].x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`
      : "";

  const targetY = padT + innerH - 0.7 * innerH; // 70% target line

  const enrollmentRate =
    data && data.total_employees > 0
      ? Math.round((data.enrolled_employees / data.total_employees) * 100)
      : 0;

  return (
    <div className="space-y-6">
      {/* Controls Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#EAF0F8]/35 p-4 rounded-2xl border border-[#EAF0F8]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-white p-1 border border-gray-200 shadow-2xs">
            {(
              [
                { id: "daily", label: "Daily (14d)" },
                { id: "weekly", label: "Weekly (8w)" },
                { id: "monthly", label: "Monthly (6m)" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setPeriod(opt.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 ${
                  period === opt.id
                    ? "bg-[#142D52] text-white shadow-2xs"
                    : "text-[#64748B] hover:text-[#142D52]"
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            ))}
          </div>

          <select
            value={factoryFilter}
            onChange={(e) => setFactoryFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-[#142D52]"
          >
            <option value="">All Factories</option>
            {factories.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name} ({f.factory_code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/emotions"
            className="px-3.5 py-2 bg-white border border-[#142D52]/20 text-[#142D52] rounded-xl text-xs font-semibold hover:bg-[#EAF0F8]/60 transition flex items-center gap-1.5"
          >
            <span>Open Emotion Logs</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
          <button
            onClick={loadAnalytics}
            className="px-3.5 py-2 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center gap-1.5"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards (6 cards) */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <div className="p-4 rounded-2xl bg-[#142D52] text-white space-y-1 shadow-sm">
          <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
            Period Smile Index
          </span>
          <div className="flex items-baseline gap-2">
            <p className="text-2xl font-extrabold">
              {data ? `${data.period_average_score}%` : "0%"}
            </p>
            {data && data.trend_delta !== 0 && (
              <span
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                  data.trend_delta > 0
                    ? "bg-emerald-500/25 text-emerald-300"
                    : "bg-rose-500/25 text-rose-300"
                }`}
              >
                {data.trend_delta > 0 ? "+" : ""}
                {data.trend_delta}%
              </span>
            )}
          </div>
          <span className="text-[10px] text-blue-200/80 block">
            {data?.total_scans ?? 0} scans in window
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
            Daily Average (24h)
          </span>
          <p className="text-2xl font-extrabold text-emerald-950">
            {data ? `${data.daily_average_score}%` : "0%"}
          </p>
          <span className="text-[10px] text-emerald-700">Today&apos;s smile index</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#EAF0F8]/50 border border-[#EAF0F8] space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Weekly Average (7d)
          </span>
          <p className="text-2xl font-extrabold text-[#142D52]">
            {data ? `${data.weekly_average_score}%` : "0%"}
          </p>
          <span className="text-[10px] text-[#64748B]">Rolling 7-day average</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#EAF0F8]/50 border border-[#EAF0F8] space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Monthly Average (30d)
          </span>
          <p className="text-2xl font-extrabold text-[#142D52]">
            {data ? `${data.monthly_average_score}%` : "0%"}
          </p>
          <span className="text-[10px] text-[#64748B]">Positive rate: {data?.positive_rate ?? 0}%</span>
        </div>

        <div className="p-4 rounded-2xl bg-[#EAF0F8]/50 border border-[#EAF0F8] space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#64748B]">
            Biometric Coverage
          </span>
          <p className="text-2xl font-extrabold text-[#142D52]">{enrollmentRate}%</p>
          <span className="text-[10px] text-[#64748B] flex items-center gap-1">
            <Users className="w-3 h-3" />
            {data?.enrolled_employees ?? 0}/{data?.total_employees ?? 0} enrolled
          </span>
        </div>

        <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800">
            Low-Score Alerts
          </span>
          <p className="text-2xl font-extrabold text-amber-950">
            {data?.flagged_alerts_count ?? 0}
          </p>
          <span className="text-[10px] text-amber-700 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" /> Score &lt; 50% or flagged
          </span>
        </div>
      </div>

      {/* Main Analytics Row: Trend Chart + Factory Comparison */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Smile Score Trend Chart (7 cols) */}
        <div className="lg:col-span-7 p-5 rounded-2xl border border-[#EAF0F8] bg-white shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#142D52] flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-[#142D52]" />
                <span>
                  {period === "daily"
                    ? "Daily Smile Score Trend (Last 14 Days)"
                    : period === "weekly"
                    ? "Weekly Smile Score Trend (Last 8 Weeks)"
                    : "Monthly Smile Score Trend (Last 6 Months)"}
                </span>
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Average workforce happiness trajectory vs. 70% target benchmark
              </p>
            </div>
            {hoveredIdx !== null && points[hoveredIdx] && (
              <div className="px-3 py-1.5 rounded-xl bg-[#EAF0F8] text-xs font-semibold text-[#142D52]">
                {points[hoveredIdx].label}:{" "}
                <span className="font-extrabold">{points[hoveredIdx].average_score}%</span> (
                {points[hoveredIdx].scan_count} scans)
              </div>
            )}
          </div>

          {points.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#64748B]">
              No trend data available yet.
            </div>
          ) : (
            <div className="w-full overflow-x-auto">
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto min-w-[480px]">
                <defs>
                  <linearGradient id="smileGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#142D52" stopOpacity="0.28" />
                    <stop offset="100%" stopColor="#142D52" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Grid Lines (0, 25, 50, 75, 100) */}
                {[0, 25, 50, 75, 100].map((val) => {
                  const gy = padT + innerH - (val / 100) * innerH;
                  return (
                    <g key={val}>
                      <line
                        x1={padL}
                        y1={gy}
                        x2={chartW - padR}
                        y2={gy}
                        stroke="#E2E8F0"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padL - 8}
                        y={gy + 4}
                        textAnchor="end"
                        className="fill-[#64748B] text-[10px]"
                      >
                        {val}%
                      </text>
                    </g>
                  );
                })}

                {/* 70% Target Line */}
                <line
                  x1={padL}
                  y1={targetY}
                  x2={chartW - padR}
                  y2={targetY}
                  stroke="#10B981"
                  strokeWidth="1.2"
                  strokeDasharray="5 4"
                />
                <text
                  x={chartW - padR}
                  y={targetY - 5}
                  textAnchor="end"
                  className="fill-emerald-600 text-[9px] font-bold"
                >
                  70% Target
                </text>

                {/* Area & Line */}
                {areaPath && <path d={areaPath} fill="url(#smileGrad)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#142D52"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Points & X Labels */}
                {points.map((p, idx) => {
                  const showLabel =
                    points.length <= 8 || idx % 2 === 0 || idx === points.length - 1;
                  return (
                    <g
                      key={p.date_key}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={hoveredIdx === idx ? 5.5 : p.scan_count > 0 ? 3.8 : 2.5}
                        fill={p.scan_count > 0 ? "#142D52" : "#CBD5E1"}
                        stroke="#FFFFFF"
                        strokeWidth="1.5"
                      />
                      {showLabel && (
                        <text
                          x={p.x}
                          y={chartH - 10}
                          textAnchor="middle"
                          className="fill-[#64748B] text-[9.5px]"
                        >
                          {p.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* Factory-Wise Comparison (5 cols) */}
        <div className="lg:col-span-5 p-5 rounded-2xl border border-[#EAF0F8] bg-white shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-[#142D52] flex items-center gap-2">
                <Building2 className="w-4 h-4 text-[#142D52]" />
                <span>Factory-Wise Comparison</span>
              </h3>
              <p className="text-[11px] text-[#64748B]">
                Smile Score index and scan volume by plant
              </p>
            </div>
          </div>

          {!data || data.factory_comparison.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              No factories configured yet.
            </div>
          ) : (
            <div className="space-y-3.5 max-h-[250px] overflow-y-auto pr-1">
              {data.factory_comparison.map((fac) => (
                <div
                  key={fac.factory_id}
                  className="p-3 rounded-xl border border-[#EAF0F8] bg-[#EAF0F8]/20 space-y-2"
                >
                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <span className="font-bold text-[#142D52]">{fac.factory_name}</span>
                      <span className="ml-1.5 font-mono text-[10px] text-[#64748B]">
                        ({fac.factory_code})
                      </span>
                    </div>
                    <span className="font-extrabold text-[#142D52]">
                      {fac.average_smile_score}%
                    </span>
                  </div>

                  <div className="h-2 bg-gray-200/70 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        fac.average_smile_score >= 70
                          ? "bg-emerald-500"
                          : fac.average_smile_score >= 50
                          ? "bg-[#142D52]"
                          : fac.scan_count === 0
                          ? "bg-gray-300"
                          : "bg-rose-500"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, fac.average_smile_score))}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-[10px] text-[#64748B]">
                    <span>
                      {fac.employee_count} employees • {fac.scan_count} scans
                    </span>
                    <span>
                      Positive: {fac.positive_rate}% • Flagged:{" "}
                      <strong className={fac.flagged_count > 0 ? "text-amber-700" : ""}>
                        {fac.flagged_count}
                      </strong>
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Department Trends Table */}
      <div className="border border-[#EAF0F8] rounded-2xl overflow-hidden bg-white shadow-2xs">
        <div className="px-5 py-4 border-b border-[#EAF0F8] flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#142D52] flex items-center gap-2">
              <Network className="w-4 h-4 text-[#142D52]" />
              <span>Department Trends</span>
            </h3>
            <p className="text-[11px] text-[#64748B]">
              Comparative Smile Score performance and change vs. prior {period} period
            </p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#EAF0F8]/50 text-[#64748B] font-semibold uppercase tracking-wider text-[11px] border-b border-[#EAF0F8]">
              <tr>
                <th className="px-5 py-3">Department</th>
                <th className="px-5 py-3">Factory</th>
                <th className="px-5 py-3">Scans</th>
                <th className="px-5 py-3">Avg Smile Score</th>
                <th className="px-5 py-3">Positive Rate</th>
                <th className="px-5 py-3 text-right">Period Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EAF0F8]">
              {!data || data.department_trends.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-[#64748B]">
                    No department records available.
                  </td>
                </tr>
              ) : (
                data.department_trends.map((dept) => (
                  <tr key={dept.department_id} className="hover:bg-[#EAF0F8]/25 transition">
                    <td className="px-5 py-3 font-bold text-[#142D52]">{dept.department_name}</td>
                    <td className="px-5 py-3 text-[#64748B]">{dept.factory_name}</td>
                    <td className="px-5 py-3 font-mono font-semibold">{dept.scan_count}</td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2 max-w-[150px]">
                        <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              dept.average_smile_score >= 70
                                ? "bg-emerald-500"
                                : dept.average_smile_score >= 50
                                ? "bg-[#142D52]"
                                : "bg-amber-500"
                            }`}
                            style={{ width: `${dept.average_smile_score}%` }}
                          />
                        </div>
                        <span className="font-bold text-[#142D52] w-11 text-right">
                          {dept.average_smile_score}%
                        </span>
                      </div>
                    </td>
                    <td className="px-5 py-3 text-[#64748B]">{dept.positive_rate}%</td>
                    <td className="px-5 py-3 text-right">
                      {dept.trend_delta > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 font-bold text-[11px]">
                          <TrendingUp className="w-3 h-3" />+{dept.trend_delta}%
                        </span>
                      ) : dept.trend_delta < 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 text-rose-700 font-bold text-[11px]">
                          <TrendingDown className="w-3 h-3" />
                          {dept.trend_delta}%
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#64748B]">No change</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Grid: Low-Score Alerts & Top Performers */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Low-Score Alerts */}
        <div className="p-5 rounded-2xl border border-amber-200/80 bg-amber-50/20 space-y-3.5">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#142D52] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              <span>Low-Score & Wellness Alerts</span>
            </h3>
            <Link
              href="/emotions"
              className="text-[11px] font-semibold text-[#142D52] hover:underline"
            >
              View All Logs
            </Link>
          </div>

          {!data || data.low_score_alerts.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] bg-white rounded-xl border border-[#EAF0F8]">
              No low-score or stressed mood alerts in this period.
            </div>
          ) : (
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {data.low_score_alerts.map((al) => (
                <div
                  key={al.log_id}
                  className="p-3 rounded-xl bg-white border border-amber-200/70 flex items-center justify-between gap-3"
                >
                  <div>
                    <span className="text-xs font-bold text-[#142D52] block">
                      {al.employee_name}{" "}
                      <span className="font-mono text-[10px] text-[#64748B]">
                        ({al.employee_id})
                      </span>
                    </span>
                    <span className="text-[11px] text-[#64748B]">
                      {al.factory_name || "—"} • {al.department_name || "—"} •{" "}
                      {new Date(al.timestamp).toLocaleDateString()}
                    </span>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-800 border border-rose-200 text-[11px] font-bold">
                      {al.smile_score.toFixed(1)}% ({al.dominant_emotion})
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Positive Performers */}
        <div className="p-5 rounded-2xl border border-[#EAF0F8] bg-white space-y-3.5 shadow-2xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#142D52] flex items-center gap-2">
              <Award className="w-4 h-4 text-emerald-600" />
              <span>Top Smile Score Leaders</span>
            </h3>
            <span className="text-[11px] text-[#64748B]">Highest period averages</span>
          </div>

          {!data || data.top_performers.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#64748B] bg-[#EAF0F8]/20 rounded-xl border border-[#EAF0F8]">
              Capture smile scans in Emotion Monitoring to populate leaderboard.
            </div>
          ) : (
            <div className="space-y-2">
              {data.top_performers.map((tp, index) => (
                <div
                  key={tp.employee_id}
                  className="p-3 rounded-xl border border-[#EAF0F8] bg-[#EAF0F8]/20 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-full bg-[#142D52] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      #{index + 1}
                    </div>
                    <div>
                      <span className="text-xs font-bold text-[#142D52] block">
                        {tp.employee_name}
                      </span>
                      <span className="text-[11px] text-[#64748B]">
                        {tp.factory_name || "—"} • {tp.department_name || "—"} ({tp.scan_count} scans)
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-emerald-700 font-extrabold text-sm">
                    <Smile className="w-4 h-4" />
                    <span>{tp.average_smile_score}%</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
