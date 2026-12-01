"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Smile,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  Camera,
  Trash2,
  History,
  ChevronLeft,
  ChevronRight,
  Calendar,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { EmotionCaptureModal } from "@/components/EmotionCaptureModal";
import { EmployeeEmotionHistoryModal } from "@/components/EmployeeEmotionHistoryModal";
import { api } from "@/lib/api";
import {
  RecognitionLog,
  EmotionSummary,
  Factory,
  Department,
  Employee,
} from "@/types/api";

export default function EmotionsPage() {
  const router = useRouter();
  const { user, token, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && (!token || !user)) {
      router.replace("/login");
    }
  }, [authLoading, token, user, router]);

  // Filter states
  const [search, setSearch] = useState("");
  const [factoryFilter, setFactoryFilter] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("");
  const [employeeFilter, setEmployeeFilter] = useState("");
  const [emotionFilter, setEmotionFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  // Reference lists
  const [factories, setFactories] = useState<Factory[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);

  // Data
  const [summary, setSummary] = useState<EmotionSummary | null>(null);
  const [logs, setLogs] = useState<RecognitionLog[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // Modals
  const [captureModalOpen, setCaptureModalOpen] = useState(false);
  const [historyTarget, setHistoryTarget] = useState<{ id: string; name: string } | null>(null);
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadMetadata = useCallback(async () => {
    try {
      const [facs, depts, emps] = await Promise.all([
        api.getFactories(),
        api.getDepartments(),
        api.getEmployees({ size: 100 }),
      ]);
      setFactories(facs);
      setDepartments(depts);
      setEmployees(emps.items || []);
    } catch {
      // Ignored
    }
  }, []);

  const loadEmotionData = useCallback(async () => {
    setLoading(true);
    try {
      const filterOpts = {
        factory_id: factoryFilter || undefined,
        department_id: departmentFilter || undefined,
        employee_id: employeeFilter || undefined,
        emotion: emotionFilter !== "all" ? emotionFilter : undefined,
        status: statusFilter !== "all" ? statusFilter : undefined,
        search: search.trim() || undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
      };

      const [sumRes, histRes] = await Promise.all([
        api.getEmotionSummary(filterOpts),
        api.getEmotionHistory({ ...filterOpts, page, size: 12 }),
      ]);

      setSummary(sumRes);
      setLogs(histRes.items);
      setTotal(histRes.total);
      setTotalPages(histRes.total_pages);
    } catch {
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, [
    factoryFilter,
    departmentFilter,
    employeeFilter,
    emotionFilter,
    statusFilter,
    search,
    startDate,
    endDate,
    page,
  ]);

  useEffect(() => {
    if (token) {
      loadMetadata();
    }
  }, [token, loadMetadata]);

  useEffect(() => {
    if (token) {
      loadEmotionData();
    }
  }, [token, loadEmotionData]);

  const filteredDepartments = factoryFilter
    ? departments.filter((d) => d.factory_id === factoryFilter)
    : departments;

  const applyQuickDate = (preset: "today" | "7d" | "all") => {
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
    } else {
      setStartDate("");
      setEndDate("");
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    setSearch("");
    setFactoryFilter("");
    setDepartmentFilter("");
    setEmployeeFilter("");
    setEmotionFilter("all");
    setStatusFilter("all");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const handleDeleteLog = async (logId: string) => {
    if (!confirm("Delete this emotion log record?")) return;
    try {
      await api.deleteEmotionLog(logId);
      setActionMessage({ type: "success", text: "Emotion log deleted." });
      loadEmotionData();
    } catch (err: unknown) {
      setActionMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete emotion log.",
      });
    }
  };

  const getEmotionBadgeStyle = (emo?: string) => {
    switch ((emo || "happy").toLowerCase()) {
      case "happy":
        return "bg-emerald-50 text-emerald-800 border-emerald-200";
      case "surprised":
        return "bg-sky-50 text-sky-800 border-sky-200";
      case "neutral":
        return "bg-slate-100 text-slate-700 border-slate-200";
      case "sad":
      case "stressed":
      case "angry":
        return "bg-rose-50 text-rose-800 border-rose-200";
      default:
        return "bg-gray-100 text-gray-700 border-gray-200";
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
              <Activity className="w-6 h-6 text-[#142D52]" />
              <span>Emotion Monitoring & Logs</span>
            </h1>
            <p className="text-xs text-[#64748B] mt-1">
              Real-time camera smile ingestion, kiosk logs, mood trends, and organizational filtering
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={loadEmotionData}
              className="px-3.5 py-2.5 bg-white border border-[#EAF0F8] text-[#142D52] rounded-xl text-xs font-semibold hover:bg-[#EAF0F8]/50 transition flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
            <button
              onClick={() => setCaptureModalOpen(true)}
              className="px-4 py-2.5 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center gap-2 shadow-xs"
            >
              <Camera className="w-4 h-4" />
              <span>Capture Smile / Log Entry</span>
            </button>
          </div>
        </div>

        {/* Alert */}
        {actionMessage && (
          <div
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center justify-between ${
              actionMessage.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            <span>{actionMessage.text}</span>
            <button onClick={() => setActionMessage(null)} className="text-[#64748B] hover:text-[#142D52]">
              Dismiss
            </button>
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-[#EAF0F8]/40 border border-[#EAF0F8] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Total Captures
            </span>
            <p className="text-2xl font-extrabold text-[#142D52]">{summary?.total_scans ?? 0}</p>
            <span className="text-[11px] text-[#64748B]">Filtered emotion logs</span>
          </div>

          <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/60 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Average Smile Score
            </span>
            <p className="text-2xl font-extrabold text-emerald-900">
              {summary ? `${summary.average_smile_score}%` : "0%"}
            </p>
            <span className="text-[11px] text-emerald-600 flex items-center gap-1">
              <Smile className="w-3 h-3" /> Across selected scope
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-[#EAF0F8]/40 border border-[#EAF0F8] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Positive Mood Rate
            </span>
            <p className="text-2xl font-extrabold text-[#142D52]">
              {summary ? `${summary.positive_rate}%` : "0%"}
            </p>
            <span className="text-[11px] text-[#64748B] flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
              {summary?.positive_count ?? 0} scans &ge; 60%
            </span>
          </div>

          <div className="p-5 rounded-2xl bg-amber-50/60 border border-amber-200/60 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Flagged Alerts
            </span>
            <p className="text-2xl font-extrabold text-amber-900">{summary?.flagged_count ?? 0}</p>
            <span className="text-[11px] text-amber-600 flex items-center gap-1">
              <AlertTriangle className="w-3 h-3" /> Low smile / stressed mood
            </span>
          </div>
        </div>

        {/* Emotion Distribution Pills */}
        {summary && Object.keys(summary.emotion_distribution).length > 0 && (
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 rounded-2xl bg-[#EAF0F8]/25 border border-[#EAF0F8]">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B] mr-2">
              Mood Breakdown:
            </span>
            {Object.entries(summary.emotion_distribution).map(([emoKey, count]) => (
              <button
                key={emoKey}
                onClick={() => {
                  setEmotionFilter(emotionFilter === emoKey ? "all" : emoKey);
                  setPage(1);
                }}
                className={`px-3 py-1 rounded-full text-xs font-semibold capitalize border transition ${
                  emotionFilter === emoKey
                    ? "ring-2 ring-[#142D52] " + getEmotionBadgeStyle(emoKey)
                    : getEmotionBadgeStyle(emoKey)
                }`}
              >
                {emoKey}: <span className="font-extrabold">{count}</span>
              </button>
            ))}
          </div>
        )}

        {/* Filter Bar */}
        <div className="p-4 rounded-2xl bg-gray-50/70 border border-[#EAF0F8] space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
              <input
                type="text"
                placeholder="Search Employee, ID, or Device..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
              />
            </div>

            {/* Factory */}
            <select
              value={factoryFilter}
              onChange={(e) => {
                setFactoryFilter(e.target.value);
                setDepartmentFilter("");
                setPage(1);
              }}
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
            >
              <option value="">All Factories</option>
              {factories.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>

            {/* Department */}
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
            >
              <option value="">All Departments</option>
              {filteredDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>

            {/* Employee */}
            <select
              value={employeeFilter}
              onChange={(e) => {
                setEmployeeFilter(e.target.value);
                setPage(1);
              }}
              className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
            >
              <option value="">All Employees</option>
              {employees.map((e) => (
                <option key={e.id} value={e.employee_id}>
                  {e.full_name} ({e.employee_id})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2.5">
              {/* Date Range */}
              <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#64748B]" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setPage(1);
                  }}
                  className="text-xs text-[#142D52] focus:outline-none"
                />
                <span className="text-xs text-[#64748B]">to</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setPage(1);
                  }}
                  className="text-xs text-[#142D52] focus:outline-none"
                />
              </div>

              {/* Quick Date Presets */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => applyQuickDate("today")}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#142D52] hover:bg-[#EAF0F8]"
                >
                  Today
                </button>
                <button
                  onClick={() => applyQuickDate("7d")}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#142D52] hover:bg-[#EAF0F8]"
                >
                  7 Days
                </button>
                <button
                  onClick={() => applyQuickDate("all")}
                  className="px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[11px] font-semibold text-[#64748B] hover:bg-[#EAF0F8]"
                >
                  All Time
                </button>
              </div>

              {/* Emotion */}
              <select
                value={emotionFilter}
                onChange={(e) => {
                  setEmotionFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
              >
                <option value="all">All Emotions</option>
                <option value="happy">Happy</option>
                <option value="neutral">Neutral</option>
                <option value="surprised">Surprised</option>
                <option value="sad">Sad</option>
                <option value="stressed">Stressed</option>
                <option value="angry">Angry</option>
              </select>

              {/* Status */}
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                className="px-3 py-1.5 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
              >
                <option value="all">All Statuses</option>
                <option value="verified">Verified</option>
                <option value="flagged">Flagged</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>

            <button
              onClick={handleResetFilters}
              className="px-3 py-1.5 text-xs text-[#64748B] hover:text-[#142D52] font-semibold"
            >
              Reset Filters
            </button>
          </div>
        </div>

        {/* History Table */}
        <div className="border border-[#EAF0F8] rounded-2xl overflow-hidden shadow-xs bg-white">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#EAF0F8]/50 text-[#64748B] font-semibold uppercase tracking-wider text-[11px] border-b border-[#EAF0F8]">
                <tr>
                  <th className="px-5 py-3.5">Timestamp</th>
                  <th className="px-5 py-3.5">Employee</th>
                  <th className="px-5 py-3.5">Factory & Dept</th>
                  <th className="px-5 py-3.5">Emotion</th>
                  <th className="px-5 py-3.5">Smile Score</th>
                  <th className="px-5 py-3.5">Method / Device</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAF0F8]">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-[#64748B]">
                      <div className="flex items-center justify-center gap-2">
                        <RefreshCw className="w-4 h-4 animate-spin text-[#142D52]" />
                        <span>Loading emotion monitoring logs...</span>
                      </div>
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-12 text-center text-[#64748B]">
                      No emotion logs found matching your filters. Click &quot;Capture Smile / Log Entry&quot; to record a scan.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#EAF0F8]/30 transition">
                      <td className="px-5 py-3.5 font-mono text-[11px] text-[#64748B] whitespace-nowrap">
                        {new Date(log.timestamp).toLocaleString()}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-bold text-[#142D52] block">{log.employee_name}</span>
                        <span className="font-mono text-[11px] text-[#64748B]">
                          ID: {log.employee_id}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="font-semibold text-[#142D52] block">
                          {log.factory_name || "—"}
                        </span>
                        <span className="text-[11px] text-[#64748B]">
                          {log.department_name || "—"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold capitalize border ${getEmotionBadgeStyle(
                            log.dominant_emotion
                          )}`}
                        >
                          {log.dominant_emotion || "happy"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2 min-w-[110px]">
                          <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                log.smile_score >= 60
                                  ? "bg-emerald-500"
                                  : log.smile_score >= 45
                                  ? "bg-amber-500"
                                  : "bg-rose-500"
                              }`}
                              style={{ width: `${Math.min(100, Math.max(0, log.smile_score))}%` }}
                            />
                          </div>
                          <span className="font-bold text-[#142D52] w-11 text-right">
                            {log.smile_score.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="uppercase text-[10px] font-bold text-[#142D52] block">
                          {log.verification_method || "face"}
                        </span>
                        <span className="font-mono text-[10px] text-[#64748B]">
                          {log.device_id || "KIOSK"}
                        </span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize ${
                            log.status === "verified"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : log.status === "flagged"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-red-50 text-red-800 border border-red-200"
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() =>
                              setHistoryTarget({
                                id: log.employee_uuid || log.employee_id,
                                name: log.employee_name,
                              })
                            }
                            title="View Employee Emotion Timeline"
                            className="p-1.5 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8] rounded-lg transition"
                          >
                            <History className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteLog(log.id)}
                            title="Delete Log"
                            className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {total > 0 && (
            <div className="px-5 py-3 border-t border-[#EAF0F8] bg-gray-50/50 flex items-center justify-between text-xs text-[#64748B]">
              <span>
                Showing page <strong className="text-[#142D52]">{page}</strong> of{" "}
                <strong className="text-[#142D52]">{totalPages}</strong> ({total} total logs)
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-[#EAF0F8] disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-1.5 rounded-lg border border-gray-200 bg-white hover:bg-[#EAF0F8] disabled:opacity-40"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {captureModalOpen && (
        <EmotionCaptureModal
          employees={employees}
          onCaptured={loadEmotionData}
          onClose={() => setCaptureModalOpen(false)}
        />
      )}

      {historyTarget && (
        <EmployeeEmotionHistoryModal
          employeeId={historyTarget.id}
          employeeName={historyTarget.name}
          onClose={() => setHistoryTarget(null)}
        />
      )}
    </div>
  );
}
