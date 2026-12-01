"use client";

import React, { useRef, useState } from "react";
import {
  Fingerprint,
  RefreshCw,
  AlertTriangle,
  X,
  Scan,
  UserCheck,
  Upload,
  Usb,
  Cpu,
} from "lucide-react";
import { api } from "@/lib/api";
import { FingerprintIdentifyResult } from "@/types/api";

interface FingerprintTesterDrawerProps {
  isOpen: boolean;
  onClose: () => void;
}

export const FingerprintTesterDrawer: React.FC<FingerprintTesterDrawerProps> = ({
  isOpen,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [mode, setMode] = useState<"simulator" | "usb_sdk" | "upload">("simulator");
  const [simSeed, setSimSeed] = useState("");
  const [sdkUrl, setSdkUrl] = useState("http://127.0.0.1:11100/rd/capture");
  const [probePreview, setProbePreview] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [identifyResult, setIdentifyResult] = useState<FingerprintIdentifyResult | null>(null);

  if (!isOpen) return null;

  const runIdentify = async (payload: { image_base64?: string; raw_template_data?: string }) => {
    setIsScanning(true);
    setIdentifyResult(null);
    try {
      const res = await api.identifyFingerprint({
        ...payload,
        threshold: 0.70,
      });
      setIdentifyResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to run fingerprint match query.";
      setIdentifyResult({
        is_identified: false,
        confidence_score: 0,
        confidence_percentage: 0,
        message: msg,
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleSimulatedIdentify = async () => {
    setIsScanning(true);
    try {
      const cap = await api.simulateScannerCapture({
        seed_key: simSeed.trim() || "probe_unknown",
        scan_variation: 0,
        finger_index: 2,
        finger_name: "Right Index",
      });
      setProbePreview(cap.image_base64);
      await runIdentify({ image_base64: cap.image_base64 });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to simulate scanner.";
      setIdentifyResult({
        is_identified: false,
        confidence_score: 0,
        confidence_percentage: 0,
        message: msg,
      });
      setIsScanning(false);
    }
  };

  const handleUsbSdkIdentify = async () => {
    setIsScanning(true);
    try {
      const res = await fetch(sdkUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ timeout: 10000, quality: 60 }),
      });
      if (!res.ok) throw new Error(`Scanner agent returned HTTP ${res.status}`);

      const contentType = res.headers.get("content-type") || "";
      let imgB64: string | undefined;
      let rawTpl: string | undefined;
      if (contentType.includes("application/json")) {
        const json = await res.json();
        imgB64 = json.image_base64 || json.BMPBase64 || json.ImageData;
        rawTpl = json.template || json.TemplateBase64 || json.ISOTemplateBase64;
      } else {
        const text = await res.text();
        const dataMatch = text.match(/<Data[^>]*>([^<]+)<\/Data>/i);
        rawTpl = dataMatch ? dataMatch[1] : text.trim();
      }
      if (imgB64) setProbePreview(imgB64);
      await runIdentify({ image_base64: imgB64, raw_template_data: rawTpl });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Local USB SDK bridge unreachable.";
      setIdentifyResult({
        is_identified: false,
        confidence_score: 0,
        confidence_percentage: 0,
        message: msg,
      });
      setIsScanning(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const b64 = reader.result as string;
      setProbePreview(b64);
      runIdentify({ image_base64: b64 });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white h-full shadow-2xl flex flex-col border-l border-[#EAF0F8]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <Scan className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#142D52]">Live Fingerprint Matcher (1:N)</h3>
              <p className="text-xs text-[#64748B]">Verify scanner probe against all enrolled employees</p>
            </div>
          </div>
          <button
            onClick={() => {
              setIdentifyResult(null);
              setProbePreview(null);
              onClose();
            }}
            className="p-2 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8]/50 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Source Toggle */}
          <div className="grid grid-cols-3 gap-2">
            <button
              onClick={() => setMode("simulator")}
              className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                mode === "simulator"
                  ? "bg-[#142D52] text-white border-[#142D52]"
                  : "bg-white text-[#64748B] border-gray-200"
              }`}
            >
              <Cpu className="w-3.5 h-3.5" />
              <span>Simulator</span>
            </button>
            <button
              onClick={() => setMode("usb_sdk")}
              className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                mode === "usb_sdk"
                  ? "bg-[#142D52] text-white border-[#142D52]"
                  : "bg-white text-[#64748B] border-gray-200"
              }`}
            >
              <Usb className="w-3.5 h-3.5" />
              <span>USB SDK</span>
            </button>
            <button
              onClick={() => setMode("upload")}
              className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition ${
                mode === "upload"
                  ? "bg-[#142D52] text-white border-[#142D52]"
                  : "bg-white text-[#64748B] border-gray-200"
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload</span>
            </button>
          </div>

          {/* Scanner Preview Pad */}
          <div className="bg-slate-950 rounded-2xl p-6 flex flex-col items-center justify-center min-h-[220px] relative border border-[#EAF0F8]">
            {probePreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={probePreview}
                alt="Probe Fingerprint"
                className="w-36 h-44 object-cover rounded-2xl border-2 border-emerald-400/70"
              />
            ) : (
              <div className="flex flex-col items-center gap-2 text-white/70">
                <Fingerprint className={`w-16 h-16 ${isScanning ? "text-emerald-400 animate-pulse" : ""}`} />
                <span className="text-xs">
                  {isScanning ? "Matching ridge vectors..." : "Awaiting probe fingerprint scan"}
                </span>
              </div>
            )}
          </div>

          {/* Mode Controls */}
          {mode === "simulator" && (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                  Test Seed (Enter Employee ID + Finger, e.g. 0000000099989612_Right Index)
                </label>
                <input
                  type="text"
                  value={simSeed}
                  onChange={(e) => setSimSeed(e.target.value)}
                  placeholder="e.g. 12345_Right Index"
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
                />
              </div>
              <button
                onClick={handleSimulatedIdentify}
                disabled={isScanning}
                className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2"
              >
                {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Scan className="w-4 h-4" />}
                <span>Simulate Scan & Identify (1:N)</span>
              </button>
            </div>
          )}

          {mode === "usb_sdk" && (
            <div className="space-y-3">
              <div>
                <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                  Local Scanner SDK URL
                </label>
                <input
                  type="text"
                  value={sdkUrl}
                  onChange={(e) => setSdkUrl(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-200 rounded-xl text-xs font-mono"
                />
              </div>
              <button
                onClick={handleUsbSdkIdentify}
                disabled={isScanning}
                className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2"
              >
                {isScanning ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Usb className="w-4 h-4" />}
                <span>Capture from USB Scanner & Identify</span>
              </button>
            </div>
          )}

          {mode === "upload" && (
            <div>
              <button
                onClick={() => fileInputRef.current?.click()}
                disabled={isScanning}
                className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2"
              >
                <Upload className="w-4 h-4" />
                <span>Select Fingerprint Scan Image to Identify</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="hidden"
              />
            </div>
          )}

          {/* Result Card */}
          {identifyResult && (
            <div
              className={`p-5 rounded-2xl border ${
                identifyResult.is_identified
                  ? "bg-emerald-50/70 border-emerald-200"
                  : "bg-red-50/70 border-red-200"
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    identifyResult.is_identified
                      ? "bg-emerald-600 text-white"
                      : "bg-red-600 text-white"
                  }`}
                >
                  {identifyResult.is_identified ? (
                    <UserCheck className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  )}
                </div>

                <div className="flex-1 space-y-2">
                  <div className="flex items-center justify-between">
                    <h4
                      className={`text-sm font-bold ${
                        identifyResult.is_identified ? "text-emerald-950" : "text-red-950"
                      }`}
                    >
                      {identifyResult.is_identified ? "Fingerprint Matched" : "No Match Found"}
                    </h4>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                        identifyResult.is_identified
                          ? "bg-emerald-200 text-emerald-900"
                          : "bg-red-200 text-red-900"
                      }`}
                    >
                      {identifyResult.confidence_percentage}% Confidence
                    </span>
                  </div>

                  <p className="text-xs text-[#64748B]">{identifyResult.message}</p>

                  {identifyResult.is_identified && identifyResult.matched_employee && (
                    <div className="mt-3 pt-3 border-t border-emerald-200/60 grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-[10px] text-[#64748B] uppercase font-bold block">
                          Employee
                        </span>
                        <span className="font-semibold text-[#142D52]">
                          {identifyResult.matched_employee.full_name}
                        </span>
                        <span className="block text-[11px] font-mono text-[#64748B]">
                          ID: {identifyResult.matched_employee.employee_id}
                        </span>
                      </div>
                      <div>
                        <span className="text-[10px] text-[#64748B] uppercase font-bold block">
                          Matched Finger / Dept
                        </span>
                        <span className="font-medium text-emerald-800 block">
                          {identifyResult.matched_finger || "—"}
                        </span>
                        <span className="text-[11px] text-[#64748B]">
                          {identifyResult.matched_employee.factory_name || "—"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
