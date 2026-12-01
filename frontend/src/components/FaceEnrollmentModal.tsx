"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import {
  Camera,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  X,
  Upload,
  ArrowRight,
  ShieldCheck,
  RotateCcw,
  Lock,
  ArrowLeft,
  ArrowUp,
  ArrowDown,
  Crosshair,
} from "lucide-react";
import { api } from "@/lib/api";
import { FaceSampleInput } from "@/types/api";

interface FaceEnrollmentProps {
  employeeId: string;
  employeeName: string;
  onEnrollmentComplete?: () => void;
  onCancel?: () => void;
}

type AngleStep = "center" | "left" | "right" | "top" | "bottom";

interface StepConfig {
  angle: AngleStep;
  shortTitle: string;
  label: string;
  instruction: string;
  tip: string;
  directionHint: string;
}

const STEPS: StepConfig[] = [
  {
    angle: "center",
    shortTitle: "Straight",
    label: "Step 1 of 5 • Straight",
    instruction: "Keep your face straight inside the oval",
    tip: "Look directly at the camera lens with a neutral or natural expression and keep eyes open.",
    directionHint: "LOOK STRAIGHT AHEAD",
  },
  {
    angle: "left",
    shortTitle: "Left",
    label: "Step 2 of 5 • Left Turn",
    instruction: "Turn your face slightly to the LEFT",
    tip: "Rotate your head gently ~15°–20° to the left while keeping both eyes visible.",
    directionHint: "TURN HEAD LEFT",
  },
  {
    angle: "right",
    shortTitle: "Right",
    label: "Step 3 of 5 • Right Turn",
    instruction: "Turn your face slightly to the RIGHT",
    tip: "Rotate your head gently ~15°–20° to the right while keeping shoulders steady.",
    directionHint: "TURN HEAD RIGHT",
  },
  {
    angle: "top",
    shortTitle: "Top",
    label: "Step 4 of 5 • Look Up",
    instruction: "Tilt your chin slightly UPWARDS",
    tip: "Raise your chin slightly upward (~15°) while keeping your eyes toward the camera.",
    directionHint: "TILT CHIN UP",
  },
  {
    angle: "bottom",
    shortTitle: "Bottom",
    label: "Step 5 of 5 • Look Down",
    instruction: "Tilt your chin slightly DOWNWARDS",
    tip: "Lower your chin gently (~15°) so your forehead and upper face are clearly captured.",
    directionHint: "TILT CHIN DOWN",
  },
];

export const FaceEnrollmentModal: React.FC<FaceEnrollmentProps> = ({
  employeeId,
  employeeName,
  onEnrollmentComplete,
  onCancel,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0);
  const [captureFlash, setCaptureFlash] = useState(false);
  const [capturedSamples, setCapturedSamples] = useState<{
    [key in AngleStep]?: string;
  }>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const currentStep = STEPS[currentStepIdx];
  const capturedCount = STEPS.filter((s) => Boolean(capturedSamples[s.angle])).length;
  const allCaptured = capturedCount === STEPS.length;

  // Highest sequentially unlocked index (cannot jump past first uncaptured step)
  const firstUncapturedIdx = STEPS.findIndex((s) => !capturedSamples[s.angle]);
  const maxUnlockedIdx = firstUncapturedIdx === -1 ? STEPS.length - 1 : firstUncapturedIdx;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setCameraReady(false);
  }, []);

  const startCamera = useCallback(async () => {
    try {
      setCameraError(null);
      stopCamera();
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" },
      });
      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
      }
      setCameraReady(true);
    } catch {
      setCameraError("Camera access denied or device not found. You can also upload photos below.");
      setCameraReady(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    startCamera();
    return () => {
      stopCamera();
    };
  }, [startCamera, stopCamera]);

  const advanceToNextPending = (updatedSamples: { [key in AngleStep]?: string }) => {
    const nextIdx = STEPS.findIndex((s) => !updatedSamples[s.angle]);
    if (nextIdx !== -1) {
      setCurrentStepIdx(nextIdx);
    }
  };

  // Capture photo for current active angle
  const captureCurrentAngle = () => {
    if (!videoRef.current || !cameraReady) return;
    const canvas = document.createElement("canvas");
    canvas.width = videoRef.current.videoWidth || 640;
    canvas.height = videoRef.current.videoHeight || 480;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // Mirror horizontally to match preview orientation
    ctx.translate(canvas.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

    const base64 = canvas.toDataURL("image/jpeg", 0.9);

    setCaptureFlash(true);
    setTimeout(() => setCaptureFlash(false), 350);

    const updated = {
      ...capturedSamples,
      [currentStep.angle]: base64,
    };
    setCapturedSamples(updated);
    advanceToNextPending(updated);
  };

  // Upload photo fallback for current active step
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const base64 = reader.result as string;
      const updated = {
        ...capturedSamples,
        [currentStep.angle]: base64,
      };
      setCapturedSamples(updated);
      advanceToNextPending(updated);
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  // Retake a specific already-captured angle
  const retakeSample = (angle: AngleStep) => {
    const targetIdx = STEPS.findIndex((s) => s.angle === angle);
    setCapturedSamples((prev) => {
      const next = { ...prev };
      delete next[angle];
      return next;
    });
    if (targetIdx !== -1) setCurrentStepIdx(targetIdx);
  };

  const handleResetAll = () => {
    setCapturedSamples({});
    setCurrentStepIdx(0);
    setStatusMessage(null);
  };

  const handleSaveEnrollment = async () => {
    setIsSubmitting(true);
    setStatusMessage(null);

    try {
      const payload: FaceSampleInput[] = STEPS.map((s, idx) => ({
        sample_index: idx + 1,
        angle: s.angle,
        image_base64: capturedSamples[s.angle] || "",
      })).filter((s) => Boolean(s.image_base64));

      if (payload.length < 5) {
        throw new Error(
          "All 5 angles (Straight, Left, Right, Top, Bottom) must be captured and unlocked before saving."
        );
      }

      await api.enrollFaceBatch(employeeId, payload);
      setStatusMessage({
        type: "success",
        text: "All 5 face angles enrolled and saved successfully!",
      });

      setTimeout(() => {
        stopCamera();
        if (onEnrollmentComplete) onEnrollmentComplete();
      }, 1200);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to enroll face samples on backend.";
      setStatusMessage({ type: "error", text: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderDirectionIcon = (angle: AngleStep) => {
    switch (angle) {
      case "center":
        return <Crosshair className="w-5 h-5 text-emerald-400" />;
      case "left":
        return <ArrowLeft className="w-5 h-5 text-amber-300 animate-pulse" />;
      case "right":
        return <ArrowRight className="w-5 h-5 text-amber-300 animate-pulse" />;
      case "top":
        return <ArrowUp className="w-5 h-5 text-amber-300 animate-pulse" />;
      case "bottom":
        return <ArrowDown className="w-5 h-5 text-amber-300 animate-pulse" />;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl overflow-hidden border border-[#EAF0F8] flex flex-col max-h-[94vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between bg-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#142D52]">
                Face Registration — 5-Angle Biometric Capture
              </h3>
              <p className="text-xs text-[#64748B]">
                Employee: <span className="font-semibold text-[#142D52]">{employeeName}</span> •{" "}
                <span className="font-medium text-emerald-700">{capturedCount} / 5 Captured</span>
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              stopCamera();
              if (onCancel) onCancel();
            }}
            className="p-2 text-[#64748B] hover:text-[#142D52] hover:bg-[#EAF0F8]/50 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* Status Message */}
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

          {/* Camera Viewport + Face Positioning Guide */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-stretch">
            {/* Live Camera Box (7 cols) */}
            <div className="md:col-span-7 relative aspect-[4/3] bg-slate-950 rounded-2xl overflow-hidden border-2 border-[#EAF0F8] flex items-center justify-center shadow-inner">
              {cameraError ? (
                <div className="p-6 text-center text-white/85 space-y-3">
                  <AlertTriangle className="w-8 h-8 text-amber-400 mx-auto" />
                  <p className="text-xs max-w-xs mx-auto">{cameraError}</p>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 bg-white text-[#142D52] rounded-lg text-xs font-semibold hover:bg-gray-100 transition shadow"
                  >
                    Upload Photo Instead
                  </button>
                </div>
              ) : (
                <>
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover transform -scale-x-100"
                  />

                  {/* Face Alignment Oval Overlay */}
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div
                      className={`w-52 h-68 rounded-[50%] border-3 transition-all duration-300 shadow-[0_0_0_9999px_rgba(10,20,38,0.45)] flex items-center justify-center relative ${
                        captureFlash
                          ? "border-emerald-400 scale-105"
                          : allCaptured
                          ? "border-emerald-400 border-solid"
                          : "border-white/80 border-dashed"
                      }`}
                    >
                      {/* Directional positioning arrow around the oval */}
                      {!allCaptured && currentStep.angle === "left" && (
                        <div className="absolute -left-10 bg-black/70 text-amber-300 p-1.5 rounded-full">
                          <ArrowLeft className="w-5 h-5 animate-pulse" />
                        </div>
                      )}
                      {!allCaptured && currentStep.angle === "right" && (
                        <div className="absolute -right-10 bg-black/70 text-amber-300 p-1.5 rounded-full">
                          <ArrowRight className="w-5 h-5 animate-pulse" />
                        </div>
                      )}
                      {!allCaptured && currentStep.angle === "top" && (
                        <div className="absolute -top-10 bg-black/70 text-amber-300 p-1.5 rounded-full">
                          <ArrowUp className="w-5 h-5 animate-pulse" />
                        </div>
                      )}
                      {!allCaptured && currentStep.angle === "bottom" && (
                        <div className="absolute -bottom-10 bg-black/70 text-amber-300 p-1.5 rounded-full">
                          <ArrowDown className="w-5 h-5 animate-pulse" />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Top Camera Guidance Overlay Banner */}
                  <div className="absolute top-3 inset-x-3 flex justify-center pointer-events-none">
                    <div
                      className={`px-4 py-2 rounded-full backdrop-blur-md text-white text-xs font-semibold flex items-center gap-2 shadow-lg border ${
                        allCaptured
                          ? "bg-emerald-700/90 border-emerald-400/50"
                          : "bg-[#142D52]/90 border-white/15"
                      }`}
                    >
                      {allCaptured ? (
                        <>
                          <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                          <span>All 5 Angles Captured! Ready to Save</span>
                        </>
                      ) : (
                        <>
                          {renderDirectionIcon(currentStep.angle)}
                          <span>{currentStep.instruction}</span>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Capture Flash Feedback */}
                  {captureFlash && (
                    <div className="absolute inset-0 bg-emerald-400/25 pointer-events-none transition-opacity" />
                  )}
                </>
              )}
            </div>

            {/* Right Guidance & Capture Controls (5 cols) */}
            <div className="md:col-span-5 flex flex-col justify-between space-y-4">
              {/* Active Face Position Guide Card */}
              <div
                className={`p-4 rounded-2xl border space-y-2.5 ${
                  allCaptured
                    ? "bg-emerald-50 border-emerald-200"
                    : "bg-[#EAF0F8]/55 border-[#EAF0F8]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#142D52]">
                    {allCaptured ? "Registration Complete" : currentStep.label}
                  </span>
                  {!allCaptured && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#142D52] text-white">
                      {currentStep.directionHint}
                    </span>
                  )}
                </div>

                <h4 className="text-sm font-bold text-[#142D52]">
                  {allCaptured
                    ? "All 5 angle photos captured and verified!"
                    : currentStep.instruction}
                </h4>

                <p className="text-xs text-[#64748B] leading-relaxed">
                  {allCaptured
                    ? "Review your 5 captured angles below. Click any angle if you wish to retake it, or click Save to enroll."
                    : currentStep.tip}
                </p>

                {/* Helpful Positioning Checklist */}
                {!allCaptured && (
                  <ul className="pt-2 border-t border-[#142D52]/10 space-y-1 text-[11px] text-[#475569]">
                    <li>• Keep face centered inside the dashed oval</li>
                    <li>• Ensure bright, even lighting on your face</li>
                    <li>• Remove masks or dark sunglasses</li>
                  </ul>
                )}
              </div>

              {/* Action Buttons */}
              <div className="space-y-2.5">
                {!allCaptured ? (
                  <button
                    type="button"
                    onClick={captureCurrentAngle}
                    disabled={!cameraReady || Boolean(cameraError)}
                    className="w-full py-3.5 bg-[#142D52] text-white rounded-xl text-xs font-bold hover:bg-[#1e3a66] transition flex items-center justify-center gap-2 shadow-sm disabled:opacity-50"
                  >
                    <Camera className="w-4 h-4" />
                    <span>Capture {currentStep.shortTitle} Photo</span>
                  </button>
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
                        <span>Saving Biometrics...</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Save 5-Angle Biometrics</span>
                      </>
                    )}
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={allCaptured}
                    className="py-2.5 bg-white border border-[#142D52]/20 text-[#142D52] rounded-xl text-xs font-semibold hover:bg-[#EAF0F8]/50 transition flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#64748B]" />
                    <span>Upload Photo</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleResetAll}
                    disabled={capturedCount === 0}
                    className="py-2.5 bg-white border border-gray-200 text-[#64748B] rounded-xl text-xs font-semibold hover:text-[#142D52] hover:bg-gray-50 transition flex items-center justify-center gap-1.5 disabled:opacity-40"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset All</span>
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

          {/* BOTTOM SECTION: 5-Angle Sequential Locked -> Green Captured Strip */}
          <div className="pt-2 border-t border-[#EAF0F8] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#64748B]">
                Face Capture Status (Locked until photo captured)
              </span>
              <span className="text-[11px] font-semibold text-[#142D52]">
                {capturedCount} of 5 Completed
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {STEPS.map((s, idx) => {
                const sample = capturedSamples[s.angle];
                const isCaptured = Boolean(sample);
                const isActive = !isCaptured && idx === currentStepIdx;
                const isLocked = !isCaptured && idx > maxUnlockedIdx;

                return (
                  <div
                    key={s.angle}
                    onClick={() => {
                      if (!isLocked) {
                        setCurrentStepIdx(idx);
                      }
                    }}
                    className={`rounded-xl border-2 p-2.5 transition-all flex flex-col gap-2 relative ${
                      isCaptured
                        ? "border-emerald-500 bg-emerald-50/90 shadow-xs cursor-pointer"
                        : isActive
                        ? "border-[#142D52] bg-[#EAF0F8]/70 shadow-sm ring-2 ring-[#142D52]/15 cursor-pointer"
                        : "border-gray-200 bg-gray-100/90 opacity-75 cursor-not-allowed"
                    }`}
                  >
                    {/* Preview Box or Locked State */}
                    <div
                      className={`aspect-[4/3] rounded-lg overflow-hidden relative flex flex-col items-center justify-center ${
                        isCaptured
                          ? "bg-emerald-950/10 border border-emerald-300"
                          : isActive
                          ? "bg-white border border-dashed border-[#142D52]/40"
                          : "bg-gray-200/70 border border-gray-300/60"
                      }`}
                    >
                      {isCaptured && sample ? (
                        <>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={sample}
                            alt={s.shortTitle}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              retakeSample(s.angle);
                            }}
                            title={`Retake ${s.shortTitle}`}
                            className="absolute inset-0 bg-black/55 opacity-0 hover:opacity-100 transition flex flex-col items-center justify-center text-white gap-1"
                          >
                            <RotateCcw className="w-4 h-4" />
                            <span className="text-[10px] font-bold">Retake</span>
                          </button>
                        </>
                      ) : (
                        <div className="flex flex-col items-center justify-center gap-1 p-2 text-center">
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center ${
                              isActive
                                ? "bg-[#142D52]/10 text-[#142D52]"
                                : "bg-gray-300/70 text-gray-500"
                            }`}
                          >
                            <Lock className="w-4 h-4" />
                          </div>
                          <span
                            className={`text-[10px] font-semibold ${
                              isActive ? "text-[#142D52]" : "text-gray-500"
                            }`}
                          >
                            {isActive ? "Ready to Capture" : "Locked"}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Label + Status Badge */}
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
                        {idx + 1}. {s.shortTitle}
                      </span>

                      {isCaptured ? (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold shrink-0">
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          Captured
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                            isActive
                              ? "bg-amber-100 text-amber-800 border border-amber-300"
                              : "bg-gray-200 text-gray-600"
                          }`}
                        >
                          <Lock className="w-2.5 h-2.5" />
                          Locked
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-[#EAF0F8] bg-gray-50 flex items-center justify-between">
          <button
            type="button"
            onClick={() => {
              stopCamera();
              if (onCancel) onCancel();
            }}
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
                <span>Processing Biometric Vectors...</span>
              </>
            ) : (
              <>
                <span>Save 5-Angle Biometrics</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
