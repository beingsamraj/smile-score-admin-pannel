"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  Camera,
  Smile,
  X,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Scan,
  Sliders,
} from "lucide-react";
import { api } from "@/lib/api";
import { Employee, CameraAnalyzeResult } from "@/types/api";

interface EmotionCaptureModalProps {
  employees: Employee[];
  onCaptured: () => void;
  onClose: () => void;
}

export const EmotionCaptureModal: React.FC<EmotionCaptureModalProps> = ({
  employees,
  onCaptured,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [tab, setTab] = useState<"camera" | "manual">("camera");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<string>("");
  const [deviceId, setDeviceId] = useState("WEB-CAM-KIOSK-01");
  const [notes, setNotes] = useState("");

  // Manual ingestion fields
  const [smileScore, setSmileScore] = useState<number>(82);
  const [dominantEmotion, setDominantEmotion] = useState<string>("happy");
  const [verificationMethod, setVerificationMethod] = useState<string>("kiosk");

  const [submitting, setSubmitting] = useState(false);
  const [cameraResult, setCameraResult] = useState<CameraAnalyzeResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      stopCamera();
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
    } catch {
      setCameraError("Webcam unavailable or permission denied. Use Manual / Kiosk Ingest tab.");
    }
  }, [stopCamera]);

  useEffect(() => {
    if (tab === "camera") {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
  }, [tab, startCamera, stopCamera]);

  const handleCameraScan = async () => {
    if (!videoRef.current) return;
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setCameraResult(null);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = videoRef.current.videoWidth || 640;
      canvas.height = videoRef.current.videoHeight || 480;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context failed");
      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);
      const base64 = canvas.toDataURL("image/jpeg", 0.9);

      const res = await api.analyzeCameraEmotion({
        image_base64: base64,
        employee_id: selectedEmployeeId || undefined,
        verification_method: "face",
        device_id: deviceId.trim() || "WEB-CAM-KIOSK-01",
        notes: notes.trim() || undefined,
      });

      setCameraResult(res);
      if (res.identified && res.log) {
        setSuccessMsg(res.message);
        onCaptured();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to analyze camera frame.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedEmployeeId) {
      setErrorMsg("Please select an employee.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await api.captureEmotionLog({
        employee_id: selectedEmployeeId,
        smile_score: smileScore,
        confidence: 0.96,
        dominant_emotion: dominantEmotion,
        verification_method: verificationMethod,
        device_id: deviceId.trim() || "KIOSK-01",
        notes: notes.trim() || undefined,
      });

      setSuccessMsg("Emotion & Smile Score record logged successfully!");
      onCaptured();
      setTimeout(() => {
        stopCamera();
        onClose();
      }, 900);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to log emotion record.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden border border-[#EAF0F8] flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <Smile className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#142D52]">
                Emotion & Smile Score Capture
              </h3>
              <p className="text-xs text-[#64748B]">
                Live OpenCV camera smile detection or kiosk telemetry ingestion
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="p-2 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8]/50 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-6 pt-4 flex gap-2 border-b border-[#EAF0F8]">
          <button
            type="button"
            onClick={() => {
              setTab("camera");
              setErrorMsg(null);
            }}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
              tab === "camera"
                ? "border-[#142D52] text-[#142D52]"
                : "border-transparent text-[#64748B] hover:text-[#142D52]"
            }`}
          >
            <Camera className="w-4 h-4" />
            <span>Live Camera Smile Scan</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab("manual");
              setErrorMsg(null);
            }}
            className={`px-4 py-2.5 text-xs font-bold border-b-2 transition flex items-center gap-2 ${
              tab === "manual"
                ? "border-[#142D52] text-[#142D52]"
                : "border-transparent text-[#64748B] hover:text-[#142D52]"
            }`}
          >
            <Sliders className="w-4 h-4" />
            <span>Kiosk / Manual Telemetry Log</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-4 flex-1">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          {tab === "camera" ? (
            <div className="space-y-4">
              <div className="relative aspect-[16/10] bg-slate-950 rounded-2xl overflow-hidden border border-[#EAF0F8] flex items-center justify-center">
                {cameraError ? (
                  <div className="p-6 text-center text-white/80 space-y-2">
                    <AlertTriangle className="w-7 h-7 text-amber-400 mx-auto" />
                    <p className="text-xs">{cameraError}</p>
                  </div>
                ) : (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform -scale-x-100"
                  />
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                    Employee (Optional — Auto-detects Face if Blank)
                  </label>
                  <select
                    value={selectedEmployeeId}
                    onChange={(e) => setSelectedEmployeeId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
                  >
                    <option value="">Auto-Identify via Face Biometrics</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} ({e.employee_id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                    Kiosk / Terminal ID
                  </label>
                  <input
                    type="text"
                    value={deviceId}
                    onChange={(e) => setDeviceId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              {cameraResult && (
                <div
                  className={`p-4 rounded-xl border text-xs space-y-2 ${
                    cameraResult.identified
                      ? "bg-emerald-50/70 border-emerald-200"
                      : "bg-amber-50/70 border-amber-200"
                  }`}
                >
                  <div className="flex items-center justify-between font-bold text-[#142D52]">
                    <span>
                      {cameraResult.identified
                        ? `${cameraResult.employee_name} (${cameraResult.employee_id})`
                        : "Unidentified Face"}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full bg-[#142D52] text-white text-[11px]">
                      Smile: {cameraResult.smile_score}% • {cameraResult.dominant_emotion.toUpperCase()}
                    </span>
                  </div>
                  <p className="text-[#64748B]">{cameraResult.message}</p>
                </div>
              )}

              <button
                type="button"
                onClick={handleCameraScan}
                disabled={submitting || Boolean(cameraError)}
                className="w-full py-3 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Scan className="w-4 h-4" />
                )}
                <span>Capture Smile & Log Emotion</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleManualSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                    Employee *
                  </label>
                  <select
                    required
                    value={selectedEmployeeId}
                    onChange={(e) => setSelectedEmployeeId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
                  >
                    <option value="">Select Employee...</option>
                    {employees.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.full_name} ({e.employee_id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                    Dominant Emotion
                  </label>
                  <select
                    value={dominantEmotion}
                    onChange={(e) => setDominantEmotion(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
                  >
                    <option value="happy">Happy / Smiling</option>
                    <option value="neutral">Neutral</option>
                    <option value="surprised">Surprised</option>
                    <option value="sad">Sad / Low Mood</option>
                    <option value="stressed">Stressed</option>
                    <option value="angry">Angry</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase text-[#64748B]">
                    Smile Score
                  </label>
                  <span className="text-sm font-extrabold text-[#142D52]">{smileScore}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={0.5}
                  value={smileScore}
                  onChange={(e) => setSmileScore(Number(e.target.value))}
                  className="w-full accent-[#142D52]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                    Verification Method
                  </label>
                  <select
                    value={verificationMethod}
                    onChange={(e) => setVerificationMethod(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-medium text-[#142D52]"
                  >
                    <option value="kiosk">Kiosk Terminal</option>
                    <option value="face">Face Recognition</option>
                    <option value="fingerprint">Fingerprint + Camera</option>
                    <option value="manual">Manual HR Check</option>
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                    Device / Terminal ID
                  </label>
                  <input
                    type="text"
                    value={deviceId}
                    onChange={(e) => setDeviceId(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                  Notes (Optional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Morning shift entry check-in"
                  className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-xs"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {submitting ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                <span>Submit Emotion Log</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
