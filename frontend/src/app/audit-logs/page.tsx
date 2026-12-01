"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  ShieldCheck,
  History,
  UserPlus,
  RefreshCw,
  Search,
  Calendar,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Edit2,
  Power,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Lock,
  FileSpreadsheet,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { AdminSidebar } from "@/components/AdminSidebar";
import { AdminAccountModal } from "@/components/AdminAccountModal";
import { AdminResetPasswordModal } from "@/components/AdminResetPasswordModal";
import { api } from "@/lib/api";
import {
  AuditLogItem,
  SecuritySummary,
  AdminAccount,
} from "@/types/api";

export default function AuditLogsSecurityPage() {
  const router = useRouter();
  const { user, token, isLoading: authLoading } = useAuth();

  useEffect(() => {
    if (!authLoading && (!token || !user)) {
      router.replace("/login");
    }
  }, [authLoading, token, user, router]);

  const isSuperadmin = user?.role === "superadmin";

  const [activeTab, setActiveTab] = useState<"audits" | "admins">("audits");
  const [summary, setSummary] = useState<SecuritySummary | null>(null);

  // Audit logs state
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [availableActions, setAvailableActions] = useState<string[]>([]);
  const [actionFilter, setActionFilter] = useState("all");
  const [adminFilter, setAdminFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingLogs, setLoadingLogs] = useState(true);

  // Admin management state
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [loadingAdmins, setLoadingAdmins] = useState(false);
  const [adminSearch, setAdminSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAdmin, setEditingAdmin] = useState<AdminAccount | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);

  const [statusMsg, setStatusMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadSummary = useCallback(async () => {
    try {
      const s = await api.getSecuritySummary();
      setSummary(s);
    } catch {
      // Ignored
    }
  }, []);

  const loadAuditLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await api.getAuditLogs({
        action: actionFilter !== "all" ? actionFilter : undefined,
        admin_id: adminFilter !== "all" ? adminFilter : undefined,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        search: search.trim() || undefined,
        page,
        size: 15,
      });
      setLogs(res.items);
      setTotal(res.total);
      setTotalPages(res.total_pages);
      setAvailableActions(res.available_actions || []);
    } catch {
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  }, [actionFilter, adminFilter, startDate, endDate, search, page]);

  const loadAdmins = useCallback(async () => {
    if (!isSuperadmin) return;
    setLoadingAdmins(true);
    try {
      const list = await api.getAdmins(adminSearch.trim() || undefined);
      setAdmins(list);
    } catch {
      setAdmins([]);
    } finally {
      setLoadingAdmins(false);
    }
  }, [isSuperadmin, adminSearch]);

  useEffect(() => {
    if (token) {
      loadSummary();
      loadAuditLogs();
      if (isSuperadmin) {
        loadAdmins();
      }
    }
  }, [token, isSuperadmin, loadSummary, loadAuditLogs, loadAdmins]);

  const handleToggleAdminStatus = async (adm: AdminAccount) => {
    try {
      await api.toggleAdminStatus(adm.id, !adm.is_active);
      setStatusMsg({
        type: "success",
        text: `Admin '${adm.username}' ${!adm.is_active ? "activated" : "deactivated"}.`,
      });
      loadAdmins();
      loadSummary();
      loadAuditLogs();
    } catch (err: unknown) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to toggle admin status.",
      });
    }
  };

  const handleDeleteAdmin = async (adm: AdminAccount) => {
    if (!confirm(`Delete administrator account '${adm.username}'?`)) return;
    try {
      await api.deleteAdmin(adm.id);
      setStatusMsg({
        type: "success",
        text: `Deleted administrator '${adm.username}'.`,
      });
      loadAdmins();
      loadSummary();
      loadAuditLogs();
    } catch (err: unknown) {
      setStatusMsg({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete admin.",
      });
    }
  };

  const getActionBadgeClass = (act: string) => {
    const upper = act.toUpperCase();
    if (upper.includes("DELETE") || upper.includes("FAIL")) {
      return "bg-rose-50 text-rose-800 border-rose-200";
    }
    if (upper.includes("CREATE") || upper.includes("ENROLL") || upper.includes("SUCCESS")) {
      return "bg-emerald-50 text-emerald-800 border-emerald-200";
    }
    if (upper.includes("UPDATE") || upper.includes("TRANSFER") || upper.includes("RESET") || upper.includes("TOGGLE")) {
      return "bg-amber-50 text-amber-800 border-amber-200";
    }
    return "bg-[#EAF0F8] text-[#142D52] border-[#D2E1F1]";
  };

  return (
    <div className="min-h-screen bg-white text-[#142D52] flex flex-col lg:flex-row">
      <AdminSidebar backendStatus="online" />

      <main className="flex-1 p-6 lg:p-10 space-y-7 overflow-y-auto max-w-7xl">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EAF0F8] pb-6">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#142D52] flex items-center gap-2.5">
              <ShieldCheck className="w-6 h-6 text-[#142D52]" />
              <span>Audit Logs & Security Center</span>
            </h1>
            <p className="text-xs text-[#64748B] mt-1">
              System-wide security trail, administrator access controls, and role management
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/reports"
              className="px-3.5 py-2.5 bg-white border border-[#EAF0F8] text-[#142D52] rounded-xl text-xs font-semibold hover:bg-[#EAF0F8]/50 transition flex items-center gap-1.5"
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Export Audit Reports</span>
            </Link>
            {isSuperadmin && (
              <button
                onClick={() => {
                  setEditingAdmin(null);
                  setModalOpen(true);
                }}
                className="px-4 py-2.5 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center gap-2 shadow-xs"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Admin User</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Banner */}
        {statusMsg && (
          <div
            className={`p-3.5 rounded-xl text-xs font-medium flex items-center justify-between ${
              statusMsg.type === "success"
                ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                : "bg-red-50 text-red-800 border border-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {statusMsg.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 text-red-600" />
              )}
              <span>{statusMsg.text}</span>
            </div>
            <button
              onClick={() => setStatusMsg(null)}
              className="text-[#64748B] hover:text-[#142D52]"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Security KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl bg-[#EAF0F8]/40 border border-[#EAF0F8] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Total Audit Events
            </span>
            <p className="text-2xl font-extrabold text-[#142D52]">
              {summary?.total_audit_events ?? "—"}
            </p>
            <span className="text-[11px] text-[#64748B]">Recorded system actions</span>
          </div>

          <div className="p-5 rounded-2xl bg-emerald-50/60 border border-emerald-200/60 space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              Events Today
            </span>
            <p className="text-2xl font-extrabold text-emerald-900">
              {summary?.events_today ?? "—"}
            </p>
            <span className="text-[11px] text-emerald-600">Since midnight UTC</span>
          </div>

          <div className="p-5 rounded-2xl bg-[#EAF0F8]/40 border border-[#EAF0F8] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Logins Today
            </span>
            <p className="text-2xl font-extrabold text-[#142D52]">
              {summary?.login_events_today ?? "—"}
            </p>
            <span className="text-[11px] text-[#64748B]">Authenticated sessions</span>
          </div>

          <div className="p-5 rounded-2xl bg-[#EAF0F8]/40 border border-[#EAF0F8] space-y-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
              Active Admins
            </span>
            <p className="text-2xl font-extrabold text-[#142D52]">
              {summary ? `${summary.active_admins}/${summary.total_admins}` : "—"}
            </p>
            <span className="text-[11px] text-[#64748B]">
              {summary?.superadmin_count ?? 0} superadmin(s)
            </span>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-[#EAF0F8] gap-6">
          <button
            onClick={() => setActiveTab("audits")}
            className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
              activeTab === "audits"
                ? "border-[#142D52] text-[#142D52]"
                : "border-transparent text-[#64748B] hover:text-[#142D52]"
            }`}
          >
            <History className="w-4 h-4" />
            <span>Audit Logs Viewer</span>
          </button>

          <button
            onClick={() => setActiveTab("admins")}
            className={`pb-3 text-sm font-semibold flex items-center gap-2 border-b-2 transition ${
              activeTab === "admins"
                ? "border-[#142D52] text-[#142D52]"
                : "border-transparent text-[#64748B] hover:text-[#142D52]"
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Admin User Management</span>
          </button>
        </div>

        {/* TAB 1: AUDIT LOGS VIEWER */}
        {activeTab === "audits" && (
          <div className="space-y-4">
            {/* Filters */}
            <div className="p-4 rounded-2xl bg-gray-50/70 border border-[#EAF0F8] space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                  <input
                    type="text"
                    placeholder="Search action, details, IP, or admin..."
                    value={search}
                    onChange={(e) => {
                      setSearch(e.target.value);
                      setPage(1);
                    }}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
                  />
                </div>

                <select
                  value={actionFilter}
                  onChange={(e) => {
                    setActionFilter(e.target.value);
                    setPage(1);
                  }}
                  className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
                >
                  <option value="all">All Action Types</option>
                  {availableActions.map((act) => (
                    <option key={act} value={act}>
                      {act}
                    </option>
                  ))}
                </select>

                {isSuperadmin && (
                  <select
                    value={adminFilter}
                    onChange={(e) => {
                      setAdminFilter(e.target.value);
                      setPage(1);
                    }}
                    className="px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
                  >
                    <option value="all">All Admin Users</option>
                    {admins.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.username} ({a.role})
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-1.5 bg-white border border-gray-200 rounded-xl px-2.5 py-1.5">
                  <Calendar className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setPage(1);
                    }}
                    className="text-[11px] text-[#142D52] focus:outline-none w-full"
                  />
                  <span className="text-[11px] text-[#64748B]">–</span>
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setPage(1);
                    }}
                    className="text-[11px] text-[#142D52] focus:outline-none w-full"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  onClick={() => {
                    setSearch("");
                    setActionFilter("all");
                    setAdminFilter("all");
                    setStartDate("");
                    setEndDate("");
                    setPage(1);
                  }}
                  className="text-xs font-semibold text-[#64748B] hover:text-[#142D52]"
                >
                  Reset Filters
                </button>
                <button
                  onClick={loadAuditLogs}
                  className="text-xs font-semibold text-[#142D52] flex items-center gap-1 hover:underline"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLogs ? "animate-spin" : ""}`} />
                  <span>Refresh Logs</span>
                </button>
              </div>
            </div>

            {/* Table */}
            <div className="border border-[#EAF0F8] rounded-2xl overflow-hidden bg-white shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#EAF0F8]/50 text-[#64748B] font-semibold uppercase tracking-wider text-[11px] border-b border-[#EAF0F8]">
                    <tr>
                      <th className="px-5 py-3.5">Timestamp</th>
                      <th className="px-5 py-3.5">Administrator</th>
                      <th className="px-5 py-3.5">Action</th>
                      <th className="px-5 py-3.5">IP Address</th>
                      <th className="px-5 py-3.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAF0F8]">
                    {loadingLogs ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-[#64748B]">
                          <div className="flex items-center justify-center gap-2">
                            <RefreshCw className="w-4 h-4 animate-spin text-[#142D52]" />
                            <span>Loading security audit trail...</span>
                          </div>
                        </td>
                      </tr>
                    ) : logs.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-6 py-12 text-center text-[#64748B]">
                          No audit log events match your filters.
                        </td>
                      </tr>
                    ) : (
                      logs.map((log) => (
                        <tr key={log.id} className="hover:bg-[#EAF0F8]/25 transition">
                          <td className="px-5 py-3.5 font-mono text-[11px] text-[#64748B] whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString()}
                          </td>
                          <td className="px-5 py-3.5">
                            <span className="font-bold text-[#142D52] block">
                              {log.admin_username || "System"}
                            </span>
                            <span className="text-[11px] text-[#64748B]">
                              {log.admin_name || "Automated"}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${getActionBadgeClass(
                                log.action
                              )}`}
                            >
                              {log.action}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 font-mono text-[11px] text-[#64748B]">
                            {log.ip_address || "localhost"}
                          </td>
                          <td className="px-5 py-3.5 text-[#142D52] max-w-md">
                            {log.details || "—"}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              {total > 0 && (
                <div className="px-5 py-3 border-t border-[#EAF0F8] bg-gray-50/50 flex items-center justify-between text-xs text-[#64748B]">
                  <span>
                    Page <strong className="text-[#142D52]">{page}</strong> of{" "}
                    <strong className="text-[#142D52]">{totalPages}</strong> ({total} events)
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
          </div>
        )}

        {/* TAB 2: ADMIN USER MANAGEMENT */}
        {activeTab === "admins" && (
          <div className="space-y-4">
            {!isSuperadmin ? (
              <div className="p-8 rounded-2xl border border-amber-200 bg-amber-50/50 text-center space-y-2">
                <Lock className="w-8 h-8 text-amber-600 mx-auto" />
                <h3 className="text-sm font-bold text-[#142D52]">Superadmin Access Required</h3>
                <p className="text-xs text-[#64748B] max-w-md mx-auto">
                  Creating, modifying, or resetting administrator accounts is restricted to users
                  with the <strong className="text-[#142D52]">superadmin</strong> role.
                </p>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-3">
                  <div className="relative max-w-sm flex-1">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#64748B]" />
                    <input
                      type="text"
                      placeholder="Search admin username, name, or email..."
                      value={adminSearch}
                      onChange={(e) => setAdminSearch(e.target.value)}
                      className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
                    />
                  </div>
                  <button
                    onClick={loadAdmins}
                    className="px-3.5 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-[#142D52] hover:bg-[#EAF0F8]/50 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingAdmins ? "animate-spin" : ""}`} />
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="border border-[#EAF0F8] rounded-2xl overflow-hidden bg-white shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#EAF0F8]/50 text-[#64748B] font-semibold uppercase tracking-wider text-[11px] border-b border-[#EAF0F8]">
                      <tr>
                        <th className="px-5 py-3.5">Administrator</th>
                        <th className="px-5 py-3.5">Email</th>
                        <th className="px-5 py-3.5">Role</th>
                        <th className="px-5 py-3.5">Status</th>
                        <th className="px-5 py-3.5">Last Login</th>
                        <th className="px-5 py-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAF0F8]">
                      {loadingAdmins ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-[#64748B]">
                            Loading administrator accounts...
                          </td>
                        </tr>
                      ) : admins.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="px-6 py-12 text-center text-[#64748B]">
                            No administrator accounts found.
                          </td>
                        </tr>
                      ) : (
                        admins.map((adm) => {
                          const isSelf = adm.id === user?.id;
                          return (
                            <tr key={adm.id} className="hover:bg-[#EAF0F8]/25 transition">
                              <td className="px-5 py-3.5">
                                <span className="font-bold text-[#142D52] block">
                                  {adm.name}
                                  {isSelf && (
                                    <span className="ml-2 px-1.5 py-0.5 rounded bg-[#EAF0F8] text-[9px] font-bold text-[#142D52]">
                                      YOU
                                    </span>
                                  )}
                                </span>
                                <span className="font-mono text-[11px] text-[#64748B]">
                                  @{adm.username}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-[#64748B]">{adm.email}</td>
                              <td className="px-5 py-3.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    adm.role === "superadmin"
                                      ? "bg-[#142D52] text-white"
                                      : "bg-[#EAF0F8] text-[#142D52]"
                                  }`}
                                >
                                  {adm.role}
                                </span>
                              </td>
                              <td className="px-5 py-3.5">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                    adm.is_active
                                      ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                      : "bg-red-50 text-red-800 border border-red-200"
                                  }`}
                                >
                                  {adm.is_active ? "Active" : "Disabled"}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 font-mono text-[11px] text-[#64748B]">
                                {adm.last_login_at
                                  ? new Date(adm.last_login_at).toLocaleString()
                                  : "Never"}
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <div className="flex items-center justify-end gap-1">
                                  <button
                                    onClick={() => {
                                      setEditingAdmin(adm);
                                      setModalOpen(true);
                                    }}
                                    title="Edit Admin"
                                    className="p-1.5 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8] rounded-lg transition"
                                  >
                                    <Edit2 className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => setResetTarget(adm)}
                                    title="Reset Password"
                                    className="p-1.5 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8] rounded-lg transition"
                                  >
                                    <KeyRound className="w-4 h-4" />
                                  </button>
                                  {!isSelf && (
                                    <>
                                      <button
                                        onClick={() => handleToggleAdminStatus(adm)}
                                        title={adm.is_active ? "Deactivate" : "Activate"}
                                        className="p-1.5 text-amber-600 hover:bg-amber-50 rounded-lg transition"
                                      >
                                        <Power className="w-4 h-4" />
                                      </button>
                                      <button
                                        onClick={() => handleDeleteAdmin(adm)}
                                        title="Delete Admin"
                                        className="p-1.5 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        )}
      </main>

      <AdminAccountModal
        isOpen={modalOpen}
        editingAdmin={editingAdmin}
        onClose={() => setModalOpen(false)}
        onSuccess={(msg) => {
          setStatusMsg({ type: "success", text: msg });
          loadAdmins();
          loadSummary();
          loadAuditLogs();
        }}
      />

      {resetTarget && (
        <AdminResetPasswordModal
          admin={resetTarget}
          onClose={() => setResetTarget(null)}
          onSuccess={(msg) => {
            setStatusMsg({ type: "success", text: msg });
            loadAuditLogs();
          }}
        />
      )}
    </div>
  );
}
