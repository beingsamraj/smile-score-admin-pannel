"use client";

import React, { useState, useEffect, useCallback } from "react";
import { X, ShieldCheck, Fingerprint, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { FingerprintRecord } from "@/types/api";

interface FingerprintGalleryModalProps {
  employeeId: string;
  employeeName: string;
  onClose: () => void;
  onRecordChanged?: () => void;
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";
const API_ORIGIN = API_BASE_URL.replace(/\/api\/v1\/?$/, "");

export const FingerprintGalleryModal: React.FC<FingerprintGalleryModalProps> = ({
  employeeId,
  employeeName,
  onClose,
  onRecordChanged,
}) => {
  const [records, setRecords] = useState<FingerprintRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.getFingerprintRecords(employeeId);
      setRecords(res);
    } catch {
      setRecords([]);
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDeleteOne = async (recId: string) => {
    if (!confirm("Delete this fingerprint scan record?")) return;
    try {
      await api.deleteFingerprintRecord(recId);
      await load();
      if (onRecordChanged) onRecordChanged();
    } catch {
      // Ignored
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-[#EAF0F8] flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#142D52]">Enrolled Fingerprint Templates</h3>
              <p className="text-xs text-[#64748B]">
                Employee: <span className="font-semibold text-[#142D52]">{employeeName}</span>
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

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-4">
          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center space-y-2">
              <div className="w-6 h-6 border-2 border-[#EAF0F8] border-t-[#142D52] rounded-full animate-spin" />
              <p className="text-xs text-[#64748B]">Loading fingerprint templates...</p>
            </div>
          ) : records.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#64748B]">
              No fingerprint templates found for this employee.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {records.map((r) => {
                const imgUrl = r.preview_url ? `${API_ORIGIN}${r.preview_url}` : null;
                return (
                  <div
                    key={r.id}
                    className="border border-[#EAF0F8] rounded-xl overflow-hidden bg-white shadow-xs flex flex-col"
                  >
                    <div className="aspect-[4/3] bg-slate-950 relative flex items-center justify-center">
                      {imgUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={imgUrl}
                          alt={r.finger_name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1 text-emerald-400">
                          <Fingerprint className="w-10 h-10" />
                          <span className="text-[10px] font-mono">{r.template_format}</span>
                        </div>
                      )}
                      <span className="absolute top-2 left-2 px-2 py-0.5 bg-[#142D52]/85 text-white text-[10px] font-bold rounded-md shadow">
                        {r.finger_name}
                      </span>
                      <button
                        onClick={() => handleDeleteOne(r.id)}
                        title="Delete scan"
                        className="absolute top-2 right-2 p-1 bg-red-600/85 hover:bg-red-700 text-white rounded-md transition"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="p-3 text-[11px] space-y-1">
                      <div className="flex items-center justify-between text-[#64748B]">
                        <span>Pass / Format:</span>
                        <span className="font-mono font-semibold text-[#142D52]">
                          #{r.scan_index} • {r.template_format}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#64748B]">
                        <span>Quality Score:</span>
                        <span className="font-semibold text-emerald-700">
                          {Math.round(r.quality_score * 100)}%
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[#64748B]">
                        <span>Device:</span>
                        <span className="truncate max-w-[120px] font-medium text-[#142D52]">
                          {r.device_name || "Scanner"}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#EAF0F8] bg-gray-50 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition shadow-xs"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
