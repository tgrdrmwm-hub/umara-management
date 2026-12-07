import { useState, useMemo, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Wallet,
  Calendar,
  Search,
  Printer,
  Download,
  Info,
  SlidersHorizontal,
  ChevronDown,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Award,
  Users,
  Building,
  HelpCircle,
  Pencil,
  Eye,
  Sparkles,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { useAppData } from "../hooks/useAppData";
import { useAuth } from "../hooks/useAuth";
import { useDragToScroll } from "../hooks/useDragToScroll";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { Badge } from "../components/ui/Badge";
import {
  PAYROLL_SCENARIOS,
  POSITION_SYMBOLS,
  DEFAULT_STAFF_ASSIGNMENTS,
  WORK_DAYS_PER_MONTH,
  STANDBY_FIXED_BASE_SALARY,
  formatRupiah,
  filterStaffAttendance,
  getPayrollCutoffRange,
  calculateStaffSalary,
  getCanonicalStaffKey,
  findDefaultStaffAssignment,
} from "../utils/payrollCalculator";
import { exportPayrollPdf } from "../utils/pdfExport";
import {
  fetchSalarySettings,
  updateStaffSalarySetting,
  fetchMonthlyPayrollRecords,
  saveMonthlyAdjustment,
  resolveStaffMapEntry,
} from "../services/payrollService";
import { PayslipModal } from "../components/payroll/PayslipModal";
import { AuditFormulaModal } from "../components/payroll/AuditFormulaModal";
import { AdjustPayrollModal } from "../components/payroll/AdjustPayrollModal";
import { StaffProfileModal } from "../components/StaffProfileModal";

function getInitialYearMonth() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
}

export function PayrollPage() {
  const { data } = useAppData();
  const { user: currentUser } = useAuth();
  const canEditPayroll = currentUser?.role === "owner" || currentUser?.role === "developer";

  const [selectedMonth, setSelectedMonth] = useState(getInitialYearMonth());
  const [searchTerm, setSearchTerm] = useState("");
  const [scenarioFilter, setScenarioFilter] = useState("all");

  const [staffSettings, setStaffSettings] = useState({});
  const [monthlyAdjustments, setMonthlyAdjustments] = useState({});
  const [bonusDrafts, setBonusDrafts] = useState({});
  const [loading, setLoading] = useState(true);

  // Modals state
  const [activePayslipItem, setActivePayslipItem] = useState(null);
  const [activeAuditItem, setActiveAuditItem] = useState(null);
  const [activeAdjustItem, setActiveAdjustItem] = useState(null);
  const [showFormulaGuide, setShowFormulaGuide] = useState(false);
  const [profileModalStaff, setProfileModalStaff] = useState(null);
  const tableDrag = useDragToScroll();
  const filterDrag = useDragToScroll();

  const allAttendance = data?.attendance ?? [];
  const dbUsers = data?.users ?? [];

  // Load Settings & Monthly Records
  useEffect(() => {
    let mounted = true;
    async function loadData() {
      setLoading(true);
      setBonusDrafts({});
      try {
        const [settings, monthlyRecords] = await Promise.all([
          fetchSalarySettings(),
          fetchMonthlyPayrollRecords(selectedMonth),
        ]);
        if (mounted) {
          setStaffSettings(settings);
          setMonthlyAdjustments(monthlyRecords);
        }
      } catch (err) {
        console.error("Gagal memuat data penggajian:", err);
      } finally {
        if (mounted) setLoading(false);
      }
    }
    loadData();
    return () => {
      mounted = false;
    };
  }, [selectedMonth]);

  // Bangun daftar staf unik hanya dari database users yang aktif (non-owner, non-magang)
  const staffList = useMemo(() => {
    const list = [];
    const seenIds = new Set();
    const seenEmails = new Set();
    const usedKeys = new Set();
    const defaultOrder = Object.keys(DEFAULT_STAFF_ASSIGNMENTS);

    dbUsers.forEach((u) => {
      const uName = (u.name || "").trim();
      const uKey = uName.toLowerCase();
      const uRole = (u.role || "").toLowerCase().trim();
      const uStatus = (u.status || "active").toLowerCase().trim();
      const uEmail = (u.email || "").toLowerCase().trim();

      // Skip Bu Uma (Owner), akun magang, serta user yang berstatus non-aktif
      if (
        uStatus !== "active" ||
        uRole === "owner" ||
        uRole === "magang" ||
        uKey.includes("owner") ||
        uKey.includes("umatun") ||
        uKey === "magang"
      ) {
        return;
      }

      // Deduplikasi berdasarkan ID dan email agar 1 akun hanya tampil 1 baris
      if (u.id && seenIds.has(u.id)) return;
      if (uEmail && seenEmails.has(uEmail)) return;
      if (u.id) seenIds.add(u.id);
      if (uEmail) seenEmails.add(uEmail);

      let canonicalKey = getCanonicalStaffKey(u);
      if (!canonicalKey || usedKeys.has(canonicalKey)) {
        canonicalKey = uEmail || String(u.id) || uKey;
      }
      usedKeys.add(canonicalKey);

      const defaultDef = findDefaultStaffAssignment(u);
      const displayName = uName || uEmail.split("@")[0] || "Staff";

      list.push({
        key: canonicalKey,
        name: displayName,
        email: u.email || "",
        dbUser: u,
        defaultKey: defaultDef?.key || "",
        defaultName: defaultDef?.name || "",
        defaultJobTitle:
          defaultDef?.jobTitle || (uRole === "developer" ? "Developer IT" : "Tax Staff"),
        defaultSymbol:
          defaultDef?.symbol || (uRole === "developer" ? "D" : "B"),
        defaultScenario: defaultDef?.scenario || "tahap_1",
      });
    });

    list.sort((a, b) => {
      const idxA = defaultOrder.indexOf(a.defaultKey || a.key);
      const idxB = defaultOrder.indexOf(b.defaultKey || b.key);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return a.name.localeCompare(b.name, "id");
    });

    return list;
  }, [dbUsers]);

  // Hitung Penggajian untuk seluruh staf
  const payrollCalculations = useMemo(() => {
    return staffList.map((staff) => {
      const lookupKeys = [
        staff.key,
        staff.name,
        staff.defaultKey,
        staff.defaultName,
        staff.email,
      ];
      const setting = resolveStaffMapEntry(staffSettings, lookupKeys) || {};
      const adjustment = resolveStaffMapEntry(monthlyAdjustments, lookupKeys) || {};

      const joinDate = staff.dbUser?.joinDate || setting.joinDate || "";
      const scenarioId = setting.scenario || null; // auto-detect dari joinDate jika belum dipilih manual
      const positionSymbol = setting.symbol || staff.defaultSymbol || "A";
      const jobTitle = setting.jobTitle || staff.defaultJobTitle;

      // Filter presensi untuk staf ini pada bulan terpilih (tanpa mencocokkan domain email)
      const staffAtt = filterStaffAttendance(
        allAttendance,
        [staff.name, staff.key, staff.defaultKey, staff.defaultName],
        selectedMonth,
      );

      const liveBonus =
        bonusDrafts[staff.key] !== undefined
          ? Number(bonusDrafts[staff.key]) || 0
          : adjustment.bonus || 0;

      const calculated = calculateStaffSalary({
        staffKey: staff.key,
        staffName: staff.name,
        staffEmail: staff.email,
        jobTitle,
        scenarioId,
        positionSymbol,
        customPositionAmount: setting.customPositionAmount,
        joinDate,
        targetYearMonth: selectedMonth,
        staffAttendance: staffAtt,
        manualOvertimeHours: adjustment.manualOvertimeHours !== undefined ? adjustment.manualOvertimeHours : null,
        manualLateLongHours: adjustment.manualLateLongHours !== undefined ? adjustment.manualLateLongHours : null,
        bonus: liveBonus,
        deductions: adjustment.deductions || 0,
        notes: adjustment.notes || "",
      });

      return {
        ...calculated,
        staffEmail: staff.email,
        dbUser: staff.dbUser,
        _staffMeta: staff,
      };
    });
  }, [staffList, staffSettings, monthlyAdjustments, bonusDrafts, allAttendance, selectedMonth]);

  // Filter hasil pencarian dan skenario
  const filteredPayroll = useMemo(() => {
    return payrollCalculations.filter((item) => {
      const matchSearch =
        item.staffName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.jobTitle.toLowerCase().includes(searchTerm.toLowerCase());
      const matchScenario =
        scenarioFilter === "all" || item.scenarioId === scenarioFilter;
      return matchSearch && matchScenario;
    });
  }, [payrollCalculations, searchTerm, scenarioFilter]);

  // Statistik KPI Card
  const stats = useMemo(() => {
    const totalGaji = payrollCalculations.reduce((sum, i) => sum + i.totalGaji, 0);
    const totalStaff = payrollCalculations.length;
    const totalLemburJam = payrollCalculations.reduce((sum, i) => sum + i.jamLembur, 0);
    const staffTertib = payrollCalculations.filter((i) => i.uangTertib > 0).length;
    const persenTertib = totalStaff > 0 ? Math.round((staffTertib / totalStaff) * 100) : 0;

    return {
      totalGaji,
      totalStaff,
      totalLemburJam,
      staffTertib,
      persenTertib,
    };
  }, [payrollCalculations]);

  // Helper mengambil metadata staf & pengaturan eksisting untuk simpan konsisten
  const getStaffSaveContext = (staffKey) => {
    const staff = staffList.find((s) => s.key === staffKey);
    const lookupKeys = staff
      ? [staff.key, staff.name, staff.defaultKey, staff.defaultName, staff.email]
      : [staffKey];
    const existingSetting = resolveStaffMapEntry(staffSettings, lookupKeys);
    return { staff, existingSetting };
  };

  // Ubah Skenario Gaji Staf
  const handleScenarioChange = async (staffKey, newScenario) => {
    if (!canEditPayroll) {
      return toast.error("Akses ditolak: Hanya Owner dan Developer yang dapat mengubah skenario gaji.");
    }
    try {
      const { staff, existingSetting } = getStaffSaveContext(staffKey);
      const updated = await updateStaffSalarySetting(staffKey, {
        name: staff?.name || staffKey,
        dbStaffName: existingSetting?.dbStaffName,
        jobTitle: existingSetting?.jobTitle || staff?.defaultJobTitle,
        symbol: existingSetting?.symbol || staff?.defaultSymbol || "A",
        scenario: newScenario,
      });
      setStaffSettings((prev) => ({
        ...prev,
        [staffKey]: updated,
        ...(updated.dbStaffName
          ? { [String(updated.dbStaffName).toLowerCase().trim()]: updated }
          : {}),
      }));
      toast.success(`Skenario gaji berhasil diperbarui`);
    } catch (err) {
      toast.error("Gagal memperbarui skenario gaji");
    }
  };

  // Ubah Simbol Jabatan Staf (Bu Uma tinggal milih simbol)
  const handleSymbolChange = async (staffKey, newSymbol) => {
    if (!canEditPayroll) {
      return toast.error("Akses ditolak: Hanya Owner dan Developer yang dapat mengubah simbol jabatan.");
    }
    try {
      const { staff, existingSetting } = getStaffSaveContext(staffKey);
      const updated = await updateStaffSalarySetting(staffKey, {
        name: staff?.name || staffKey,
        dbStaffName: existingSetting?.dbStaffName,
        jobTitle: existingSetting?.jobTitle || staff?.defaultJobTitle,
        scenario: existingSetting?.scenario || staff?.defaultScenario || "tahap_1",
        symbol: newSymbol,
      });
      setStaffSettings((prev) => ({
        ...prev,
        [staffKey]: updated,
        ...(updated.dbStaffName
          ? { [String(updated.dbStaffName).toLowerCase().trim()]: updated }
          : {}),
      }));
      const symInfo = POSITION_SYMBOLS[newSymbol];
      toast.success(`Simbol jabatan ${newSymbol} (${formatRupiah(symInfo?.amount || 0)}) disimpan`);
    } catch (err) {
      toast.error("Gagal memperbarui simbol jabatan");
    }
  };

  // Simpan Penyesuaian (Lembur, Bonus, Potongan)
  const handleSaveAdjustment = async (values) => {
    if (!canEditPayroll) {
      return toast.error("Akses ditolak: Hanya Owner dan Developer yang dapat mengubah penyesuaian gaji.");
    }
    if (!activeAdjustItem) return;
    try {
      const { staff } = getStaffSaveContext(activeAdjustItem.staffKey);
      const lookupKeys = staff
        ? [staff.key, staff.name, staff.defaultKey, staff.defaultName, staff.email]
        : [activeAdjustItem.staffKey, activeAdjustItem.staffName];
      const existingAdj = resolveStaffMapEntry(monthlyAdjustments, lookupKeys);

      const saved = await saveMonthlyAdjustment(
        selectedMonth,
        activeAdjustItem.staffKey,
        activeAdjustItem.staffName,
        {
          ...values,
          dbStaffName: existingAdj?.dbStaffName,
          scenario: activeAdjustItem.scenarioId,
          symbol: activeAdjustItem.positionSymbol,
        }
      );
      setMonthlyAdjustments((prev) => ({
        ...prev,
        [activeAdjustItem.staffKey]: {
          ...existingAdj,
          ...saved,
        },
        ...(saved.dbStaffName
          ? { [String(saved.dbStaffName).toLowerCase().trim()]: { ...existingAdj, ...saved } }
          : {}),
      }));
      setBonusDrafts((prev) => {
        const next = { ...prev };
        delete next[activeAdjustItem.staffKey];
        return next;
      });
      toast.success(`Penyesuaian gaji ${activeAdjustItem.staffName} berhasil disimpan`);
    } catch (err) {
      toast.error("Gagal menyimpan penyesuaian gaji");
    }
  };

  // Simpan Bonus inline langsung dari kolom tabel
  const handleBonusCommit = async (item) => {
    if (!canEditPayroll) return;
    const rawDraft = bonusDrafts[item.staffKey];
    if (rawDraft === undefined) return;

    const nextBonus = Math.max(0, Math.round(Number(rawDraft) || 0));
    const { staff } = getStaffSaveContext(item.staffKey);
    const lookupKeys = staff
      ? [staff.key, staff.name, staff.defaultKey, staff.defaultName, staff.email]
      : [item.staffKey, item.staffName];
    const existingAdj = resolveStaffMapEntry(monthlyAdjustments, lookupKeys) || {};
    const prevSavedBonus = Math.max(0, Math.round(Number(existingAdj.bonus) || 0));

    setBonusDrafts((prev) => {
      const next = { ...prev };
      delete next[item.staffKey];
      return next;
    });

    if (nextBonus === prevSavedBonus) return;

    try {
      const saved = await saveMonthlyAdjustment(
        selectedMonth,
        item.staffKey,
        item.staffName,
        {
          ...existingAdj,
          manualOvertimeHours:
            existingAdj.manualOvertimeHours !== undefined
              ? existingAdj.manualOvertimeHours
              : item.jamLembur,
          manualLateLongHours:
            existingAdj.manualLateLongHours !== undefined
              ? existingAdj.manualLateLongHours
              : item.jamTerlambatLama,
          bonus: nextBonus,
          deductions: existingAdj.deductions || 0,
          notes: existingAdj.notes || "",
          dbStaffName: existingAdj.dbStaffName,
          scenario: item.scenarioId,
          symbol: item.positionSymbol,
        },
      );
      setMonthlyAdjustments((prev) => ({
        ...prev,
        [item.staffKey]: { ...existingAdj, ...saved },
        ...(saved.dbStaffName
          ? { [String(saved.dbStaffName).toLowerCase().trim()]: { ...existingAdj, ...saved } }
          : {}),
      }));
      toast.success(`Bonus ${item.staffName} (${formatRupiah(nextBonus)}) disimpan`);
    } catch {
      toast.error(`Gagal menyimpan bonus ${item.staffName}`);
    }
  };

  // Ekspor Rekap Penggajian ke format PDF rapi (A4 Landscape)
  const handleExportPdf = () => {
    if (filteredPayroll.length === 0) {
      return toast.error("Tidak ada data gaji untuk diekspor.");
    }
    const cutoff = getPayrollCutoffRange(selectedMonth);
    const fmtDate = (d) =>
      new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
    const periodLabel = cutoff
      ? `Periode ${selectedMonth} (${fmtDate(cutoff.startDate)} – ${fmtDate(cutoff.endDate)})`
      : `Periode ${selectedMonth}`;

    const opened = exportPayrollPdf({
      selectedMonth,
      periodLabel,
      items: filteredPayroll,
    });
    if (!opened) {
      toast.error("Popup diblokir browser. Izinkan popup untuk mencetak/simpan PDF.");
      return;
    }
    toast.success("Pratinjau PDF siap — pilih 'Save as PDF' untuk menyimpan.");
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Title */}
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-blue-600 text-white shadow-xs">
                <Wallet className="h-5 w-5" />
              </div>
              <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Gaji & Penggajian Staff
              </h1>
              <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                canEditPayroll
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800"
                  : "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700"
              }`}>
                {canEditPayroll ? "Akses Edit: Owner & Developer" : "Mode Hanya Baca"}
              </span>
            </div>
          <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Kalkulasi otomatis terintegrasi presensi, 3 skenario bertahap, dan simbol jabatan Bu Uma.
          </p>
        </div>

        {/* Global Actions */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Month Selector */}
          <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-1.5 shadow-2xs">
            <Calendar className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span className="text-xs font-semibold text-slate-500">Periode:</span>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="text-xs font-bold text-slate-800 dark:text-slate-100 bg-transparent outline-none cursor-pointer"
            />
            {(() => {
              const range = getPayrollCutoffRange(selectedMonth);
              if (!range) return null;
              const fmt = (d) =>
                new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                });
              return (
                <span className="text-[11px] font-medium text-slate-400 border-l border-slate-200 dark:border-white/10 pl-2">
                  {fmt(range.startDate)} – {fmt(range.endDate)}
                </span>
              );
            })()}
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFormulaGuide(true)}
            className="gap-1.5 text-xs font-semibold"
          >
            <HelpCircle className="h-4 w-4 text-slate-500" />
            <span>Panduan Rumus</span>
          </Button>

          <Button
            size="sm"
            onClick={handleExportPdf}
            className="gap-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs"
          >
            <Printer className="h-4 w-4" />
            <span>Ekspor PDF</span>
          </Button>
        </div>
      </motion.div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Pengeluaran Gaji */}
        <Card className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Penggajian Bulan Ini
            </span>
            <div className="h-8 w-8 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {formatRupiah(stats.totalGaji)}
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Estimasi total take home pay seluruh staf
          </div>
        </Card>

        {/* Total Staf Aktif */}
        <Card className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Staff Dalam Rekap
            </span>
            <div className="h-8 w-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {stats.totalStaff} Orang
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Mencakup konsultan, assistant & support
          </div>
        </Card>

        {/* Tingkat Disiplin (Uang Tertib) */}
        <Card className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Staff Bebas Keterlambatan
            </span>
            <div className="h-8 w-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Award className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 flex items-baseline gap-1.5">
            <span>{stats.staffTertib} Staf</span>
            <span className="text-xs font-medium text-slate-400">({stats.persenTertib}%)</span>
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Menerima Uang Tertib Rp 260.000 penuh
          </div>
        </Card>

        {/* Akumulasi Lembur */}
        <Card className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Total Lembur Terakumulasi
            </span>
            <div className="h-8 w-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-2 text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {stats.totalLemburJam} Jam
          </div>
          <div className="mt-1 text-[11px] text-slate-400">
            Formula ketenagakerjaan: 1/173 x Upah
          </div>
        </Card>
      </div>

      {/* Filter & Controls Bar */}
      <Card className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          {/* Search Bar */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Cari nama staff atau jabatan..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="h-9 w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-9 pr-3 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-slate-400 focus:bg-white dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-100 dark:focus:bg-slate-800"
            />
          </div>

          {/* Skenario Filter Buttons */}
          <div
            {...filterDrag.containerProps}
            className={`flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 ${filterDrag.dragClassName}`}
          >
            <span className="text-xs font-semibold text-slate-400 shrink-0 mr-1">
              Filter Skenario:
            </span>
            {[
              { id: "all", label: "Semua" },
              ...Object.values(PAYROLL_SCENARIOS).map((sc) => ({
                id: sc.id,
                label: sc.filterLabel || sc.name,
              })),
            ].map((sc) => (
              <button
                key={sc.id}
                onClick={() => setScenarioFilter(sc.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition border ${
                  scenarioFilter === sc.id
                    ? "border-blue-600 bg-blue-50 text-blue-900 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-100 font-bold"
                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-white/10 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {sc.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {/* Main Payroll Table */}
      <Card className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white dark:bg-slate-900 shadow-2xs overflow-hidden">
        {tableDrag.hasOverflow && (
          <div className="px-4 py-2 border-b border-slate-100 dark:border-white/8 bg-slate-50/70 dark:bg-slate-800/40 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>Tahan klik kiri mouse &amp; geser tabel ke kanan/kiri untuk melihat seluruh kolom.</span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => tableDrag.scrollByDirection("left")}
                disabled={!tableDrag.canScrollLeft}
                className="px-2 py-1 rounded border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:pointer-events-none transition flex items-center gap-0.5 cursor-pointer"
                title="Geser ke Kiri"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Kiri</span>
              </button>
              <button
                type="button"
                onClick={() => tableDrag.scrollByDirection("right")}
                disabled={!tableDrag.canScrollRight}
                className="px-2 py-1 rounded border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-35 disabled:pointer-events-none transition flex items-center gap-0.5 cursor-pointer"
                title="Geser ke Kanan"
              >
                <span>Kanan</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
        <div
          {...tableDrag.containerProps}
          className={`overflow-x-auto relative ${tableDrag.dragClassName}`}
        >
          <table className="w-full text-left text-xs border-collapse min-w-[1180px]">
            {/* Table Header */}
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/80 dark:border-white/10 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 font-semibold">
                <th className="py-3 px-3.5 w-12 text-center">No</th>
                <th className="py-3 px-4 min-w-[180px]">Staff & Jabatan</th>
                <th className="py-3 px-3 min-w-[140px]">Skenario Gaji</th>
                <th className="py-3 px-3 min-w-[130px]">Simbol Jabatan</th>
                <th className="py-2.5 px-3 text-center min-w-[125px]">
                  <div>Presensi Bulan Ini</div>
                  <div className="text-[10px] font-normal text-slate-400 dark:text-slate-400">
                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">H</span>: Hadir • <span className="text-rose-600 dark:text-rose-400 font-semibold">T</span>: Telat • <span className="text-sky-600 dark:text-sky-400 font-semibold">I</span>: Izin
                  </div>
                </th>
                <th className="py-3 px-3 text-right">Gaji Pokok</th>
                <th className="py-3 px-3 text-right">Uang Makan</th>
                <th className="py-3 px-3 text-right">Transport</th>
                <th className="py-3 px-3 text-center min-w-[95px]">Uang Tertib</th>
                <th className="py-3 px-3 text-right">Lembur</th>
                <th className="py-3 px-3 text-right min-w-[145px]">Bonus</th>
                <th className="py-3 px-4 text-right min-w-[120px]">Take Home Pay</th>
                <th className="py-3 px-4 text-center min-w-[120px]">Aksi</th>
              </tr>
            </thead>

            {/* Table Body */}
            <tbody className="divide-y divide-slate-100 dark:divide-white/5">
              {filteredPayroll.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-slate-400">
                    Tidak ada data staff yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                filteredPayroll.map((item, idx) => {
                  const symInfo = POSITION_SYMBOLS[item.positionSymbol] || POSITION_SYMBOLS["-"];

                  return (
                    <tr
                      key={item.staffKey}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* No */}
                      <td className="py-3.5 px-3.5 text-center text-slate-400 font-mono">
                        {idx + 1}
                      </td>

                      {/* Staff & Jabatan */}
                      <td className="py-3.5 px-4">
                        <button
                          type="button"
                          onClick={() => setProfileModalStaff(item.dbUser || { id: item.staffKey, name: item.staffName, role: "staff", joinDate: item.joinDate })}
                          className="font-bold text-slate-900 dark:text-slate-100 text-sm hover:text-blue-600 transition text-left cursor-pointer flex items-center gap-1.5"
                          title="Klik untuk membuka / mengedit profil staf ini"
                        >
                          <span>{item.staffName}</span>
                          <Pencil className="h-3 w-3 text-slate-400 opacity-60" />
                        </button>
                        <div className="text-[11px] text-slate-500 font-medium flex items-center gap-1.5 flex-wrap">
                          <span>{item.jobTitle}</span>
                          {item.isStandby24h && (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800"
                              title="Pekerjaan 24 jam standby: bebas potongan keterlambatan (hanya potong makan & transport), lembur (-)"
                            >
                              24 Jam Standby
                            </span>
                          )}
                        </div>
                        {/* Status Tanggal Bergabung & Masa Kerja */}
                        <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                          {item.tenure?.hasJoined ? (
                            <button
                              type="button"
                              onClick={() => setProfileModalStaff(item.dbUser || { id: item.staffKey, name: item.staffName, role: "staff", joinDate: item.joinDate })}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 hover:bg-slate-200 cursor-pointer transition border border-slate-200 dark:border-white/10"
                              title={`Bergabung: ${item.tenure.formattedJoinDate}`}
                            >
                              <Calendar className="h-3 w-3 text-blue-500" />
                              <span>{item.tenure.formattedJoinDate} ({item.tenure.tenureText})</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setProfileModalStaff(item.dbUser || { id: item.staffKey, name: item.staffName, role: "staff" })}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 hover:bg-amber-100 transition border border-amber-200 dark:border-amber-900 cursor-pointer"
                              title="Klik untuk mengisi tanggal bergabung di profil staf"
                            >
                              <AlertTriangle className="h-3 w-3 text-amber-500" />
                              <span>Set Tgl Gabung</span>
                            </button>
                          )}
                        </div>
                      </td>

                      {/* Skenario Dropdown */}
                      <td className="py-3.5 px-3">
                        <select
                          value={item.scenarioId}
                          disabled={!canEditPayroll}
                          onChange={(e) => handleScenarioChange(item.staffKey, e.target.value)}
                          className={`w-full text-xs font-semibold py-1 px-2 rounded-lg border border-slate-200 bg-white text-slate-800 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100 outline-none ${
                            canEditPayroll
                              ? "cursor-pointer hover:border-slate-400 focus:border-blue-500"
                              : "cursor-not-allowed opacity-80 bg-slate-50 dark:bg-slate-800/50"
                          }`}
                          title={!canEditPayroll ? "Hanya Owner dan Developer yang dapat mengubah skenario gaji" : undefined}
                        >
                          {Object.values(PAYROLL_SCENARIOS).map((sc) => (
                            <option key={sc.id} value={sc.id}>
                              {sc.optionLabel || sc.name}
                            </option>
                          ))}
                        </select>
                        {item.autoScenario?.badgeText && (
                          <div className="text-[10px] text-blue-600 dark:text-blue-400 mt-0.5 font-medium flex items-center gap-1">
                            <Sparkles className="h-2.5 w-2.5" />
                            <span>{item.autoScenario.badgeText}</span>
                          </div>
                        )}
                      </td>

                      {/* Simbol Jabatan (Bu Uma tinggal milih simbol) */}
                      <td className="py-3.5 px-3">
                        {item.isStandby24h ? (
                          <div title="Khusus Tegar Darmawan: tanpa uang jabatan">
                            <span className="inline-block px-2 py-0.5 rounded text-[11px] font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-white/10">
                              -
                            </span>
                            <span className="text-[10px] text-slate-400 block mt-0.5 font-medium">
                              Tanpa uang jabatan
                            </span>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-1.5">
                              <select
                                value={item.positionSymbol}
                                disabled={!canEditPayroll}
                                onChange={(e) => handleSymbolChange(item.staffKey, e.target.value)}
                                className={`text-xs font-black py-1 px-2 rounded-lg border border-slate-200 bg-white text-slate-900 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100 outline-none ${
                                  canEditPayroll
                                    ? "cursor-pointer hover:border-slate-400 focus:border-blue-500"
                                    : "cursor-not-allowed opacity-80 bg-slate-50 dark:bg-slate-800/50"
                                }`}
                                title={!canEditPayroll ? "Hanya Owner dan Developer yang dapat mengubah simbol jabatan" : undefined}
                              >
                                <option value="A">Simbol A (250rb)</option>
                                <option value="B">Simbol B (400rb)</option>
                                <option value="C">Simbol C (550rb)</option>
                                <option value="D">Simbol D (800rb)</option>
                                <option value="-">Tanpa Jabatan (0)</option>
                              </select>
                            </div>
                            <span className="text-[10px] text-slate-400 block mt-0.5 font-medium">
                              +{formatRupiah(item.uangJabatan)}
                            </span>
                          </>
                        )}
                      </td>

                      {/* Presensi Bulan Ini */}
                      <td className="py-3.5 px-3 text-center">
                        <div className="inline-flex items-center gap-1.5 font-mono text-xs">
                          <span
                            className="text-emerald-700 dark:text-emerald-400 font-bold"
                            title={`Hadir / Total Masuk (${item.hariTepatWaktu} tepat waktu)`}
                          >
                            {item.hariMasuk}H
                          </span>
                          <span className="text-slate-300">/</span>
                          <span
                            className={`font-bold ${item.hariTerlambat > 0 ? "text-rose-600 dark:text-rose-400" : "text-slate-400"}`}
                            title={
                              item.hariTerlambat > 0
                                ? `Terlambat ${item.hariTerlambat} kali`
                                : "Tidak pernah terlambat"
                            }
                          >
                            {item.hariTerlambat}T
                          </span>
                          <span className="text-slate-300">/</span>
                          <span
                            className={`font-bold ${item.hariIzin > 0 ? "text-sky-600 dark:text-sky-400" : "text-slate-400"}`}
                            title={
                              item.hariIzin > 0
                                ? `Izin ${item.hariIzin} hari`
                                : "Tidak ada izin"
                            }
                          >
                            {item.hariIzin}I
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400">
                          {item.hariMasuk >= 26 ? "Penuh 26 hr" : `${item.hariMasuk}/26 hari`}
                        </div>
                      </td>

                      {/* Gaji Pokok */}
                      <td className="py-3.5 px-3 text-right">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatRupiah(item.gajiPokok)}
                        </div>
                        {item.isStandby24h ? (
                          <div className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">
                            Tetap (non-harian)
                          </div>
                        ) : item.hariMasuk < 26 && (
                          <div className="text-[10px] text-amber-600 dark:text-amber-400 font-mono">
                            {item.hariMasuk}x {formatRupiah(item.dailyRate)}
                          </div>
                        )}
                      </td>

                      {/* Uang Makan */}
                      <td className="py-3.5 px-3 text-right">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatRupiah(item.uangMakan)}
                        </div>
                        {item.hariTerlambat > 0 && (
                          <div className="text-[10px] text-rose-500 font-mono" title="Hangus saat telat">
                            -{formatRupiah(item.uangMakanHangus)}
                          </div>
                        )}
                      </td>

                      {/* Transport */}
                      <td className="py-3.5 px-3 text-right">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {formatRupiah(item.uangTransport)}
                        </div>
                        {item.hariTerlambat > 0 && (
                          <div className="text-[10px] text-amber-500 font-mono" title="Potong 50% saat telat">
                            -{formatRupiah(item.uangTransportDipotong)}
                          </div>
                        )}
                      </td>

                      {/* Uang Tertib */}
                      <td className="py-3.5 px-3 text-center">
                        {item.isStandby24h ? (
                          <span
                            className="inline-block px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-white/10"
                            title="Khusus Tegar Darmawan: tanpa uang tertib"
                          >
                            -
                          </span>
                        ) : item.isOrderlyForfeited ? (
                          <span
                            className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border border-rose-200 dark:border-rose-900"
                            title={item.orderlyForfeitReason || "Hangus karena terlambat >= 1 kali"}
                          >
                            Rp 0 (Hangus)
                          </span>
                        ) : item.uangTertib > 0 ? (
                          <span
                            className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900"
                            title="Tertib tanpa keterlambatan"
                          >
                            Rp 260.000
                          </span>
                        ) : (
                          <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200 dark:border-white/10">
                            Rp 0
                          </span>
                        )}
                      </td>

                      {/* Lembur */}
                      <td className="py-3.5 px-3 text-right">
                        {item.isStandby24h ? (
                          <div title="Khusus pekerjaan 24 jam standby: tidak ada uang lembur">
                            <div className="font-semibold text-slate-500 dark:text-slate-400">-</div>
                            <div className="text-[10px] text-slate-400">24j standby</div>
                          </div>
                        ) : (
                          <>
                            <div className="font-semibold text-slate-800 dark:text-slate-200">
                              {formatRupiah(item.uangLembur)}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {item.jamLembur} jam
                            </div>
                          </>
                        )}
                      </td>

                      {/* Bonus */}
                      <td className="py-3.5 px-3 text-right">
                        {canEditPayroll ? (
                          <div className="no-drag inline-flex flex-col items-end">
                            <div className="flex items-center rounded-lg border border-slate-200 bg-white px-2 py-1 focus-within:border-emerald-500 focus-within:ring-1 focus-within:ring-emerald-500/30 dark:border-white/10 dark:bg-slate-800 transition">
                              <span className="text-[11px] font-semibold text-slate-400 mr-1 select-none">
                                Rp
                              </span>
                              <input
                                type="text"
                                inputMode="numeric"
                                value={
                                  bonusDrafts[item.staffKey] !== undefined
                                    ? bonusDrafts[item.staffKey]
                                    : item.bonus > 0
                                      ? String(item.bonus)
                                      : ""
                                }
                                onChange={(e) => {
                                  const digitsOnly = e.target.value.replace(/[^\d]/g, "");
                                  setBonusDrafts((prev) => ({
                                    ...prev,
                                    [item.staffKey]: digitsOnly,
                                  }));
                                }}
                                onBlur={() => handleBonusCommit(item)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter") {
                                    e.currentTarget.blur();
                                  }
                                }}
                                placeholder="0"
                                aria-label={`Bonus untuk ${item.staffName}`}
                                title="Masukkan nominal tambahan bonus — otomatis menambah Take Home Pay"
                                className="w-24 bg-transparent text-right text-xs font-semibold text-slate-900 dark:text-slate-100 outline-none placeholder:text-slate-400 tabular-nums"
                              />
                            </div>
                            {item.bonus > 0 && (
                              <div className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                                +{formatRupiah(item.bonus)}
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="font-semibold text-slate-800 dark:text-slate-200">
                            {item.bonus > 0 ? `+${formatRupiah(item.bonus)}` : "-"}
                          </div>
                        )}
                      </td>

                      {/* Total Take Home Pay */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="font-black text-sm text-emerald-600 dark:text-emerald-400">
                          {formatRupiah(item.totalGaji)}
                        </div>
                        {(item.bonus > 0 || item.deductions > 0 || (item.potonganTerlambatLama || 0) > 0) && (
                          <div className="text-[10px] text-slate-400">
                            {item.bonus > 0 && `+${formatRupiah(item.bonus)} `}
                            {(item.potonganTerlambatLama || 0) > 0 && (
                              <span className="text-rose-500">
                                -{formatRupiah(item.potonganTerlambatLama)} ({item.jamTerlambatLama}j telat lama){" "}
                              </span>
                            )}
                            {item.deductions > 0 && `-${formatRupiah(item.deductions)}`}
                          </div>
                        )}
                      </td>

                      {/* Aksi */}
                      <td className="py-3.5 px-4 text-center">
                        <div className="inline-flex items-center gap-1">
                          {/* Cetak Slip */}
                          <button
                            type="button"
                            onClick={() => setActivePayslipItem(item)}
                            title="Lihat / Cetak Slip Gaji"
                            className="p-1.5 rounded-lg text-slate-600 hover:text-blue-600 hover:bg-blue-50 dark:text-slate-300 dark:hover:bg-slate-800 transition"
                          >
                            <Printer className="h-4 w-4" />
                          </button>

                          {/* Audit Rumus */}
                          <button
                            type="button"
                            onClick={() => setActiveAuditItem(item)}
                            title="Audit Transparansi Rumus"
                            className="p-1.5 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 dark:text-slate-300 dark:hover:bg-slate-800 transition"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {/* Edit Penyesuaian (Hanya Owner & Developer) */}
                          {canEditPayroll && (
                            <button
                              type="button"
                              onClick={() => setActiveAdjustItem(item)}
                              title="Edit Jam Lembur & Bonus"
                              className="p-1.5 rounded-lg text-slate-600 hover:text-amber-600 hover:bg-amber-50 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Modal Cetak Slip Gaji */}
      <PayslipModal
        isOpen={Boolean(activePayslipItem)}
        onClose={() => setActivePayslipItem(null)}
        payrollItem={activePayslipItem}
        monthStr={selectedMonth}
      />

      {/* Modal Audit Rumus */}
      <AuditFormulaModal
        isOpen={Boolean(activeAuditItem)}
        onClose={() => setActiveAuditItem(null)}
        payrollItem={activeAuditItem}
        monthStr={selectedMonth}
      />

      {/* Modal Penyesuaian Gaji */}
      <AdjustPayrollModal
        isOpen={Boolean(activeAdjustItem)}
        onClose={() => setActiveAdjustItem(null)}
        payrollItem={activeAdjustItem}
        monthStr={selectedMonth}
        onSave={handleSaveAdjustment}
      />

      {/* Modal Panduan Rumus & Skenario */}
      {showFormulaGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 dark:bg-slate-900 dark:border-white/10 overflow-hidden my-auto max-h-[90vh] flex flex-col text-xs">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 dark:border-white/10 bg-slate-50 dark:bg-slate-800/50">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-blue-500" />
                Panduan Skenario & Rumus Penggajian Umara
              </h3>
              <button
                onClick={() => setShowFormulaGuide(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                ✕
              </button>
            </div>
            <div className="overflow-y-auto p-6 space-y-4 text-slate-700 dark:text-slate-300">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-900">
                <h4 className="font-bold text-blue-900 dark:text-blue-300 mb-1">
                  1. Skenario Tahap Pertama (2.5jt) + Opsi 2.25jt &amp; 2jt
                </h4>
                <p>
                  • Gaji Pokok: <strong>Rp 2.500.000</strong> (Rp 96.154/hr), <strong>Rp 2.250.000</strong> (Rp 86.538/hr), atau <strong>Rp 2.000.000</strong> (Rp 76.923/hr).
                  <br />
                  • Uang Makan: Rp 25.000 x 26 hari (<strong>jika terlambat: uang makan hangus per hari</strong>).
                  <br />
                  • Uang Transport: Rp 15.000 x 26 hari (<strong>jika terlambat: dipotong 50% = Rp 7.500/hari</strong>).
                  <br />
                  • Uang Tertib: Rp 260.000 (<strong>jika terlambat 1x saja: uang tertib HANGUS jadi Rp 0</strong>).
                  <br />
                  • Uang Lembur: 1/173 x (Gaji Pokok + Total Tunjangan Tetap) per jam; Potongan Terlambat Lama: Rp 10.000/jam.
                </p>
              </div>

              <div className="p-3 bg-indigo-50 dark:bg-indigo-950/40 rounded-xl border border-indigo-200 dark:border-indigo-900">
                <h4 className="font-bold text-indigo-900 dark:text-indigo-300 mb-1">
                  2. Skenario Tahap Kedua (1.5jt) + Opsi 1.75jt
                </h4>
                <p>
                  • Gaji Pokok: <strong>Rp 1.750.000</strong> (Rp 67.308/hr) atau <strong>Rp 1.500.000</strong> (Rp 57.690/hr).
                  <br />
                  • Uang Makan: Rp 20.000 x 26 hari (jika terlambat: uang makan hangus per hari).
                  <br />
                  • Uang Transport: Rp 10.000 x 26 hari (jika terlambat: dipotong 50% = Rp 5.000/hari).
                  <br />
                  • Uang Tertib: Rp 260.000 (jika terlambat 1x saja: uang tertib HANGUS).
                  <br />
                  • Uang Lembur: 1/173 x (Gaji Pokok + Total Tunjangan Tetap) per jam; Potongan Terlambat Lama: Rp 10.000/jam.
                </p>
              </div>

              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200 dark:border-amber-900">
                <h4 className="font-bold text-amber-900 dark:text-amber-300 mb-1">
                  3. Skenario Training (1.0jt) + Opsi 1.25jt &amp; 700rb
                </h4>
                <p>
                  • Gaji Pokok: <strong>Rp 1.250.000</strong> (Rp 48.077/hr), <strong>Rp 1.000.000</strong> (Rp 38.462/hr), atau <strong>Rp 700.000</strong> (Rp 26.923/hr).
                  <br />
                  • Uang Makan: Rp 15.000 x 26 hari (jika terlambat: uang makan hangus per hari).
                  <br />
                  • Uang Transport: Rp 7.500 x 26 hari (jika terlambat: dipotong 50% = Rp 3.750/hari).
                  <br />
                  • Uang Tertib: Rp 260.000 (jika terlambat 1x saja: uang tertib HANGUS).
                  <br />
                  • Uang Lembur: 1/173 x (Gaji Pokok + Total Tunjangan Tetap) per jam; Potongan Terlambat Lama: Rp 10.000/jam.
                </p>
              </div>

              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-900">
                <h4 className="font-bold text-emerald-900 dark:text-emerald-300 mb-1">
                  Aturan Penentuan Skenario Berdasarkan Tanggal Bergabung
                </h4>
                <p>
                  • <strong>Masa Kerja &lt; 3 Bulan:</strong> Otomatis masuk <strong>Skenario Training</strong> (Gaji Pokok Rp 1.000.000).
                  <br />
                  • <strong>Masa Kerja 3 s/d 6 Bulan:</strong> Otomatis masuk <strong>Skenario Tahap Kedua</strong> (Gaji Pokok Rp 1.500.000).
                  <br />
                  • <strong>Masa Kerja &ge; 6 Bulan:</strong> Otomatis masuk <strong>Skenario Tahap Pertama</strong> (Gaji Pokok Rp 2.500.000).
                  <br />
                  <span className="italic text-slate-500">
                    *Catatan: Bu Uma tetap memiliki hak penuh untuk memilih atau mengubah skenario secara manual di tabel kapan saja (termasuk opsi 2.25jt, 2jt, 1.75jt, 1.25jt, dan 700rb).
                  </span>
                </p>
              </div>

              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-white/10">
                <h4 className="font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Simbol Uang Jabatan (Pilihan Bu Uma)
                </h4>
                <p>
                  • <strong>Simbol A</strong> (Staff Admin / Administrative Assistant): Rp 250.000
                  <br />
                  • <strong>Simbol B</strong> (Tax Assistant / Tax Junior): Rp 400.000
                  <br />
                  • <strong>Simbol C</strong> (Tax Associate / Junior Consultant / HRD): Rp 550.000
                  <br />
                  • <strong>Simbol D</strong> (Tax Senior / Senior Consultant): Rp 800.000
                </p>
              </div>

              <div className="p-3 bg-indigo-50/80 dark:bg-indigo-950/30 rounded-xl border border-indigo-200 dark:border-indigo-800/60">
                <h4 className="font-bold text-indigo-900 dark:text-indigo-300 mb-1">
                  Aturan Khusus Pekerjaan 24 Jam Standby (Tegar Darmawan)
                </h4>
                <p>
                  • Gaji Pokok ditetapkan tetap sebesar <strong>{formatRupiah(STANDBY_FIXED_BASE_SALARY)}</strong> per bulan tanpa hitungan prorata harian.
                  <br />
                  • Tanpa Uang Jabatan &amp; tanpa Uang Tertib (Rp 0 / ditampilkan <strong>-</strong>).
                  <br />
                  • Tidak ada potongan keterlambatan datang (Potongan Terlambat Lama Rp 0).
                  <br />
                  • Saat terlambat, <strong>hanya berlaku potongan tunjangan makan &amp; transport</strong> sesuai skenario.
                  <br />
                  • Kolom Uang Lembur ditampilkan sebagai <strong>-</strong> (tidak dihitung) karena sifat pekerjaan 24 jam standby.
                </p>
              </div>
            </div>
            <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800 border-t border-slate-200 dark:border-white/10 flex justify-end">
              <Button size="sm" onClick={() => setShowFormulaGuide(false)}>
                Mengerti
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Edit Profil & Tanggal Bergabung Staf (Hanya Owner & Developer) */}
      <StaffProfileModal
        user={profileModalStaff}
        isOpen={Boolean(profileModalStaff)}
        onClose={() => setProfileModalStaff(null)}
        canEdit={canEditPayroll}
      />
    </div>
  );
}
