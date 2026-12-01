"use client";

import React, { useRef, useState } from "react";
import {
  Fingerprint,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Upload,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  Lock,
  Usb,
  Cpu,
  FileCode2,
} from "lucide-react";
import { api } from "@/lib/api";
import { FingerprintSampleInput } from "@/types/api";

interface FingerprintEnrollmentModalProps {
  employeeId: string;
  employeeCode: string;
  employeeName: string;
  onEnrollmentComplete?: () => void;
  onCancel?: () => void;
}

interface FingerOption {
  index: number;
  name: string;
}

const FINGER_OPTIONS: FingerOption[] = [
  { index: 2, name: "Right Index" },
  { index: 1, name: "Right Thumb" },
  { index: 7, name: "Left Index" },
  { index: 6, name: "Left Thumb" },
  { index: 3, name: "Right Middle" },
];

interface ScanStepConfig {
  scanIndex: number;
  shortTitle: string;
  label: string;
  instruction: string;
  tip: string;
}

const SCAN_STEPS: ScanStepConfig[] = [
  {
    scanIndex: 1,
    shortTitle: "First Press",
    label: "Scan 1 of 3 • Core Placement",
    instruction: "Place your finger flat on the center of the scanner",
    tip: "Apply steady, moderate pressure and hold still until capture finishes.",
  },
  {
    scanIndex: 2,
    shortTitle: "Second Press",
    label: "Scan 2 of 3 • Upper Ridge Pass",
    instruction: "Lift briefly, then press your finger again slightly higher",
    tip: "Captures upper ridge loops and deltas for higher verification accuracy.",
  },
  {
    scanIndex: 3,
    shortTitle: "Confirm Press",
    label: "Scan 3 of 3 • Final Verification",
    instruction: "Press your finger one final time to confirm template",
    tip: "Completes the 3-pass biometric enrollment and unlocks saving.",
  },
];

type ScannerMode = "simulator" | "usb_sdk" | "upload" | "raw_sdk";

export const FingerprintEnrollmentModal: React.FC<FingerprintEnrollmentModalProps> = ({
  employeeId,
  employeeCode,
  employeeName,
  onEnrollmentComplete,
  onCancel,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [selectedFinger, setSelectedFinger] = useState<FingerOption>(FINGER_OPTIONS[0]);
  const [scannerMode, setScannerMode] = useState<ScannerMode>("simulator");
  const [sdkUrl, setSdkUrl] = useState("http://127.0.0.1:11100/rd/capture");
  const [sdkDeviceName, setSdkDeviceName] = useState("Local USB Optical SDK");
  const [rawTemplateInput, setRawTemplateInput] = useState("");

  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);
  const [isScanning, setIsScanning] = useState(false);
  const [capturedScans, setCapturedScans] = useState<{
    [scanIdx: number]: FingerprintSampleInput;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const currentStep = SCAN_STEPS[currentStepIdx];
  const capturedCount = SCAN_STEPS.filter((s) => Boolean(capturedScans[s.scanIndex])).length;
  const allCaptured = capturedCount === SCAN_STEPS.length;

  const firstUncapturedIdx = SCAN_STEPS.findIndex((s) => !capturedScans[s.scanIndex]);
  const maxUnlockedIdx = firstUncapturedIdx === -1 ? SCAN_STEPS.length - 1 : firstUncapturedIdx;

  const advanceToNextPending = (updated: { [scanIdx: number]: FingerprintSampleInput }) => {
    const nextIdx = SCAN_STEPS.findIndex((s) => !updated[s.scanIndex]);
    if (nextIdx !== -1) {
      setCurrentStepIdx(nextIdx);
    }
  };

  const recordCapturedSample = (sample: FingerprintSampleInput) => {
    const updated = {
      ...capturedScans,
      [sample.scan_index]: sample,
    };
    setCapturedScans(updated);
    advanceToNextPending(updated);
  };

  // Mode 1: Simulator capture (generates real OpenCV ridge pattern via backend)
  const handleSimulatorCapture = async () => {
    setIsScanning(true);
    setStatusMessage(null);
    try {
      const cap = await api.simulateScannerCapture({
        seed_key: `${employeeCode}_${selectedFinger.name}`,
        scan_variation: currentStep.scanIndex - 1,
        finger_index: selectedFinger.index,
        finger_name: selectedFinger.name,
        device_name: "Optical Sensor (Simulated SDK)",
      });

      recordCapturedSample({
        scan_index: currentStep.scanIndex,
        finger_index: selectedFinger.index,
        finger_name: selectedFinger.name,
        template_format: cap.template_format,
        image_base64: cap.image_base64,
        raw_template_data: cap.raw_template_data,
        device_name: cap.device_name,
        quality_score: cap.quality_score,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to capture simulated scan.";
      setStatusMessage({ type: "error", text: msg });
    } finally {
      setIsScanning(false);
    }
  };

  // Mode 2: Local USB Hardware SDK Bridge (supports Mantra RD / SecuGen / ZKTeco / Local WebAPI)
  const handleUsbSdkCapture = async () => {
    setIsScanning(true);
    setStatusMessage(null);
    try {
      const res = await fetch(sdkUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          timeout: 10000,
          quality: 60,
          format: "ISO_19794_2",
          finger_index: selectedFinger.index,
        }),
      });

      if (!res.ok) {
        throw new Error(`Scanner agent responded with HTTP ${res.status}`);
      }

      const contentType = res.headers.get("content-type") || "";
      let imgB64: string | undefined;
      let rawTpl: string | undefined;
      let quality = 0.92;
      let fmt = "ISO_19794_2";

      if (contentType.includes("application/json")) {
        const json = await res.json();
        imgB64 = json.image_base64 || json.BMPBase64 || json.ImageData;
        rawTpl = json.template || json.TemplateBase64 || json.ISOTemplateBase64 || json.raw_template_data;
        if (json.quality) quality = Number(json.quality) > 1 ? Number(json.quality) / 100 : Number(json.quality);
        if (imgB64) fmt = "OPENCV_RIDGE_128";
      } else {
        // XML / text payload (e.g. Mantra RD Service PidData)
        const text = await res.text();
        const dataMatch = text.match(/<Data[^>]*>([^<]+)<\/Data>/i);
        rawTpl = dataMatch ? dataMatch[1] : text.trim();
      }

      if (!imgB64 && !rawTpl) {
        throw new Error("Scanner bridge returned empty biometric payload.");
      }

      recordCapturedSample({
        scan_index: currentStep.scanIndex,
        finger_index: selectedFinger.index,
        finger_name: selectedFinger.name,
        template_format: fmt,
        image_base64: imgB64,
        raw_template_data: rawTpl,
        device_name: sdkDeviceName,
        quality_score: quality,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? `${err.message}. Verify your USB Fingerprint SDK agent is running at ${sdkUrl}, or use Upload / Simulator mode.`
          : "Local USB SDK bridge unreachable.";
      setStatusMessage({ type: "error", text: msg });
    } finally {
      setIsScanning(false);
    }
  };

  // Mode 3: Upload fingerprint image file
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      recordCapturedSample({
        scan_index: currentStep.scanIndex,
        finger_index: selectedFinger.index,
        finger_name: selectedFinger.name,
        template_format: "OPENCV_RIDGE_128",
        image_base64: base64,
        device_name: "Scanner Image Upload",
        quality_score: 0.9,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Mode 4: Submit pasted ISO/ANSI raw SDK payload
  const handleRawPayloadCapture = () => {
    if (!rawTemplateInput.trim()) {
      setStatusMessage({
        type: "error",
        text: "Please paste a valid Base64 / ISO-19794-2 / ANSI-378 scanner template string.",
      });
      return;
    }
    setStatusMessage(null);
    recordCapturedSample({
      scan_index: currentStep.scanIndex,
      finger_index: selectedFinger.index,
      finger_name: selectedFinger.name,
      template_format: "ISO_19794_2",
      raw_template_data: rawTemplateInput.trim(),
      device_name: sdkDeviceName || "External SDK Payload",
      quality_score: 0.92,
    });
    setRawTemplateInput("");
  };

  const retakeScan = (scanIndex: number) => {
    const targetIdx = SCAN_STEPS.findIndex((s) => s.scanIndex === scanIndex);
    setCapturedScans((prev) => {
      const next = { ...prev };
      delete next[scanIndex];
      return next;
    });
    if (targetIdx !== -1) setCurrentStepIdx(targetIdx);
  };

  const handleResetAll = () => {
    setCapturedScans({});
    setCurrentStepIdx(0);
    setStatusMessage(null);
  };

  const handleFingerChange = (fingerIdx: number) => {
    const found = FINGER_OPTIONS.find((f) => f.index === fingerIdx);
    if (found) {
      setSelectedFinger(found);
      handleResetAll();
    }
  };

  const handleSaveEnrollment = async () => {
    setIsSubmitting(true);
    setStatusMessage(null);
    try {
      const payload = SCAN_STEPS.map((s) => capturedScans[s.scanIndex]).filter(
        (item): item is FingerprintSampleInput => Boolean(item)
      );

      if (payload.length < 3) {
        throw new Error("All 3 fingerprint scan passes must be captured before saving.");
      }

      await api.enrollFingerprintBatch(employeeId, payload);
      setStatusMessage({
        type: "success",
        text: `3-pass fingerprint biometric templates (${selectedFinger.name}) enrolled and compressed!`,
      });

      setTimeout(() => {
        if (onEnrollmentComplete) onEnrollmentComplete();
      }, 1200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save fingerprint templates.";
      setStatusMessage({ type: "error", text: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-[#EAF0F8] flex flex-col max-h-[94vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#142D52]">
                Fingerprint Registration — 3-Pass Biometric Capture
              </h3>
              <p className="text-xs text-[#64748B]">
                Employee: <span className="font-semibold text-[#142D52]">{employeeName}</span> •{" "}
                <span className="font-medium text-emerald-700">{capturedCount} / 3 Scans Captured</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => onCancel && onCancel()}
            className="p-2 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8]/50 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {statusMessage && (
            <div
              className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                statusMessage.type === "success"
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-red-50 text-red-800 border border-red-200"
              }`}
            >
              {statusMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          {/* Top Controls: Finger Selection + Device Input Mode */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-[#EAF0F8]/35 p-3.5 rounded-2xl border border-[#EAF0F8]">
            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block mb-1.5">
                Target Finger Selection
              </label>
              <select
                value={selectedFinger.index}
                onChange={(e) => handleFingerChange(Number(e.target.value))}
                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-semibold text-[#142D52] focus:outline-none focus:border-[#142D52]"
              >
                {FINGER_OPTIONS.map((f) => (
                  <option key={f.index} value={f.index}>
                    {f.name} (ISO Index #{f.index})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-bold uppercase tracking-wider text-[#64748B] block mb-1.5">
                Scanner / SDK Input Source
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => setScannerMode("simulator")}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 border transition ${
                    scannerMode === "simulator"
                      ? "bg-[#142D52] text-white border-[#142D52]"
                      : "bg-white text-[#64748B] border-gray-200 hover:text-[#142D52]"
                  }`}
                >
                  <Cpu className="w-3.5 h-3.5" />
                  <span>Sim SDK</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScannerMode("usb_sdk")}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 border transition ${
                    scannerMode === "usb_sdk"
                      ? "bg-[#142D52] text-white border-[#142D52]"
                      : "bg-white text-[#64748B] border-gray-200 hover:text-[#142D52]"
                  }`}
                >
                  <Usb className="w-3.5 h-3.5" />
                  <span>USB SDK</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScannerMode("upload")}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 border transition ${
                    scannerMode === "upload"
                      ? "bg-[#142D52] text-white border-[#142D52]"
                      : "bg-white text-[#64748B] border-gray-200 hover:text-[#142D52]"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={() => setScannerMode("raw_sdk")}
                  className={`py-2 px-2 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1 border transition ${
                    scannerMode === "raw_sdk"
                      ? "bg-[#142D52] text-white border-[#142D52]"
                      : "bg-white text-[#64748B] border-gray-200 hover:text-[#142D52]"
                  }`}
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>ISO Raw</span>
                </button>
              </div>
            </div>
          </div>

          {/* Scanner Pad & Guide */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            {/* Optical Sensor Pad (6 cols) */}
            <div className="md:col-span-6 bg-slate-950 rounded-2xl border-2 border-[#EAF0F8] p-6 flex flex-col items-center justify-center relative min-h-[270px] overflow-hidden">
              {/* Top Prompt Pill */}
              <div
                className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 mb-5 border ${
                  allCaptured
                    ? "bg-emerald-700/90 text-white border-emerald-400/50"
                    : "bg-[#142D52] text-white border-white/15"
                }`}
              >
                <Fingerprint className="w-4 h-4 text-emerald-400" />
                <span>
                  {allCaptured
                    ? `All 3 Scans Captured (${selectedFinger.name})`
                    : `${selectedFinger.name} — ${currentStep.shortTitle}`}
                </span>
              </div>

              {/* Optical Pad Visual */}
              <div
                className={`w-36 h-44 rounded-3xl border-2 flex flex-col items-center justify-center relative transition-all ${
                  isScanning
                    ? "border-emerald-400 bg-emerald-500/10 scale-105 shadow-[0_0_30px_rgba(16,185,129,0.25)]"
                    : allCaptured
                    ? "border-emerald-400 bg-emerald-500/10"
                    : "border-white/30 border-dashed bg-white/5"
                }`}
              >
                <Fingerprint
                  className={`w-20 h-20 transition ${
                    isScanning
                      ? "text-emerald-400 animate-pulse"
                      : allCaptured
                      ? "text-emerald-400"
                      : "text-white/75"
                  }`}
                />
                {isScanning && (
                  <div className="absolute inset-x-2 top-1/2 h-0.5 bg-emerald-400 shadow-[0_0_12px_#34d399] animate-bounce" />
                )}
                <span className="mt-2 text-[10px] font-bold uppercase tracking-wider text-white/70">
                  {isScanning
                    ? "Reading Ridges..."
                    : allCaptured
                    ? "Scan Complete"
                    : "Optical Platen Ready"}
                </span>
              </div>
            </div>

            {/* Right Controls & Guidance (6 cols) */}
            <div className="md:col-span-6 flex flex-col justify-between space-y-4">
              <div
                className={`p-4 rounded-2xl border space-y-2 ${
                  allCaptured
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-[#EAF0F8]/55 border-[#EAF0F8]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#142D52]">
                    {allCaptured ? "Enrollment Ready" : currentStep.label}
                  </span>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#142D52] text-white">
                    {selectedFinger.name}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-[#142D52]">
                  {allCaptured
                    ? "All 3 fingerprint passes verified!"
                    : currentStep.instruction}
                </h4>
                <p className="text-xs text-[#64748B] leading-relaxed">
                  {allCaptured
                    ? "You can retake any scan pass below or click Save Fingerprint Biometrics to enroll."
                    : currentStep.tip}
                </p>
              </div>

              {/* Mode-Specific Inputs */}
              {scannerMode === "usb_sdk" && !allCaptured && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase block">
                        Local SDK Endpoint
                      </label>
                      <input
                        type="text"
                        value={sdkUrl}
                        onChange={(e) => setSdkUrl(e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[11px] font-mono"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-bold text-[#64748B] uppercase block">
                        Device Model
                      </label>
                      <input
                        type="text"
                        value={sdkDeviceName}
                        onChange={(e) => setSdkDeviceName(e.target.value)}
                        className="w-full mt-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-lg text-[11px]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {scannerMode === "raw_sdk" && !allCaptured && (
                <div className="space-y-1.5">
                  <label className="text-[10px] font-bold text-[#64748B] uppercase block">
                    ISO-19794-2 / ANSI-378 Base64 Template
                  </label>
                  <textarea
                    rows={2}
                    value={rawTemplateInput}
                    onChange={(e) => setRawTemplateInput(e.target.value)}
                    placeholder="Paste scanner template string (e.g. FMR-ISO19794-2:...)"
                    className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-[11px] font-mono focus:outline-none focus:border-[#142D52]"
                  />
                </div>
              )}

              {/* Primary Capture / Save Actions */}
              <div className="space-y-2.5">
                {!allCaptured ? (
                  <>
                    {scannerMode === "simulator" && (
                      <button
                        type="button"
                        onClick={handleSimulatorCapture}
                        disabled={isScanning}
                        className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        {isScanning ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Fingerprint className="w-4 h-4" />
                        )}
                        <span>Capture {currentStep.shortTitle} (Simulated Sensor)</span>
                      </button>
                    )}

                    {scannerMode === "usb_sdk" && (
                      <button
                        type="button"
                        onClick={handleUsbSdkCapture}
                        disabled={isScanning}
                        className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                      >
                        {isScanning ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <Usb className="w-4 h-4" />
                        )}
                        <span>Scan From Connected USB SDK ({currentStep.shortTitle})</span>
                      </button>
                    )}

                    {scannerMode === "upload" && (
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 shadow-sm"
                      >
                        <Upload className="w-4 h-4" />
                        <span>Upload Scan Image ({currentStep.shortTitle})</span>
                      </button>
                    )}

                    {scannerMode === "raw_sdk" && (
                      <button
                        type="button"
                        onClick={handleRawPayloadCapture}
                        className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 shadow-sm"
                      >
                        <FileCode2 className="w-4 h-4" />
                        <span>Attach SDK Payload ({currentStep.shortTitle})</span>
                      </button>
                    )}
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={handleSaveEnrollment}
                    disabled={isSubmitting}
                    className="w-full py-3.5 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-60"
                  >
                    {isSubmitting ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Compressing Ridge Templates...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save Fingerprint Biometrics</span>
                      </>
                    )}
                  </button>
                )}

                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={allCaptured}
                    className="flex-1 py-2 bg-white border border-[#142D52]/20 text-[#142D52] rounded-xl text-xs font-semibold hover:bg-[#EAF0F8]/50 transition flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>Upload Scan File</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAll}
                    disabled={capturedCount === 0}
                    className="flex-1 py-2 bg-white border border-gray-200 text-[#64748B] rounded-xl text-xs font-semibold hover:text-[#142D52] hover:bg-gray-50 transition flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset Scans</span>
                  </button>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </div>
            </div>
          </div>

          {/* BOTTOM SECTION: 3-Pass Sequential Locked -> Green Captured Strip */}
          <div className="pt-2 border-t border-[#EAF0F8] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Fingerprint Scan Progress (Locked until scanned)
              </span>
              <span className="text-[11px] font-semibold text-[#142D52]">
                {capturedCount} of 3 Completed
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {SCAN_STEPS.map((s, idx) => {
                const sample = capturedScans[s.scanIndex];
                const isCaptured = Boolean(sample);
                const isActive = !isCaptured && idx === currentStepIdx;
                const isLocked = !isCaptured && idx > maxUnlockedIdx;

                return (
                  <div
                    key={s.scanIndex}
                    onClick={() => {
                      if (!isLocked) {
                        setCurrentStepIdx(idx);
                      }
                    }}
                    className={`rounded-xl border-2 p-3 transition-all flex items-center gap-3 relative ${
                      isCaptured
                        ? "border-emerald-500 bg-emerald-50/90 shadow-xs cursor-pointer"
                        : isActive
                        ? "border-[#142D52] bg-[#EAF0F8]/70 shadow-sm ring-2 ring-[#142D52]/15 cursor-pointer"
                        : "border-gray-200 bg-gray-100/90 opacity-75 cursor-not-allowed"
                    }`}
                  >
                    {/* Left Preview or Lock Icon */}
                    <div
                      className={`w-16 h-16 rounded-lg overflow-hidden shrink-0 relative flex items-center justify-center ${
                        isCaptured
                          ? "bg-emerald-950/10 border border-emerald-300"
                          : isActive
                          ? "bg-white border border-dashed border-[#142D52]/40"
                          : "bg-gray-200/70 border border-gray-300/60"
                      }`}
                    >
                      {isCaptured && sample ? (
                        <>
                          {sample.image_base64 ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={sample.image_base64}
                              alt={s.shortTitle}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Fingerprint className="w-8 h-8 text-emerald-700" />
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              retakeScan(s.scanIndex);
                            }}
                            title={`Retake ${s.shortTitle}`}
                            className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 transition flex flex-col items-center justify-center text-white gap-0.5"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span className="text-[9px] font-bold">Retake</span>
                          </button>
                        </>
                      ) : (
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center ${
                            isActive
                              ? "bg-[#142D52]/10 text-[#142D52]"
                              : "bg-gray-300/70 text-gray-500"
                          }`}
                        >
                          <Lock className="w-4 h-4" />
                        </div>
                      )}
                    </div>

                    {/* Right Info */}
                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`text-xs font-bold truncate ${
                            isCaptured
                              ? "text-emerald-900"
                              : isActive
                              ? "text-[#142D52]"
                              : "text-gray-500"
                          }`}
                        >
                          {s.scanIndex}. {s.shortTitle}
                        </span>
                      </div>

                      {isCaptured && sample ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold">
                            <CheckCircle2 className="w-2.5 h-2.5" />
                            Captured
                          </span>
                          <span className="text-[10px] font-semibold text-emerald-800">
                            {Math.round((sample.quality_score || 0.9) * 100)}% Q
                          </span>
                        </div>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold ${
                            isActive
                              ? "bg-amber-100 text-amber-800 border border-amber-300"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          {isActive ? "Locked • Scan Now" : "Locked"}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-[#EAF0F8] bg-gray-50 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onCancel && onCancel()}
            className="px-4 py-2 border border-gray-300 text-gray-700 rounded-xl text-xs font-semibold hover:bg-gray-100 transition"
          >
            Cancel
          </button>

          <button
            type="button"
            onClick={handleSaveEnrollment}
            disabled={!allCaptured || isSubmitting}
            className={`px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 transition shadow-sm ${
              allCaptured && !isSubmitting
                ? "bg-emerald-600 text-white hover:bg-emerald-700"
                : "bg-gray-300 text-gray-500 cursor-not-allowed"
            }`}
          >
            {isSubmitting ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Saving Ridge Templates...</span>
              </>
            ) : (
              <>
                <span>Save Fingerprint Biometrics</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
