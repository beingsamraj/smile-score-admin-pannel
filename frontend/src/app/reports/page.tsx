"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  FileSpreadsheet,
  FileText,
  Download,
  RefreshCw,
  Search,
  Calendar,
  Smile,
  Users,
  ShieldAlert,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { api } from "@/lib/api";
import {
  ReportType,
  ExportFormat,
  ReportPreview,
  Factory,
  Department,
} from "@/types/api";

const REPORT_TYPES: {
  id: ReportType;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  {
    id: "smile_scores",
    title: "Smile Scores & Emotions",
    description: "Detailed emotion captures, smile score percentages, devices & statuses",
    icon: Smile,
  },
  {
    id: "attendance",
    title: "Workforce Attendance",
    description: "Biometric enrollment coverage, check-in counts, first & last scan times",
    icon: Users,
  },
  {
    id: "audit_logs",
    title: "System Audit Logs",
    description: "Security trail of admin logins, CRUD actions, transfers & exports",
    icon: ShieldAlert,
  },
];

export default function ReportsPage() {
  const router = useRouter();
  const { user, token, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && (!token || !user)) {
      router.replace("/login");
    }
  }, [authLoading, token, user, router]);

  const [reportType, setReportType] = useState<ReportType>("smile_scores");
  const [factoryFilter, setFactoryFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [search, setSearch] = useState("");

  const [factories, setFactories] = useState<Factory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  const [preview, setPreview] = useState<ReportPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [downloadingFormat, setDownloadingFormat] = useState<ExportFormat | null>(null);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadMeta = useCallback(async () => {
    try {
      const [facs, depts] = await Promise.all([
        api.getFactories(),
        api.getDepartments(),
      ]);
      setFactories(facs);
      setDepartments(depts);
    } catch {
      // Ignored
    }
  }, []);

  const loadPreview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getReportPreview({
        report_type: reportType,
        factory_id: factoryFilter || undefined,
        department_id: departmentFilter || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        search: search.trim() || undefined,
        limit: 50,
      });
      setPreview(res);
    } catch {
      setPreview(null);
    } finally {
      setLoading(false);
    }
  }, [reportType, factoryFilter, departmentFilter, startDate, endDate, search]);

  useEffect(() => {
    if (token) loadMeta();
  }, [token, loadMeta]);

  useEffect(() => {
    if (token) loadPreview();
  }, [token, loadPreview]);

  const filteredDepartments = factoryFilter
    ? departments.filter((d) => d.factory_id === factoryFilter)
    : departments;

  const handleDownload = async (format: ExportFormat) => {
    setDownloadingFormat(format);
    setStatusMessage(null);
    try {
      const filename = await api.downloadReport({
        report_type: reportType,
        export_format: format,
        factory_id: factoryFilter || undefined,
        department_id: departmentFilter || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        search: search.trim() || undefined,
      });
      setStatusMessage({
        type: "success",
        text: `Downloaded ${filename} successfully!`,
      });
    } catch (err: unknown) {
      setStatusMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to export report.",
      });
    } finally {
      setDownloadingFormat(null);
    }
  };

  const applyQuickDate = (preset: "today" | "7d" | "30d" | "all") => {
    const today = new Date();
    const fmt = (d: Date) => d.toISOString().split("T")[0];
    if (preset === "today") {
      const t = fmt(today);
      setStartDate(t);
      setEndDate(t);
    } else if (preset === "7d") {
      const past = new Date();
      past.setDate(today.getDate() - 6);
      setStartDate(fmt(past));
      setEndDate(fmt(today));
    } else if (preset === "30d") {
      const past = new Date();
      past.setDate(today.getDate() - 29);
      setStartDate(fmt(past));
      setEndDate(fmt(today));
    } else {
      setStartDate("");
      setEndDate("");
    }
  };

  return (
    <div className="min-h-screen bg-white text-[#142D52] flex flex-col lg:flex-row">
      <AdminSidebar backendStatus="online" />

      <main className="flex-1 p-6 lg:p-10 space-y-7 overflow-y-auto max-w-7xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EAF0F8] pb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#142D52] flex items-center gap-2.5">
              <FileSpreadsheet className="w-6 h-6 text-[#142D52]" />
              <span>Reports & Exports Center</span>
            </h1>
            <p className="text-xs text-[#64748B] mt-1">
              Generate, preview, and download formatted PDF, Excel (.xlsx), and CSV operational reports
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => handleDownload("pdf")}
              disabled={downloadingFormat !== null}
              className="px-4 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-semibold hover:bg-rose-700 transition flex items-center gap-2 shadow-xs disabled:opacity-50"
            >
              {downloadingFormat === "pdf" ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <FileText className="w-4 h-4" />
              )}
              <span>Download PDF</span>
            </button>

            <button
              onClick={() => handleDownload("excel")}
              disabled={downloadingFormat !== null}
              className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700 transition flex items-center gap-2 shadow-xs disabled:opacity-50"
            >
              {downloadingFormat === "excel" ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <FileSpreadsheet className="w-4 h-4" />
              )}
              <span>Download Excel</span>
            </button>

            <button
              onClick={() => handleDownload("csv")}
              disabled={downloadingFormat !== null}
              className="px-4 py-2.5 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center gap-2 shadow-xs disabled:opacity-50"
            >
              {downloadingFormat === "csv" ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        {/* Status Message */}
        {statusMessage && (
          <div
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center justify-between ${
              statusMessage.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {statusMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button
              onClick={() => setStatusMessage(null)}
              className="text-[#64748B] hover:text-[#142D52]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Report Type Selector Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {REPORT_TYPES.map((rt) => {
            const Icon = rt.icon;
            const active = reportType === rt.id;
            return (
              <button
                key={rt.id}
                onClick={() => setReportType(rt.id)}
                className={`p-5 rounded-2xl border-2 text-left transition flex items-start gap-3.5 ${
                  active
                    ? "border-[#142D52] bg-[#EAF0F8]/55 shadow-sm"
                    : "border-[#EAF0F8] bg-white hover:border-[#142D52]/40"
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                    active ? "bg-[#142D52] text-white" : "bg-[#EAF0F8] text-[#142D52]"
                  }`}
                >
                  <Icon className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[#142D52]">{rt.title}</h3>
                  <p className="text-[11px] text-[#64748B] mt-1 leading-relaxed">
                    {rt.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="p-4 rounded-2xl bg-gray-50/70 border border-[#EAF0F8] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                placeholder="Search keyword, ID, or action..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
              />
            </div>

            <select
              disabled={reportType === "audit_logs"}
              value={factoryFilter}
              onChange={(e) => {
                setFactoryFilter(e.target.value);
                setDepartmentFilter("");
              }}
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52] disabled:opacity-50"
            >
              <option value="">All Factories</option>
              {factories.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            <select
              disabled={reportType === "audit_logs"}
              value={departmentFilter}
              onChange={(e) => setDepartmentFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52] disabled:opacity-50"
            >
              <option value="">All Departments</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="text-[11px] text-[#142D52] focus:outline-none w-full"
              />
              <span className="text-[11px] text-[#64748B]">–</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="text-[11px] text-[#142D52] focus:outline-none w-full"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => applyQuickDate("today")}
                className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#142D52] hover:bg-[#EAF0F8]"
              >
                Today
              </button>
              <button
                onClick={() => applyQuickDate("7d")}
                className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#142D52] hover:bg-[#EAF0F8]"
              >
                Last 7 Days
              </button>
              <button
                onClick={() => applyQuickDate("30d")}
                className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#142D52] hover:bg-[#EAF0F8]"
              >
                Last 30 Days
              </button>
              <button
                onClick={() => applyQuickDate("all")}
                className="px-2.5 py-1 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#64748B] hover:bg-[#EAF0F8]"
              >
                All Time
              </button>
            </div>

            <button
              onClick={loadPreview}
              className="px-3 py-1 text-xs font-semibold text-[#142D52] hover:underline flex items-center gap-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh Preview</span>
            </button>
          </div>
        </div>

        {/* Live Report Preview Table */}
        <div className="border border-[#EAF0F8] rounded-2xl overflow-hidden bg-white shadow-xs">
          <div className="px-5 py-4 border-b border-[#EAF0F8] bg-[#EAF0F8]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#142D52]">
                {preview?.title || "Report Preview"}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {preview?.subtitle || "Preparing live preview..."}
              </p>
            </div>
            <span className="px-3 py-1 rounded-full bg-white border border-[#EAF0F8] text-xs font-bold text-[#142D52] self-start">
              {preview?.total_rows ?? 0} Total Rows Ready to Export
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EAF0F8]/50 text-[#64748B] font-semibold uppercase tracking-wider text-[11px] border-b border-[#EAF0F8]">
                <tr>
                  {(preview?.columns || []).map((col) => (
                    <th key={col} className="px-4 py-3 whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAF0F8]">
                {loading ? (
                  <tr>
                    <td
                      colSpan={Math.max(1, preview?.columns.length || 5)}
                      className="px-6 py-12 text-center text-[#64748B]"
                    >
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-[#142D52]" />
                        <span>Loading live report preview...</span>
                      </div>
                    </td>
                  </tr>
                ) : !preview || preview.rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={Math.max(1, preview?.columns.length || 5)}
                      className="px-6 py-12 text-center text-[#64748B]"
                    >
                      No records match the current report filters.
                    </td>
                  </tr>
                ) : (
                  preview.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[#EAF0F8]/25 transition">
                      {row.map((cell, cIdx) => (
                        <td
                          key={cIdx}
                          className="px-4 py-3 text-[#142D52] whitespace-nowrap max-w-[280px] truncate"
                          title={cell === null ? "" : String(cell)}
                        >
                          {cell === null || cell === "" ? "—" : String(cell)}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </main>
    </div>
  );
}
