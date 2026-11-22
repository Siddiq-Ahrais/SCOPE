import { NextRequest } from "next/server";
import {
  getActiveWeights,
  jsonError,
  jsonOk,
  normalizeReportRow,
} from "@/lib/api-utils";
import { evaluateReportScoring } from "@/lib/scoring";
import { getSupabaseServerClient } from "@/lib/supabase";
import { updateWeightsSchema } from "@/lib/validators";

export async function GET() {
  try {
    const supabase = getSupabaseServerClient();
    const [weights, historyRes] = await Promise.all([
      getActiveWeights(supabase),
      supabase
        .from("priority_weight_history")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(20),
    ]);

    if (historyRes.error) {
      return jsonError(
        `Gagal memuat riwayat konfigurasi bobot: ${historyRes.error.message}`,
        500
      );
    }

    return jsonOk({
      weights,
      history: (historyRes.data ?? []).map((row) => ({
        ...row,
        w_damage: Number(row.w_damage),
        w_safety: Number(row.w_safety),
        w_students: Number(row.w_students),
        w_waiting: Number(row.w_waiting),
      })),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}

export async function PUT(request: NextRequest) {
  try {
    // TODO(argon): Enforce Admin Dinas role check here.
    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return jsonError("Body JSON tidak valid.", 400);
    }

    const parsed = updateWeightsSchema.safeParse(rawBody);
    if (!parsed.success) {
      return jsonError("Konfigurasi bobot melanggar batas pengaman (weight guardrails).", 400, {
        issues: parsed.error.flatten(),
      });
    }

    const { w_damage, w_safety, w_students, w_waiting, reason, updated_by, changed_by_role } =
      parsed.data;

    const normalizedWeights = {
      w_damage: Number(w_damage.toFixed(2)),
      w_safety: Number(w_safety.toFixed(2)),
      w_students: Number(w_students.toFixed(2)),
      w_waiting: Number(w_waiting.toFixed(2)),
    };

    const supabase = getSupabaseServerClient();

    const { data: updatedWeights, error: upsertError } = await supabase
      .from("priority_weights")
      .upsert(
        {
          id: 1,
          ...normalizedWeights,
          updated_by,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (upsertError) {
      return jsonError(`Gagal menyimpan konfigurasi bobot: ${upsertError.message}`, 500);
    }

    const { data: historyEntry, error: historyError } = await supabase
      .from("priority_weight_history")
      .insert({
        weight_config_id: 1,
        ...normalizedWeights,
        changed_by_role,
        reason: reason ?? null,
      })
      .select("*")
      .single();

    if (historyError) {
      return jsonError(`Bobot diperbarui namun gagal menulis histori audit: ${historyError.message}`, 500);
    }

    // Recalculate stored priority scores across all reports deterministically
    const { data: allReports, error: reportsError } = await supabase
      .from("reports")
      .select(
        "id, status, affected_students, existing_wait_months, created_at, final_k, final_b, ai_recommended_k, ai_recommended_b, score_d, score_t, priority_score"
      );

    if (reportsError) {
      return jsonError(
        `Bobot diperbarui namun gagal memuat laporan untuk kalkulasi ulang: ${reportsError.message}`,
        500
      );
    }

    const now = new Date();
    const updatePromises = (allReports ?? []).map(async (raw) => {
      const report = normalizeReportRow(raw as Record<string, unknown>);
      const scored = evaluateReportScoring({
        status: report.status,
        affected_students: report.affected_students,
        existing_wait_months: report.existing_wait_months,
        created_at: report.created_at,
        final_k: report.final_k,
        final_b: report.final_b,
        ai_recommended_k: report.ai_recommended_k,
        ai_recommended_b: report.ai_recommended_b,
        weights: normalizedWeights,
        now,
      });

      const { error: singleErr } = await supabase
        .from("reports")
        .update({
          score_d: scored.score_d,
          score_t: scored.score_t,
          priority_score: scored.priority_score,
          is_safety_fast_track: scored.is_safety_fast_track,
        })
        .eq("id", report.id);

      if (singleErr) {
        throw new Error(singleErr.message);
      }
    });

    await Promise.all(updatePromises);

    return jsonOk({
      weights: {
        ...updatedWeights,
        w_damage: Number(updatedWeights.w_damage),
        w_safety: Number(updatedWeights.w_safety),
        w_students: Number(updatedWeights.w_students),
        w_waiting: Number(updatedWeights.w_waiting),
      },
      history_entry: {
        ...historyEntry,
        w_damage: Number(historyEntry.w_damage),
        w_safety: Number(historyEntry.w_safety),
        w_students: Number(historyEntry.w_students),
        w_waiting: Number(historyEntry.w_waiting),
      },
      recalculated_reports_count: updatePromises.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Terjadi kesalahan server.";
    return jsonError(message, 500);
  }
}
