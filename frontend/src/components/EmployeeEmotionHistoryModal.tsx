"use client";

import React, { useState, useEffect } from "react";
import { X, Smile, TrendingUp, Clock } from "lucide-react";
import { api } from "@/lib/api";
import { RecognitionLog } from "@/types/api";

interface EmployeeEmotionHistoryModalProps {
  employeeId: string;
  employeeName: string;
  onClose: () => void;
}

export const EmployeeEmotionHistoryModal: React.FC<EmployeeEmotionHistoryModalProps> = ({
  employeeId,
  employeeName,
  onClose,
}) => {
  const [logs, setLogs] = useState<RecognitionLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const res = await api.getEmployeeEmotionHistory(employeeId, 50);
        setLogs(res);
      } catch {
        setLogs([]);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [employeeId]);

  const avgScore =
    logs.length > 0
      ? (logs.reduce((acc, item) => acc + item.smile_score, 0) / logs.length).toFixed(1)
      : "—";
  const maxScore =
    logs.length > 0
      ? Math.max(...logs.map((l) => l.smile_score)).toFixed(1)
      : "—";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-[#EAF0F8] flex flex-col max-h-[88vh]">
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#142D52]">Employee Emotion History</h3>
              <p className="text-xs text-[#64748B]">
                Timeline for <span className="font-semibold text-[#142D52]">{employeeName}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8]/50 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Quick Stats */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-[#EAF0F8]/50 border border-[#EAF0F8]">
              <span className="text-[10px] font-bold uppercase text-[#64748B] block">Total Captures</span>
              <span className="text-xl font-extrabold text-[#142D52]">{logs.length}</span>
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
              <span className="text-[10px] font-bold uppercase text-emerald-700 block">Avg Smile Score</span>
              <span className="text-xl font-extrabold text-emerald-900">{avgScore}%</span>
            </div>
            <div className="p-3.5 rounded-xl bg-[#EAF0F8]/50 border border-[#EAF0F8]">
              <span className="text-[10px] font-bold uppercase text-[#64748B] block">Peak Smile</span>
              <span className="text-xl font-extrabold text-[#142D52]">{maxScore}%</span>
            </div>
          </div>

          {loading ? (
            <div className="py-12 flex flex-col items-center gap-2 text-xs text-[#64748B]">
              <div className="w-6 h-6 border-2 border-[#EAF0F8] border-t-[#142D52] rounded-full animate-spin" />
              <span>Loading emotion timeline...</span>
            </div>
          ) : logs.length === 0 ? (
            <div className="py-10 text-center text-xs text-[#64748B]">
              No emotion logs recorded for this employee yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-xl border border-[#EAF0F8] bg-white flex items-center justify-between gap-4 hover:bg-[#EAF0F8]/20 transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        log.smile_score >= 60
                          ? "bg-emerald-50 text-emerald-700"
                          : log.smile_score >= 45
                          ? "bg-amber-50 text-amber-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      <Smile className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold capitalize text-[#142D52]">
                          {log.dominant_emotion || "happy"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            log.status === "verified"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : log.status === "flagged"
                              ? "bg-amber-50 text-amber-800 border border-amber-200"
                              : "bg-red-50 text-red-800 border border-red-200"
                          }`}
                        >
                          {log.status}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-[#64748B] mt-0.5">
                        <Clock className="w-3 h-3" />
                        <span>{new Date(log.timestamp).toLocaleString()}</span>
                        {log.device_id && <span>• {log.device_id}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="text-sm font-extrabold text-[#142D52] block">
                      {log.smile_score.toFixed(1)}%
                    </span>
                    <span className="text-[10px] text-[#64748B]">
                      Conf: {(log.confidence * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="px-6 py-3 border-t border-[#EAF0F8] bg-gray-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
