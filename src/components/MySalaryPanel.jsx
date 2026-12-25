import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  FileText,
  CalendarDays,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Clock,
} from "lucide-react";
import { useAppData } from "../hooks/useAppData";
import {
  calculateStaffSalary,
  filterStaffAttendance,
  findDefaultStaffAssignment,
  formatRupiah,
  getCanonicalStaffKey,
  getPayrollCutoffRange,
} from "../utils/payrollCalculator";
import { fetchMyPayrollData } from "../services/payrollService";
import { Button } from "./ui/Button";
import { Badge } from "./ui/Badge";

function getRecentMonths(count = 12) {
  const now = new Date();
  const months = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("id-ID", {
      month: "long",
      year: "numeric",
    });
    months.push({ value, label });
  }
  return months;
}

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = dateStr.split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function MySalaryPanel({ user, onOpenPayslip }) {
  const { data } = useAppData();
  const allAttendance = data?.attendance ?? [];

  const monthOptions = useMemo(() => getRecentMonths(12), []);
  const [selectedMonth, setSelectedMonth] = useState(
    () => monthOptions[0]?.value || new Date().toISOString().slice(0, 7),
  );
  const [loading, setLoading] = useState(true);
  const [payrollData, setPayrollData] = useState({
    setting: null,
    record: null,
    source: "local",
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchMyPayrollData(user, selectedMonth)
      .then((res) => {
        if (active) setPayrollData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, selectedMonth]);

  const cutoffRange = useMemo(
    () => getPayrollCutoffRange(selectedMonth),
    [selectedMonth],
  );

  const payrollItem = useMemo(() => {
    if (!user) return null;
    const staffKey = getCanonicalStaffKey(user);
    const defaultMeta = findDefaultStaffAssignment(user);
    const setting = payrollData.setting || {};
    const record = payrollData.record || {};

    const scenarioId = record.scenario || setting.scenario || defaultMeta?.scenario || null;
    const positionSymbol = record.symbol || setting.symbol || defaultMeta?.symbol || "A";
    const jobTitle = setting.jobTitle || defaultMeta?.jobTitle || "";
    const joinDate = user.joinDate || user.join_date || "";

    const staffAtt = filterStaffAttendance(
      allAttendance,
      [user.name, staffKey, defaultMeta?.key, defaultMeta?.name],
      selectedMonth,
    );

    const calc = calculateStaffSalary({
      staffKey,
      staffName: user.name,
      staffEmail: user.email,
      jobTitle,
      scenarioId,
      positionSymbol,
      customPositionAmount: setting.customPositionAmount ?? null,
      joinDate,
      targetYearMonth: selectedMonth,
      staffAttendance: staffAtt,
      manualOvertimeHours:
        record.manualOvertimeHours !== undefined && record.manualOvertimeHours !== null
          ? Number(record.manualOvertimeHours)
          : null,
      manualLateLongHours:
        record.manualLateLongHours !== undefined && record.manualLateLongHours !== null
          ? Number(record.manualLateLongHours)
          : null,
      bonus: Number(record.bonus || 0),
      deductions: Number(record.deductions || 0),
      notes: record.notes || "",
    });

    return {
      ...calc,
      status: record.status || "Draft",
    };
  }, [user, allAttendance, payrollData, selectedMonth]);

  const isFinal =
    payrollItem?.status === "Final" ||
    payrollItem?.status === "Dibayar" ||
    payrollItem?.status === "Lunas";

  return (
    <div className="space-y-4">
      {/* Header & Month Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/8 dark:bg-white/4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <CalendarDays className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Periode Gaji Saya</span>
          </div>
          {cutoffRange && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Cutoff: {formatShortDate(cutoffRange.startDate)} –{" "}
              {formatShortDate(cutoffRange.endDate)}
            </p>
          )}
        </div>
        <select
          value={selectedMonth}
          onChange={(e) => setSelectedMonth(e.target.value)}
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
        >
          {monthOptions.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500 dark:text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Memuat rincian gaji pribadi...</span>
        </div>
      ) : !payrollItem ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          Data gaji belum tersedia untuk periode ini.
        </div>
      ) : (
        <>
          {/* Status Banner */}
          {isFinal ? (
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-800 dark:border-emerald-500/20 dark:bg-emerald-500/10 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>
                Status: <strong>{payrollItem.status}</strong> — perhitungan gaji periode ini sudah ditetapkan.
              </span>
            </div>
          ) : (
            <div className="flex items-start gap-2 rounded-xl border border-amber-200/80 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                Status: <strong>Draft (Estimasi)</strong> — rincian masih dapat berubah sampai direview &amp; difinalisasi oleh Owner.
              </span>
            </div>
          )}

          {/* Take Home Pay Highlight Card */}
          <div className="rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 p-4 text-white shadow-md dark:from-slate-800 dark:to-slate-900">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Gaji Bersih (Take Home Pay)</span>
                </p>
                <p className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight">
                  {formatRupiah(payrollItem.totalGaji)}
                </p>
                <p className="mt-1 text-[11px] text-slate-300 italic">
                  {payrollItem.totalGajiTerbilang}
                </p>
              </div>
              <Badge
                tone={isFinal ? "green" : "amber"}
                className="shrink-0 text-[10px]"
              >
                {payrollItem.status}
              </Badge>
            </div>
          </div>

          {/* Mini Attendance Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 dark:border-white/10 dark:bg-slate-800/50">
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                Hari Masuk
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {payrollItem.hariMasuk}/{payrollItem.targetHari}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200/70 bg-emerald-50/50 p-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
              <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                Tepat Waktu
              </div>
              <div className="text-sm font-bold text-emerald-700 dark:text-emerald-300">
                {payrollItem.hariTepatWaktu} hr
              </div>
            </div>
            <div className="rounded-lg border border-amber-200/70 bg-amber-50/50 p-2.5 dark:border-amber-500/20 dark:bg-amber-500/10">
              <div className="text-[10px] text-amber-700 dark:text-amber-400">
                Terlambat
              </div>
              <div className="text-sm font-bold text-amber-700 dark:text-amber-300">
                {payrollItem.hariTerlambat} hr
              </div>
            </div>
            <div className="rounded-lg border border-blue-200/70 bg-blue-50/50 p-2.5 dark:border-blue-500/20 dark:bg-blue-500/10">
              <div className="text-[10px] text-blue-700 dark:text-blue-400 flex items-center justify-center gap-1">
                <Clock className="h-3 w-3" />
                <span>Lembur</span>
              </div>
              <div className="text-sm font-bold text-blue-700 dark:text-blue-300">
                {payrollItem.isStandby24h ? "-" : `${payrollItem.jamLembur} jam`}
              </div>
            </div>
          </div>

          {/* Breakdown List */}
          <div className="rounded-xl border border-slate-200/80 bg-white divide-y divide-slate-100 text-xs dark:border-white/10 dark:bg-slate-900/40 dark:divide-white/8">
            <Row
              label="Gaji Pokok"
              sub={
                payrollItem.isStandby24h
                  ? "Gaji pokok tetap (standby 24 jam)"
                  : `${payrollItem.scenarioName} • ${payrollItem.hariMasuk} hari`
              }
              value={formatRupiah(payrollItem.gajiPokok)}
            />
            <Row
              label="Uang Makan"
              sub={`${payrollItem.hariTepatWaktu} hr tepat waktu × ${formatRupiah(payrollItem.uangMakanPerHari)}`}
              value={formatRupiah(payrollItem.uangMakan)}
            />
            <Row
              label="Uang Transport"
              sub={`${payrollItem.hariTepatWaktu} hr penuh + ${payrollItem.hariTerlambat} hr (50%)`}
              value={formatRupiah(payrollItem.uangTransport)}
            />
            <Row
              label="Uang Tertib"
              sub={
                payrollItem.isStandby24h
                  ? "Tidak berlaku (standby 24 jam)"
                  : payrollItem.isOrderlyForfeited
                    ? payrollItem.orderlyForfeitReason || "Hangus"
                    : "Disiplin tepat waktu"
              }
              value={formatRupiah(payrollItem.uangTertib)}
            />
            <Row
              label="Uang Jabatan"
              sub={payrollItem.positionTitle}
              value={formatRupiah(payrollItem.uangJabatan)}
            />
            <Row
              label="Upah Lembur"
              sub={
                payrollItem.isStandby24h
                  ? "Tidak berlaku (standby 24 jam)"
                  : `${payrollItem.jamLembur} jam × ${formatRupiah(payrollItem.rateLemburPerJam)}`
              }
              value={
                payrollItem.isStandby24h
                  ? "-"
                  : formatRupiah(payrollItem.uangLembur)
              }
            />
            {payrollItem.bonus > 0 && (
              <Row
                label="Bonus / Tambahan"
                value={`+ ${formatRupiah(payrollItem.bonus)}`}
                valueClass="text-emerald-600 dark:text-emerald-400"
              />
            )}
            {payrollItem.potonganTerlambatLama > 0 && (
              <Row
                label="Potongan Terlambat Lama"
                sub={`${payrollItem.jamTerlambatLama} jam × ${formatRupiah(payrollItem.ratePotonganTerlambatLama)}`}
                value={`- ${formatRupiah(payrollItem.potonganTerlambatLama)}`}
                valueClass="text-rose-600 dark:text-rose-400"
              />
            )}
            {payrollItem.deductions > 0 && (
              <Row
                label="Potongan Lainnya"
                value={`- ${formatRupiah(payrollItem.deductions)}`}
                valueClass="text-rose-600 dark:text-rose-400"
              />
            )}
          </div>

          {payrollItem.notes && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600 dark:border-white/10 dark:bg-white/4 dark:text-slate-300">
              <strong>Catatan:</strong> {payrollItem.notes}
            </div>
          )}

          {/* Action Button to Open Official Payslip */}
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              onClick={() => onOpenPayslip?.(payrollItem, selectedMonth)}
              className="gap-1.5 w-full sm:w-auto"
            >
              <FileText className="h-4 w-4" />
              <span>Lihat / Cetak Slip Gaji</span>
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Row({ label, sub, value, valueClass = "" }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
      <div className="min-w-0">
        <div className="font-medium text-slate-800 dark:text-slate-200">
          {label}
        </div>
        {sub && (
          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {sub}
          </div>
        )}
      </div>
      <div
        className={`shrink-0 font-semibold tabular-nums text-slate-900 dark:text-slate-100 ${valueClass}`}
      >
        {value}
      </div>
    </div>
  );
}
