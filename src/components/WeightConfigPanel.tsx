"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, CheckCircle2, History, RotateCcw, Save } from "lucide-react";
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
  const physicalSafetyPct = dPct + bPct;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await updateWeights(draftWeights, reason);
    if (res.ok) {
      setReason("");
      setFeedback(
        "Bobot prioritas diperbarui dan seluruh urutan sekolah telah dihitung ulang."
      );
      setTimeout(() => setFeedback(null), 4000);
    } else if (res.errors.length > 0) {
      setFeedback(res.errors[0]);
    }
  };

  const handleReset = async () => {
    await resetWeightsToDefault();
    setFeedback("Bobot dikembalikan ke standar awal (35 / 35 / 15 / 15).");
    setTimeout(() => setFeedback(null), 4000);
  };

  const controls = [
    {
      label: "Kerusakan Fisik (K)",
      code: "w₁",
      min: 25,
      max: 70,
      value: dPct,
      setter: setDPct,
      hint: "Min. 25%",
      barColor: "bg-[#134e4a]",
    },
    {
      label: "Risiko Keselamatan (B)",
      code: "w₂",
      min: 25,
      max: 70,
      value: bPct,
      setter: setBPct,
      hint: "Min. 25%",
      barColor: "bg-[#9f1d22]",
    },
    {
      label: "Siswa Terdampak (D)",
      code: "w₃",
      min: 5,
      max: 25,
      value: sPct,
      setter: setSPct,
      hint: "5%–25%",
      barColor: "bg-[#3b428a]",
    },
    {
      label: "Lama Tunggu (T)",
      code: "w₄",
      min: 5,
      max: 25,
      value: tPct,
      setter: setTPct,
      hint: "5%–25%",
      barColor: "bg-[#a16207]",
    },
  ];

  const barTotal = Math.max(1, totalPct);

  return (
    <section className="rounded-xl border border-[#e2dfd6] bg-white p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efede6] pb-4">
        <div>
          <h2 className="text-base font-bold text-[#1a1c19]">
            Pengaturan Bobot Prioritas &amp; Batas Kewajaran
          </h2>
          <p className="mt-0.5 text-xs text-[#646964]">
            Gabungan Kerusakan (K) dan Keselamatan (B) wajib minimal 60%,
            masing-masing minimal 25%, sedangkan D dan T dibatasi 5%–25% agar
            sekolah kecil tetap adil.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-3 py-1.5 text-xs font-medium text-[#535853] transition-colors hover:bg-[#f1efe8] hover:text-[#1a1c19]"
        >
          <History className="h-3.5 w-3.5" />
          Riwayat Perubahan ({weightHistory.length})
        </button>
      </div>

      {/* Live Visual Composition Bar */}
      <div className="mt-4 space-y-1.5">
        <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#f1efe8]">
          {controls.map((c) => (
            <div
              key={c.code}
              style={{ width: `${(Math.max(0, c.value) / barTotal) * 100}%` }}
              className={cn("h-full transition-all", c.barColor)}
              title={`${c.label}: ${c.value}%`}
            />
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#646964]">
          {controls.map((c) => (
            <span key={c.code} className="inline-flex items-center gap-1.5">
              <span className={cn("h-2 w-2 rounded-full", c.barColor)} />
              {c.label}: <strong className="tabular-nums text-[#1a1c19]">{c.value}%</strong>
            </span>
          ))}
        </div>
      </div>

      <form onSubmit={handleSave} className="mt-5 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {controls.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-[#e7e4dc] bg-[#faf9f5] p-3.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1a1c19]">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-[#737873]">
                    Batas {item.hint}
                  </div>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[#134e4a]">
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
                className="scope-slider mt-3 w-full"
              />

              <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#646964]">
                <span>Ubah angka</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min={item.min}
                    max={item.max}
                    value={item.value}
                    onChange={(e) => item.setter(Number(e.target.value))}
                    className="w-14 rounded-md border border-[#cfc9bc] bg-white px-2 py-1 text-right font-mono text-xs tabular-nums text-[#1a1c19]"
                  />
                  <span>%</span>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Live Guardrail Status Bar */}
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-lg border border-[#e7e4dc] bg-[#faf9f5] px-4 py-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[#646964]">Total Bobot:</span>
            <span
              className={cn(
                "tabular-nums font-bold",
                totalPct === 100 ? "text-[#1b603b]" : "text-[#9f1d22]"
              )}
            >
              {totalPct}%
            </span>
            <span className="text-[11px] text-[#737873]">(wajib 100%)</span>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[#646964]">Fisik + Keselamatan (K + B):</span>
            <span
              className={cn(
                "tabular-nums font-bold",
                physicalSafetyPct >= 60 ? "text-[#1b603b]" : "text-[#9f1d22]"
              )}
            >
              {physicalSafetyPct}%
            </span>
            <span className="text-[11px] text-[#737873]">(minimal 60%)</span>
          </div>
        </div>

        {!validation.valid && (
          <div className="rounded-lg border border-[#efcaca] bg-[#fdf2f2] p-3 text-xs text-[#9f1d22]">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertCircle className="h-4 w-4 shrink-0" />
              Pengaturan bobot belum memenuhi batas kewajaran:
            </div>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              {validation.errors.map((err) => (
                <li key={err}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {feedback && (
          <div className="flex items-center gap-2 rounded-lg border border-[#b8dfc6] bg-[#edf7f1] px-3.5 py-2.5 text-xs font-medium text-[#1b603b]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {feedback}
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
          <input
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Catat alasan penyesuaian bobot (opsional, terekam di riwayat)..."
            className="flex-1 rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b]"
          />
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-xs font-semibold text-[#535853] transition-colors hover:bg-[#f1efe8] hover:text-[#1a1c19]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Standar (35/35/15/15)
            </button>
            <button
              type="submit"
              disabled={!validation.valid}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0e3b38] disabled:cursor-not-allowed disabled:bg-[#cfc9bc]"
            >
              <Save className="h-3.5 w-3.5" />
              Terapkan Bobot
            </button>
          </div>
        </div>
      </form>

      {showHistory && (
        <div className="mt-5 space-y-2.5 border-t border-[#efede6] pt-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.06em] text-[#646964]">
            Riwayat Perubahan Bobot
          </h3>
          <div className="max-h-52 divide-y divide-[#efede6] overflow-y-auto rounded-lg border border-[#e7e4dc] bg-[#faf9f5]">
            {weightHistory.map((h) => (
              <div
                key={h.id}
                className="flex flex-wrap items-start justify-between gap-2 px-3.5 py-2.5 text-xs"
              >
                <div>
                  <div className="font-mono text-[12px] font-semibold tabular-nums text-[#1a1c19]">
                    K {Math.round(h.w_damage * 100)}% · B{" "}
                    {Math.round(h.w_safety * 100)}% · D{" "}
                    {Math.round(h.w_students * 100)}% · T{" "}
                    {Math.round(h.w_waiting * 100)}%
                  </div>
                  <p className="mt-0.5 text-[#535853]">{h.reason}</p>
                </div>
                <div className="text-right text-[11px] text-[#737873]">
                  <div className="font-medium text-[#535853]">
                    {h.changed_by_role}
                  </div>
                  <div className="tabular-nums">
                    {formatDateTimeId(h.created_at)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
