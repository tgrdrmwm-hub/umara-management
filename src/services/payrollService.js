import { supabase } from "./supabase";
import {
  DEFAULT_STAFF_ASSIGNMENTS,
  DEFAULT_SCENARIO_ID,
  normalizeScenarioId,
  parseLateLongFromNotes,
  formatNotesWithLateLong,
  getCanonicalStaffKey,
  findDefaultStaffAssignment,
} from "../utils/payrollCalculator";

const STORAGE_SETTINGS_KEY = "umara_payroll_staff_settings_v1";
const STORAGE_RECORDS_KEY = "umara_payroll_monthly_records_v1";

/**
 * Ambil pengaturan gaji staf (skenario dan simbol jabatan) dari localStorage
 */
export function getLocalSalarySettings() {
  try {
    const raw = localStorage.getItem(STORAGE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_STAFF_ASSIGNMENTS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_STAFF_ASSIGNMENTS, ...parsed };
  } catch (err) {
    console.warn("Gagal membaca salary settings lokal:", err);
    return { ...DEFAULT_STAFF_ASSIGNMENTS };
  }
}

/**
 * Simpan pengaturan gaji staf ke localStorage
 */
export function saveLocalSalarySettings(settings) {
  try {
    localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn("Gagal menyimpan salary settings lokal:", err);
  }
}

/**
 * Ambil catatan penyesuaian gaji bulanan (jam lembur manual, bonus, potongan)
 */
export function getLocalPayrollRecords() {
  try {
    const raw = localStorage.getItem(STORAGE_RECORDS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch (err) {
    console.warn("Gagal membaca payroll records lokal:", err);
    return {};
  }
}

/**
 * Simpan catatan penyesuaian gaji bulanan
 */
export function saveLocalPayrollRecords(records) {
  try {
    localStorage.setItem(STORAGE_RECORDS_KEY, JSON.stringify(records));
  } catch (err) {
    console.warn("Gagal menyimpan payroll records lokal:", err);
  }
}

/**
 * Mengambil seluruh konfigurasi gaji staf (Supabase dengan fallback localStorage)
 */
export async function fetchSalarySettings() {
  const localSettings = getLocalSalarySettings();

  if (!supabase) return localSettings;

  try {
    const { data, error } = await supabase
      .from("staff_salary_settings")
      .select("*");

    if (error) {
      // Jika tabel belum ada di Supabase, gunakan local
      return localSettings;
    }

    if (data && data.length > 0) {
      const merged = { ...localSettings };
      data.forEach((row) => {
        const key = String(row.staff_name).toLowerCase().trim();
        merged[key] = {
          key,
          name: row.staff_name,
          dbStaffName: row.staff_name,
          jobTitle: row.job_title || merged[key]?.jobTitle || "",
          scenario: normalizeScenarioId(row.scenario) || DEFAULT_SCENARIO_ID,
          symbol: row.position_symbol || "A",
          customPositionAmount: row.custom_position_allowance,
        };
      });
      saveLocalSalarySettings(merged);
      return merged;
    }
  } catch (err) {
    console.warn("Fetch salary settings notice:", err);
  }

  return localSettings;
}

/**
 * Mencari entri pengaturan/penyesuaian gaji berdasarkan beberapa kandidat key
 * (staffKey kanonik, nama lengkap di DB, email) agar data lama tetap terbaca
 * meskipun nama tampilan staf berubah.
 */
export function resolveStaffMapEntry(map = {}, candidates = []) {
  for (const raw of candidates) {
    if (!raw) continue;
    const k = String(raw).toLowerCase().trim();
    if (k && map[k]) {
      return map[k];
    }
  }
  return null;
}

/**
 * Simpan/Update konfigurasi gaji staf untuk satu staf
 */
export async function updateStaffSalarySetting(staffKey, values) {
  const localSettings = getLocalSalarySettings();
  const aliasKeys = [staffKey, values.name, values.dbStaffName].filter(Boolean);
  const existing = resolveStaffMapEntry(localSettings, aliasKeys);
  const current = existing || { key: staffKey, name: values.name || staffKey };

  const updated = {
    ...current,
    ...values,
    key: staffKey,
  };

  localSettings[staffKey] = updated;
  // Sinkronkan juga key lama di localStorage jika sebelumnya tersimpan atas nama berbeda
  if (updated.dbStaffName) {
    const dbKey = String(updated.dbStaffName).toLowerCase().trim();
    if (dbKey && dbKey !== staffKey) {
      localSettings[dbKey] = updated;
    }
  }
  saveLocalSalarySettings(localSettings);

  if (supabase) {
    try {
      const targetStaffName = updated.dbStaffName || updated.name || staffKey;
      const payload = {
        staff_name: targetStaffName,
        job_title: updated.jobTitle || null,
        scenario: normalizeScenarioId(updated.scenario) || DEFAULT_SCENARIO_ID,
        position_symbol: updated.symbol || "A",
        custom_position_allowance: updated.customPositionAmount || null,
        updated_at: new Date().toISOString(),
      };

      await supabase
        .from("staff_salary_settings")
        .upsert(payload, { onConflict: "staff_name" });
    } catch (err) {
      console.warn("Sync to Supabase staff_salary_settings warning:", err);
    }
  }

  return updated;
}

export { parseLateLongFromNotes, formatNotesWithLateLong };

/**
 * Ambil penyesuaian gaji per bulan
 * Format key record: `${month}_${staffKey}` (contoh: '2026-10_anna')
 */
export async function fetchMonthlyPayrollRecords(month) {
  const allRecords = getLocalPayrollRecords();
  const monthRecords = {};

  Object.entries(allRecords).forEach(([k, v]) => {
    if (k.startsWith(`${month}_`)) {
      const staffKey = k.replace(`${month}_`, "");
      monthRecords[staffKey] = v;
    }
  });

  if (!supabase) return monthRecords;

  try {
    const { data, error } = await supabase
      .from("payroll_records")
      .select("*")
      .eq("month", month);

    if (!error && data && data.length > 0) {
      data.forEach((row) => {
        const staffKey = String(row.staff_name).toLowerCase().trim();
        const parsedNotes = parseLateLongFromNotes(row.notes);
        const hasCol = row.jam_terlambat_lama !== undefined && row.jam_terlambat_lama !== null;
        monthRecords[staffKey] = {
          dbStaffName: row.staff_name,
          manualOvertimeHours: row.jam_lembur,
          manualLateLongHours: hasCol ? Number(row.jam_terlambat_lama) : parsedNotes.lateLongHours,
          bonus: row.bonus,
          deductions: row.potongan,
          notes: parsedNotes.cleanNotes,
          status: row.status,
          scenario: normalizeScenarioId(row.scenario) || row.scenario,
          symbol: row.position_symbol,
        };
      });
    }
  } catch (err) {
    console.warn("Fetch monthly payroll records notice:", err);
  }

  return monthRecords;
}

/**
 * Simpan penyesuaian gaji bulanan untuk staf tertentu
 */
export async function saveMonthlyAdjustment(month, staffKey, staffName, adjustments) {
  const allRecords = getLocalPayrollRecords();
  const recordKey = `${month}_${staffKey}`;

  const existing =
    allRecords[recordKey] ||
    (staffName ? allRecords[`${month}_${String(staffName).toLowerCase().trim()}`] : null) ||
    {};
  const merged = { ...existing, ...adjustments };
  allRecords[recordKey] = merged;
  saveLocalPayrollRecords(allRecords);

  if (supabase) {
    try {
      const targetStaffName = merged.dbStaffName || staffName || staffKey;
      const cleanNotes = parseLateLongFromNotes(merged.notes).cleanNotes;
      const basePayload = {
        month,
        staff_name: targetStaffName,
        scenario: normalizeScenarioId(merged.scenario) || DEFAULT_SCENARIO_ID,
        position_symbol: merged.symbol || "A",
        jam_lembur: Number(merged.manualOvertimeHours || 0),
        bonus: Number(merged.bonus || 0),
        potongan: Number(merged.deductions || 0),
        notes: cleanNotes || null,
        status: merged.status || "Draft",
        updated_at: new Date().toISOString(),
      };

      const { error: upsertErr } = await supabase
        .from("payroll_records")
        .upsert(
          {
            ...basePayload,
            jam_terlambat_lama: Number(merged.manualLateLongHours || 0),
          },
          { onConflict: "month,staff_name" },
        );

      if (upsertErr) {
        await supabase
          .from("payroll_records")
          .upsert(
            {
              ...basePayload,
              notes: formatNotesWithLateLong(cleanNotes, merged.manualLateLongHours) || null,
            },
            { onConflict: "month,staff_name" },
          );
      }
    } catch (err) {
      console.warn("Sync to Supabase payroll_records warning:", err);
    }
  }

  return merged;
}

function normalizeSettingRow(row, fallbackKey = "") {
  if (!row) return null;
  const key = String(row.staff_name || fallbackKey).toLowerCase().trim();
  return {
    key,
    name: row.staff_name || fallbackKey,
    dbStaffName: row.staff_name || fallbackKey,
    jobTitle: row.job_title || "",
    scenario: normalizeScenarioId(row.scenario) || DEFAULT_SCENARIO_ID,
    symbol: row.position_symbol || "A",
    customPositionAmount: row.custom_position_allowance ?? null,
  };
}

function normalizeRecordRow(row) {
  if (!row) return null;
  const parsedNotes = parseLateLongFromNotes(row.notes);
  const hasCol =
    row.jam_terlambat_lama !== undefined && row.jam_terlambat_lama !== null;
  return {
    dbStaffName: row.staff_name,
    manualOvertimeHours: row.jam_lembur,
    manualLateLongHours: hasCol
      ? Number(row.jam_terlambat_lama)
      : parsedNotes.lateLongHours,
    bonus: Number(row.bonus || 0),
    deductions: Number(row.potongan || 0),
    notes: parsedNotes.cleanNotes,
    status: row.status || "Draft",
    scenario: normalizeScenarioId(row.scenario) || row.scenario,
    symbol: row.position_symbol,
  };
}

/**
 * Ambil pengaturan gaji & penyesuaian bulan tertentu HANYA untuk 1 staf (user yang sedang login).
 * Tidak mengambil atau menyimpan data gaji staf lain ke localStorage.
 */
export async function fetchMyPayrollData(user, month) {
  if (!user || !month) {
    return { setting: null, record: null, source: "none" };
  }

  const canonicalKey = getCanonicalStaffKey(user);
  const defaultMeta = findDefaultStaffAssignment(user);
  const candidates = [
    canonicalKey,
    user.name,
    defaultMeta?.key,
    defaultMeta?.name,
  ].filter(Boolean);

  const localSettings = getLocalSalarySettings();
  const localRecords = getLocalPayrollRecords();
  const localMonthRecords = {};
  Object.entries(localRecords).forEach(([k, v]) => {
    if (k.startsWith(`${month}_`)) {
      localMonthRecords[k.slice(month.length + 1)] = v;
    }
  });

  const fallbackSetting = resolveStaffMapEntry(localSettings, candidates) || (
    defaultMeta
      ? {
          key: defaultMeta.key,
          name: defaultMeta.name,
          jobTitle: defaultMeta.jobTitle,
          scenario: defaultMeta.scenario,
          symbol: defaultMeta.symbol,
          customPositionAmount: null,
        }
      : null
  );
  const fallbackRecord = resolveStaffMapEntry(localMonthRecords, candidates);

  if (!supabase) {
    return {
      setting: fallbackSetting,
      record: fallbackRecord,
      source: "local",
    };
  }

  // 1. Coba RPC aman get_my_payroll_data (terikat ke auth.uid())
  try {
    const { data: rpcData, error: rpcError } = await supabase.rpc(
      "get_my_payroll_data",
      { p_month: month },
    );

    if (!rpcError && rpcData) {
      return {
        setting: normalizeSettingRow(rpcData.setting, canonicalKey) || fallbackSetting,
        record: normalizeRecordRow(rpcData.record) || fallbackRecord,
        source: "rpc",
      };
    }
  } catch (err) {
    console.warn("get_my_payroll_data RPC fallback:", err);
  }

  // 2. Fallback query terfilter ke kandidat nama staf ini saja
  try {
    const candidateNames = Array.from(
      new Set(candidates.map((c) => String(c).trim()).filter(Boolean)),
    );

    let settingRow = null;
    let recordRow = null;

    if (candidateNames.length > 0) {
      const [{ data: sData }, { data: rData }] = await Promise.all([
        supabase
          .from("staff_salary_settings")
          .select("*")
          .in("staff_name", candidateNames)
          .limit(1),
        supabase
          .from("payroll_records")
          .select("*")
          .eq("month", month)
          .in("staff_name", candidateNames)
          .limit(1),
      ]);

      settingRow = sData?.[0] || null;
      recordRow = rData?.[0] || null;
    }

    return {
      setting: normalizeSettingRow(settingRow, canonicalKey) || fallbackSetting,
      record: normalizeRecordRow(recordRow) || fallbackRecord,
      source: settingRow || recordRow ? "supabase" : "local",
    };
  } catch (err) {
    console.warn("fetchMyPayrollData fallback notice:", err);
    return {
      setting: fallbackSetting,
      record: fallbackRecord,
      source: "local",
    };
  }
}
