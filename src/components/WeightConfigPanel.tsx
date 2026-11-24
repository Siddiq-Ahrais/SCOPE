"use client";

import React, { useEffect, useId, useMemo, useState } from "react";
import {
  ChevronDown,
  History,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Scale,
} from "lucide-react";
import {
  CivicAlert,
  CollapsibleDisclosure,
  PartitionBar,
  SpringNumber,
  type PartitionSegment,
} from "@/components/ui/CivicPrimitives";
import { validateWeightGuardrails } from "@/lib/scoring";
import { useScopeStore } from "@/lib/scope-store";
import { cn, formatActorRoleLabel, formatDateTimeId } from "@/lib/utils";

/**
 * Interactive Weight Config Panel with shared PartitionBar (60% K+B guardrail tick),
 * SpringNumber readouts, tactile -5%/+5% sliders, and CollapsibleDisclosure audit log.
 */
export function WeightConfigPanel() {
  const { weights, weightHistory, updateWeights, resetWeightsToDefault } =
    useScopeStore();
  const auditId = useId();

  const [dPct, setDPct] = useState(Math.round(weights.w_damage * 100));
  const [bPct, setBPct] = useState(Math.round(weights.w_safety * 100));
  const [sPct, setSPct] = useState(Math.round(weights.w_students * 100));
  const [tPct, setTPct] = useState(Math.round(weights.w_waiting * 100));
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(true);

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
        "Bobot prioritas resmi diperbarui dan seluruh urutan antrean sekolah telah dihitung ulang secara deterministik."
      );
      setTimeout(() => setFeedback(null), 5000);
    } else if (res.errors.length > 0) {
      setFeedback(null);
    }
  };

  const handleReset = async () => {
    await resetWeightsToDefault();
    setFeedback("Bobot dikembalikan ke standar awal (35% / 35% / 15% / 15%).");
    setTimeout(() => setFeedback(null), 4000);
  };

  const controls = useMemo(
    () => [
      {
        id: "k",
        label: "Kerusakan Fisik (K)",
        code: "w₁",
        min: 25,
        max: 70,
        value: dPct,
        setter: setDPct,
        hint: "Min. 25%",
        barColor: "bg-[#134e4a]",
        textColor: "text-[#134e4a]",
      },
      {
        id: "b",
        label: "Risiko Keselamatan (B)",
        code: "w₂",
        min: 25,
        max: 70,
        value: bPct,
        setter: setBPct,
        hint: "Min. 25%",
        barColor: "bg-[#9f1d22]",
        textColor: "text-[#9f1d22]",
      },
      {
        id: "d",
        label: "Siswa Terdampak (D)",
        code: "w₃",
        min: 5,
        max: 25,
        value: sPct,
        setter: setSPct,
        hint: "5%–25%",
        barColor: "bg-[#3b428a]",
        textColor: "text-[#3b428a]",
      },
      {
        id: "t",
        label: "Lama Tunggu (T)",
        code: "w₄",
        min: 5,
        max: 25,
        value: tPct,
        setter: setTPct,
        hint: "5%–25%",
        barColor: "bg-[#a16207]",
        textColor: "text-[#8f510d]",
      },
    ],
    [dPct, bPct, sPct, tPct]
  );

  const partitionSegments = useMemo<PartitionSegment[]>(
    () =>
      controls.map((c) => ({
        id: c.id,
        label: c.label,
        valuePct: c.value,
        colorClass: c.barColor,
      })),
    [controls]
  );

  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-[#e2dfd6] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efede6] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Scale className="h-4 w-4 text-[#134e4a]" />
              <h2 className="text-base font-bold text-[#1a1c19]">
                Pengaturan Bobot Prioritas &amp; Batas Kewajaran (Guardrail)
              </h2>
            </div>
            <p className="max-w-2xl text-xs leading-relaxed text-[#646964]">
              Untuk melindungi sekolah dasar kecil di wilayah 3T dari bias
              jumlah siswa, gabungan bobot Kerusakan (K) + Keselamatan (B)
              dikunci minimal 60%, sedangkan Dampak Siswa (D) dan Lama Tunggu
              (T) dibatasi 5%–25%.
            </p>
          </div>

          <button
            type="button"
            aria-expanded={showHistory}
            aria-controls={auditId}
            onClick={() => setShowHistory((v) => !v)}
            className="scope-press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#e2dfd6] bg-[#faf9f5] px-3 py-1.5 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
          >
            <History className="h-3.5 w-3.5 text-[#134e4a]" />
            Log Audit ({weightHistory.length})
            <ChevronDown
              className={cn(
                "h-3.5 w-3.5 transition-transform duration-200",
                showHistory && "rotate-180"
              )}
            />
          </button>
        </div>

        {/* Shared Interactive PartitionBar with 60% Physical + Safety Threshold */}
        <div className="mt-5">
          <PartitionBar
            segments={partitionSegments}
            thresholdPct={60}
            thresholdLabel="Min. K+B 60%"
            size="md"
            showLegend={true}
            interactiveTooltip={true}
          />
        </div>

        <form onSubmit={handleSave} className="mt-5 space-y-4">
          {/* 4 Inline + Increment Slider Cards */}
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {controls.map((item) => {
              const fillPct = Math.max(
                0,
                Math.min(
                  100,
                  ((item.value - item.min) / Math.max(1, item.max - item.min)) *
                    100
                )
              );
              return (
                <div
                  key={item.code}
                  className="flex flex-col justify-between rounded-xl border border-[#e7e4dc] bg-[#faf9f5] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#535853] ring-1 ring-[#e2dfd6]">
                          {item.code}
                        </span>
                        <span className="text-xs font-semibold text-[#1a1c19]">
                          {item.label}
                        </span>
                      </div>
                      <div className="mt-1 text-[11px] text-[#737873]">
                        Batas kewajaran: {item.hint}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "font-mono text-base font-bold",
                        item.textColor
                      )}
                    >
                      <SpringNumber value={item.value} decimals={0} suffix="%" />
                    </span>
                  </div>

                  {/* Increment Slider Row (-5% / Slider / +5%) */}
                  <div className="mt-3.5 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={item.value <= item.min}
                      onClick={() =>
                        item.setter(Math.max(item.min, item.value - 5))
                      }
                      aria-label={`Kurangi ${item.label} 5 persen`}
                      className="scope-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#cfc9bc] bg-white text-[#1a1c19] hover:bg-[#f1efe8] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>

                    <input
                      type="range"
                      aria-label={item.label}
                      min={item.min}
                      max={item.max}
                      step={5}
                      value={item.value}
                      onChange={(e) => item.setter(Number(e.target.value))}
                      style={
                        {
                          "--range-fill-pct": `${fillPct}%`,
                        } as React.CSSProperties
                      }
                      className="scope-slider w-full"
                    />

                    <button
                      type="button"
                      disabled={item.value >= item.max}
                      onClick={() =>
                        item.setter(Math.min(item.max, item.value + 5))
                      }
                      aria-label={`Tambah ${item.label} 5 persen`}
                      className="scope-press flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#cfc9bc] bg-white text-[#1a1c19] hover:bg-[#f1efe8] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between border-t border-[#efede6] pt-2 text-[11px] text-[#646964]">
                    <span>Input presisi</span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        aria-label={`Persentase ${item.label}`}
                        min={item.min}
                        max={item.max}
                        value={item.value}
                        onChange={(e) => item.setter(Number(e.target.value))}
                        className="w-14 rounded-md border border-[#cfc9bc] bg-white px-2 py-1 text-right font-mono text-xs font-semibold tabular-nums text-[#1a1c19]"
                      />
                      <span className="font-mono">%</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Guardrail Ledger Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e7e4dc] bg-[#faf9f5] px-4 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="text-[#646964]">Total Bobot (Σw):</span>
                <span
                  className={cn(
                    "font-mono font-bold",
                    totalPct === 100 ? "text-[#1b603b]" : "text-[#9f1d22]"
                  )}
                >
                  <SpringNumber value={totalPct} decimals={0} suffix="%" />
                </span>
                <span className="text-[11px] text-[#737873]">(wajib 100%)</span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#646964]">
                  Fisik + Keselamatan (w₁ + w₂):
                </span>
                <span
                  className={cn(
                    "font-mono font-bold",
                    physicalSafetyPct >= 60
                      ? "text-[#1b603b]"
                      : "text-[#9f1d22]"
                  )}
                >
                  <SpringNumber
                    value={physicalSafetyPct}
                    decimals={0}
                    suffix="%"
                  />
                </span>
                <span className="text-[11px] text-[#737873]">
                  (minimal 60%)
                </span>
              </div>
            </div>

            <span
              className={cn(
                "rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 transition-colors",
                validation.valid
                  ? "bg-[#edf7f1] text-[#1b603b] ring-[#b8dfc6]"
                  : "bg-[#fdf2f2] text-[#9f1d22] ring-[#efcaca]"
              )}
            >
              {validation.valid
                ? "Sesuai Batas Kewajaran"
                : "Melanggar Guardrail"}
            </span>
          </div>

          {!validation.valid && (
            <CivicAlert
              variant="error"
              title="Pengaturan bobot belum memenuhi batas kewajaran PRD v2.0:"
            >
              <ul className="mt-1 list-disc space-y-0.5 pl-4">
                {validation.errors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </CivicAlert>
          )}

          {feedback && <CivicAlert variant="success">{feedback}</CivicAlert>}

          <div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:items-center">
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Catat alasan kebijakan perubahan bobot (terekam permanen di riwayat audit)..."
              className="min-h-10 flex-1 rounded-lg border border-[#cfc9bc] bg-white px-3 py-2 text-xs text-[#1a1c19] placeholder:text-[#8b8f8b]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="scope-press inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#cfc9bc] bg-white px-3.5 py-2 text-xs font-semibold text-[#535853] hover:bg-[#f1efe8] hover:text-[#1a1c19]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Standar (35/35/15/15)
              </button>
              <button
                type="submit"
                disabled={!validation.valid}
                className="scope-press inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-[#134e4a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0e3b38] disabled:cursor-not-allowed disabled:bg-[#cfc9bc]"
              >
                <Save className="h-3.5 w-3.5" />
                Terapkan Bobot
              </button>
            </div>
          </div>
        </form>
      </section>

      {/* Smooth Collapsible Changelog Audit Timeline */}
      <CollapsibleDisclosure open={showHistory} id={auditId}>
        <section className="rounded-xl border border-[#e2dfd6] bg-white p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2 border-b border-[#efede6] pb-3">
            <div>
              <h3 className="text-sm font-bold text-[#1a1c19]">
                Riwayat Audit Perubahan Bobot Prioritas
              </h3>
              <p className="text-xs text-[#646964]">
                Setiap perubahan rasio w₁–w₄ dicatat terbuka untuk mencegah
                intervensi antrean secara diam-diam.
              </p>
            </div>
            <span className="font-mono text-xs tabular-nums text-[#737873]">
              {weightHistory.length} entri tercatat
            </span>
          </div>

          <ol className="relative space-y-4">
            {weightHistory.map((h, idx) => (
              <li
                key={h.id}
                className="relative grid gap-2 sm:grid-cols-[165px_minmax(0,1fr)] sm:gap-5"
              >
                <div className="font-mono text-[11px] font-medium tabular-nums text-[#737873] sm:pt-0.5 sm:text-right">
                  {formatDateTimeId(h.created_at)}
                </div>

                <div className="relative border-l-2 border-[#e2dfd6] pb-2 pl-5 last:pb-0">
                  <span
                    className={cn(
                      "absolute top-1 -left-[6px] h-2.5 w-2.5 rounded-full ring-4 ring-white",
                      idx === 0 ? "bg-[#134e4a]" : "bg-[#cfc9bc]"
                    )}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold tabular-nums text-[#1a1c19]">
                      K {Math.round(h.w_damage * 100)}% · B{" "}
                      {Math.round(h.w_safety * 100)}% · D{" "}
                      {Math.round(h.w_students * 100)}% · T{" "}
                      {Math.round(h.w_waiting * 100)}%
                    </span>
                    <span className="rounded bg-[#f1efe8] px-2 py-0.5 text-[10px] font-semibold text-[#535853]">
                      {formatActorRoleLabel(h.changed_by_role)}
                    </span>
                    {idx === 0 && (
                      <span className="rounded bg-[#eaf4f2] px-1.5 py-0.5 text-[10px] font-semibold text-[#134e4a]">
                        Aktif
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#535853]">
                    {h.reason ?? "Penyesuaian bobot prioritas."}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </CollapsibleDisclosure>
    </div>
  );
}
