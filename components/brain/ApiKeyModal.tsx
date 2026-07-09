"use client";

import { useEffect, useState } from "react";
import { Loader2, KeyRound, Trash2, X } from "lucide-react";

export function ApiKeyModal({
    open,
    onClose,
}: {
    open: boolean;
    onClose: () => void;
}) {
    const [apiKey, setApiKey] = useState("");
    const [configured, setConfigured] = useState(false);
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);

    async function load() {
        setLoading(true);

        try {
            const res = await fetch("/api/client/settings/api-key");

            const json = await res.json();

            setConfigured(json.hasKey);
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        if (!open) return;

        const handle = window.setTimeout(() => {
            void load();
        }, 0);
        return () => window.clearTimeout(handle);
    }, [open]);

    async function save() {
        setSaving(true);

        try {
            const res = await fetch("/api/client/settings/api-key", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    apiKey,
                }),
            });

            if (!res.ok) {
                alert("Invalid API key.");
                return;
            }

            setApiKey("");
            setConfigured(true);
        } finally {
            setSaving(false);
        }
    }

    async function remove() {
        if (!confirm("Remove OpenAI API Key?")) {
            return;
        }

        await fetch("/api/client/settings/api-key", {
            method: "DELETE",
        });

        setConfigured(false);
    }

    if (!open) return null;

    return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
    <div className="w-full max-w-md rounded-xl border border-gray-200 bg-white/95 shadow-2xl backdrop-blur-md">

      <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-cyan-600" />
          <span className="font-semibold text-gray-900">
            OpenAI API Key
          </span>
        </div>

        <button
          onClick={onClose}
          className="rounded p-1 transition hover:bg-gray-100"
        >
          <X className="h-5 w-5 text-gray-600" />
        </button>
      </div>

      <div className="space-y-4 p-5">

        {loading ? (
          <div className="flex justify-center py-6">
            <Loader2 className="h-6 w-6 animate-spin text-cyan-600" />
          </div>
        ) : (
          <>
            <input
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-proj-..."
              type="password"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-gray-900 placeholder:text-gray-400 focus:border-cyan-500 focus:outline-none"
            />

            <div className="text-sm text-gray-600">
              {configured
                ? "✓ API key configured"
                : "No API key configured"}
            </div>

            <div className="flex justify-between">

              <button
                onClick={remove}
                className="flex items-center gap-2 rounded-lg border border-red-300 px-4 py-2 text-red-600 transition hover:bg-red-50"
              >
                <Trash2 className="h-4 w-4" />
                Remove
              </button>

              <button
                disabled={saving}
                onClick={save}
                className="rounded-lg bg-cyan-600 px-5 py-2 font-medium text-white transition hover:bg-cyan-700 disabled:opacity-50"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  "Save"
                )}
              </button>

            </div>
          </>
        )}

      </div>
    </div>
  </div>
);
}
