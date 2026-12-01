"use client";

import React, { useState, useEffect } from "react";
import { X, Shield, RefreshCw, AlertTriangle } from "lucide-react";
import { api } from "@/lib/api";
import { AdminAccount } from "@/types/api";

interface AdminAccountModalProps {
  isOpen: boolean;
  editingAdmin: AdminAccount | null;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

export const AdminAccountModal: React.FC<AdminAccountModalProps> = ({
  isOpen,
  editingAdmin,
  onClose,
  onSuccess,
}) => {
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"admin" | "superadmin">("admin");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      if (editingAdmin) {
        setUsername(editingAdmin.username);
        setFullName(editingAdmin.name);
        setEmail(editingAdmin.email);
        setRole(editingAdmin.role);
        setPassword("");
      } else {
        setUsername("");
        setFullName("");
        setEmail("");
        setRole("admin");
        setPassword("");
      }
    }
  }, [isOpen, editingAdmin]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingAdmin) {
        await api.updateAdmin(editingAdmin.id, {
          full_name: fullName.trim(),
          email: email.trim(),
          role,
        });
        onSuccess(`Admin account '${editingAdmin.username}' updated.`);
      } else {
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters.");
        }
        await api.createAdmin({
          username: username.trim(),
          full_name: fullName.trim(),
          email: email.trim(),
          password,
          role,
        });
        onSuccess(`Created new ${role} account '${username.trim()}'.`);
      }
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save admin account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-[#EAF0F8]">
        <div className="px-6 py-4 border-b border-[#EAF0F8] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#EAF0F8] flex items-center justify-center text-[#142D52]">
              <Shield className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-[#142D52]">
              {editingAdmin ? "Edit Admin Account" : "Create Admin Account"}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-[#64748B] hover:text-[#142D52] rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-medium flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
              Username *
            </label>
            <input
              type="text"
              required
              disabled={Boolean(editingAdmin)}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. security_admin"
              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52] disabled:bg-gray-100"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
              Full Name *
            </label>
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Alex Morgan"
              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
              Email Address *
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@smilescore.internal"
              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
              Privilege Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as "admin" | "superadmin")}
              className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs font-semibold text-[#142D52]"
            >
              <option value="admin">Admin (Standard Operations)</option>
              <option value="superadmin">Superadmin (Full Security Control)</option>
            </select>
          </div>

          {!editingAdmin && (
            <div>
              <label className="text-[11px] font-bold uppercase text-[#64748B] block mb-1">
                Initial Password (min 8 chars) *
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2 border border-gray-200 rounded-xl text-xs focus:outline-none focus:border-[#142D52]"
              />
            </div>
          )}

          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-gray-200 text-[#64748B] rounded-xl text-xs font-semibold hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-[#142D52] text-white rounded-xl text-xs font-semibold hover:bg-[#1e3a66] flex items-center gap-2 disabled:opacity-50"
            >
              {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{editingAdmin ? "Save Changes" : "Create Admin"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
