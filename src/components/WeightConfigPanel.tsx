"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, History, RotateCcw, Save, Sliders } from "lucide-react";
import { validateWeightGuardrails } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { cn, formatDateTimeId } from "@/lib/utils";

export function WeightConfigPanel() {
  const { weights, weightHistory, updateWeights, resetWeightsToDefault } =
    useScopeStore();

  const [dPct, setDPct] = useState(Math.round(weights.w_damage * 100));
  const [bPct, setBPct] = useState(Math.round(weights.w_safety * 100));
  const [sPct, setSPct] = useState(Math.round(weights.w_students * 100));
  const [tPct, setTPct] = useState(Math.round(weights.w_waiting * 100));
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    setDPct(Math.round(weights.w_damage * 100));
    setBPct(Math.round(weights.w_safety * 100));
    setSPct(Math.round(weights.w_students * 100));
    setTPct(Math.round(weights.w_waiting * 100));
  }, [weights]);

  const draftWeights = {
    w_damage: dPct / 100,
    w_safety: bPct / 100,
    w_students: sPct / 100,
    w_waiting: tPct / 100,
  };
  const validation = validateWeightGuardrails(draftWeights);
  const totalPct = dPct + bPct + sPct + tPct;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateWeights(draftWeights, reason);
    if (res.ok) {
      setReason("");
      setFeedback("Bobot prioritas diperbarui & seluruh peringkat dihitung ulang.");
      setTimeout(() => setFeedback(null), 4000);
    } else if (res.errors.length > 0) {
      setFeedback(res.errors[0]);
    }
  };

  const handleReset = async () => {
    await resetWeightsToDefault();
    setFeedback("Bobot dikembalikan ke standar default (35 / 35 / 15 / 15).");
    setTimeout(() => setFeedback(null), 4000);
  };

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Sliders className="h-4 w-4 text-blue-600" />
            Konfigurasi Bobot Prioritas &amp; Guardrail Anti-Bias
          </h2>
          <p className="text-xs text-slate-500">
            Wajib K + B ≥ 60%, masing-masing ≥ 25%, D &amp; T antara 5%–25%, total
            = 100%.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          <History className="h-3.5 w-3.5" />
          Audit Histori ({weightHistory.length})
        </button>
      </div>

      <form onSubmit={handleSave} className="mt-4 space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              label: "w₁ Kerusakan (K)",
              min: 25,
              max: 70,
              value: dPct,
              setter: setDPct,
              hint: "Min 25%",
            },
            {
              label: "w₂ Keselamatan (B)",
              min: 25,
              max: 70,
              value: bPct,
              setter: setBPct,
              hint: "Min 25%",
            },
            {
              label: "w₃ Dampak Siswa (D)",
              min: 5,
              max: 25,
              value: sPct,
              setter: setSPct,
              hint: "5%–25%",
            },
            {
              label: "w₄ Lama Tunggu (T)",
              min: 5,
              max: 25,
              value: tPct,
              setter: setTPct,
              hint: "5%–25%",
            },
          ].map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3"
            >
              <div className="flex items-center justify-between text-xs font-semibold text-slate-800">
                <span>{item.label}</span>
                <span className="rounded bg-white px-1.5 py-0.5 font-mono text-blue-700 ring-1 ring-slate-200">
                  {item.value}%
                </span>
              </div>
              <input
                type="range"
                min={item.min}
                max={item.max}
                step={5}
                value={item.value}
                onChange={(e) => item.setter(Number(e.target.value))}
                className="mt-2 w-full accent-blue-600"
              />
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                <span>Batas: {item.hint}</span>
                <input
                  type="number"
                  min={item.min}
                  max={item.max}
                  value={item.value}
                  onChange={(e) => item.setter(Number(e.target.value))}
                  className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right font-mono text-xs text-slate-800"
                />
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
          <div>
            Total Bobot:{" "}
            <span
              className={cn(
                "font-bold",
                totalPct === 100 ? "text-emerald-700" : "text-red-600"
              )}
            >
              {totalPct}%
            </span>{" "}
            • Fisik + Keselamatan (w₁ + w₂):{" "}
            <span
              className={cn(
                "font-bold",
                dPct + bPct >= 60 ? "text-emerald-700" : "text-red-600"
              )}
            >
              {dPct + bPct}%
            </span>
          </div>
        </div>

        {!validation.valid && (
          <div className="rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-800">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Konfigurasi melanggar guardrail tata kelola:
            </div>
            <ul className="mt-1 list-disc pl-5">
              {validation.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {feedback && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs font-medium text-emerald-800">
            {feedback}
          </div>
        )}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Alasan perubahan bobot (opsional, dicatat di audit histori)..."
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-blue-500 focus:outline-none"
          />
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Default (35/35/15/15)
            </button>
            <button
              type="submit"
              disabled={!validation.valid}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Save className="h-3.5 w-3.5" />
              Terapkan Bobot
            </button>
          </div>
        </div>
      </form>

      {showHistory && (
        <div className="mt-4 space-y-2 border-t border-slate-200 pt-3">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
            Riwayat Audit Perubahan Bobot
          </h3>
          <div className="max-h-44 space-y-1.5 overflow-y-auto">
            {weightHistory.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono font-semibold text-slate-800">
                    K={Math.round(h.w_damage * 100)}% • B=
                    {Math.round(h.w_safety * 100)}% • D=
                    {Math.round(h.w_students * 100)}% • T=
                    {Math.round(h.w_waiting * 100)}%
                  </span>
                  <p className="text-slate-600">{h.reason}</p>
                </div>
                <div className="text-right text-[11px] text-slate-500">
                  <div>{h.changed_by_role}</div>
                  <div>{formatDateTimeId(h.created_at)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
