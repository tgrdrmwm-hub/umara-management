/**
 * Payroll Calculation Engine for UMARA TAX CONSULTANT
 * Menghitung gaji, tunjangan, dan lembur berdasarkan presensi & skenario
 */

export const WORK_DAYS_PER_MONTH = 26;
export const LATE_LONG_PENALTY_PER_HOUR = 10000;
export const STANDBY_FIXED_BASE_SALARY = 1000000;

// Alias nama staf yang merujuk ke orang yang sama (key lowercase -> nama kanonik tampilan)
const STAFF_CANONICAL_DISPLAY_ALIASES = {
  mario: "Tomie Mario",
  "tomie mario": "Tomie Mario",
};

/**
 * Mengembalikan nama kanonik tampilan untuk alias staf yang sudah dipetakan
 * (contoh: "Mario" / "mario" -> "Tomie Mario").
 */
export function getCanonicalAttendanceName(name = "") {
  const raw = String(name || "").trim();
  if (!raw) return "";
  const lower = raw.toLowerCase().replace(/\s+/g, " ");
  return STAFF_CANONICAL_DISPLAY_ALIASES[lower] || raw;
}

function normalizeAliasKey(name = "") {
  return getCanonicalAttendanceName(name).toLowerCase().replace(/\s+/g, " ").trim();
}

export function parseLateLongFromNotes(rawNotes = "") {
  const text = String(rawNotes || "");
  const match = /\[TELAT_LAMA:(\d+(?:\.\d+)?)\]/i.exec(text);
  const cleanNotes = text.replace(/\s*\[TELAT_LAMA:\d+(?:\.\d+)?\]\s*/gi, " ").trim();
  return {
    cleanNotes,
    lateLongHours: match ? Number(match[1]) : undefined,
  };
}

export function formatNotesWithLateLong(cleanNotes = "", lateLongHours = null) {
  const stripped = parseLateLongFromNotes(cleanNotes).cleanNotes;
  if (lateLongHours === null || lateLongHours === undefined) return stripped;
  const tag = `[TELAT_LAMA:${Number(lateLongHours) || 0}]`;
  return stripped ? `${stripped} ${tag}` : tag;
}

// Skenario Penggajian
// Aturan tarif tunjangan per hari:
// - >= Rp 2.000.000 (Tahap 1 2.5jt, 2.25jt, 2jt): Makan Rp 25.000/hr, Transport Rp 15.000/hr
// - Rp 1.500.000 - Rp 1.750.000 (1.75jt, Tahap 2 1.5jt): Makan Rp 20.000/hr, Transport Rp 10.000/hr
// - <= Rp 1.250.000 (1.25jt, Training 1.0jt, 700rb): Makan Rp 15.000/hr, Transport Rp 7.500/hr
export const PAYROLL_SCENARIOS = {
  tahap_1: {
    id: "tahap_1",
    name: "Tahap Pertama",
    optionLabel: "Tahap 1 (2.5jt)",
    filterLabel: "Tahap 1 (2.5jt)",
    baseSalary: 2500000,
    dailyRate: 96154, // Rp 2.500.000 / 26 = 96.153,8 => 96.154
    mealRate: 25000, // x 26 = 650.000 (hangus jika terlambat per hari)
    transportRate: 15000, // x 26 = 390.000 (potong 50% jika terlambat = 7.500)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "emerald",
  },
  tahap_2_250: {
    id: "tahap_2_250",
    name: "Tahap 2.25jt",
    optionLabel: "Tahap 2.25jt",
    filterLabel: "2.25jt",
    baseSalary: 2250000,
    dailyRate: 86538, // Rp 2.250.000 / 26 = 86.538,5 => 86.538
    mealRate: 25000, // x 26 = 650.000 (hangus jika terlambat per hari)
    transportRate: 15000, // x 26 = 390.000 (potong 50% jika terlambat = 7.500)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "emerald",
  },
  tahap_2_000: {
    id: "tahap_2_000",
    name: "Tahap 2jt",
    optionLabel: "Tahap 2jt",
    filterLabel: "2jt",
    baseSalary: 2000000,
    dailyRate: 76923, // Rp 2.000.000 / 26 = 76.923,1 => 76.923
    mealRate: 25000, // x 26 = 650.000 (hangus jika terlambat per hari)
    transportRate: 15000, // x 26 = 390.000 (potong 50% jika terlambat = 7.500)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "teal",
  },
  tahap_1_750: {
    id: "tahap_1_750",
    name: "Tahap 1.75jt",
    optionLabel: "Tahap 1.75jt",
    filterLabel: "1.75jt",
    baseSalary: 1750000,
    dailyRate: 67308, // Rp 1.750.000 / 26 = 67.307,7 => 67.308
    mealRate: 20000, // x 26 = 520.000 (hangus jika terlambat per hari)
    transportRate: 10000, // x 26 = 260.000 (potong 50% jika terlambat = 5.000)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "sky",
  },
  tahap_2: {
    id: "tahap_2",
    name: "Tahap Kedua",
    optionLabel: "Tahap 2 (1.5jt)",
    filterLabel: "Tahap 2 (1.5jt)",
    baseSalary: 1500000,
    dailyRate: 57690, // Rp 1.500.000 / 26 = 57.692,3 => 57.690
    mealRate: 20000, // x 26 = 520.000 (hangus jika terlambat per hari)
    transportRate: 10000, // x 26 = 260.000 (potong 50% jika terlambat = 5.000)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "blue",
  },
  tahap_1_250: {
    id: "tahap_1_250",
    name: "Tahap 1.25jt",
    optionLabel: "Tahap 1.25jt",
    filterLabel: "1.25jt",
    baseSalary: 1250000,
    dailyRate: 48077, // Rp 1.250.000 / 26 = 48.076,9 => 48.077
    mealRate: 15000, // x 26 = 390.000 (hangus jika terlambat per hari)
    transportRate: 7500, // x 26 = 195.000 (potong 50% jika terlambat = 3.750)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "amber",
  },
  training: {
    id: "training",
    name: "Training",
    optionLabel: "Training (1.0jt)",
    filterLabel: "Training (1.0jt)",
    baseSalary: 1000000,
    dailyRate: 38462, // Rp 1.000.000 / 26 = 38.461,5 => 38.462
    mealRate: 15000, // x 26 = 390.000 (hangus jika terlambat per hari)
    transportRate: 7500, // x 26 = 195.000 (potong 50% jika terlambat = 3.750)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "amber",
  },
  tahap_700: {
    id: "tahap_700",
    name: "Tahap 700rb",
    optionLabel: "Tahap 700rb",
    filterLabel: "700rb",
    baseSalary: 700000,
    dailyRate: 26923, // Rp 700.000 / 26 = 26.923,1 => 26.923
    mealRate: 15000, // x 26 = 390.000 (hangus jika terlambat per hari)
    transportRate: 7500, // x 26 = 195.000 (potong 50% jika terlambat = 3.750)
    orderlyAllowance: 260000, // uang tertib (hangus jika telat >= 1x)
    color: "amber",
  },
};

export const DEFAULT_SCENARIO_ID = "tahap_1";

/**
 * Memastikan ID skenario valid terhadap daftar PAYROLL_SCENARIOS.
 */
export function normalizeScenarioId(rawId) {
  if (!rawId) return null;
  return PAYROLL_SCENARIOS[rawId] ? rawId : null;
}

// Simbol Uang Jabatan (Bu Uma tinggal milih simbol)
export const POSITION_SYMBOLS = {
  A: {
    symbol: "A",
    title: "Staff Admin / Administrative Assistant",
    amount: 250000,
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800",
  },
  B: {
    symbol: "B",
    title: "Tax Assistant / Tax Junior",
    amount: 400000,
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800",
  },
  C: {
    symbol: "C",
    title: "Tax Associate / Junior Consultant / HRD",
    amount: 550000,
    badgeColor: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800",
  },
  D: {
    symbol: "D",
    title: "Tax Senior / Senior Consultant",
    amount: 800000,
    badgeColor: "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800",
  },
  "-": {
    symbol: "-",
    title: "Tanpa Uang Jabatan",
    amount: 0,
    badgeColor: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700",
  },
};

// Data Profil Default Jabatan & Simbol Staff (digunakan sebagai fallback metadata)
export const DEFAULT_STAFF_ASSIGNMENTS = {
  anna: {
    key: "anna",
    name: "Christiana dyah",
    jobTitle: "HRD & Tax Senior Staff",
    symbol: "D", // 800.000 (Tax Senior / HRD)
    scenario: "tahap_1",
  },
  aulia: {
    key: "aulia",
    name: "Aulia Septiana",
    jobTitle: "Tax Senior Staff",
    symbol: "D", // 800.000
    scenario: "tahap_1",
  },
  intan: {
    key: "intan",
    name: "Intan",
    jobTitle: "Tax Senior Staff",
    symbol: "D", // 800.000
    scenario: "tahap_1",
  },
  nita: {
    key: "nita",
    name: "Nita",
    jobTitle: "Tax Associate / Junior Consultant",
    symbol: "C", // 550.000
    scenario: "tahap_1",
  },
  septi: {
    key: "septi",
    name: "Septi",
    jobTitle: "Tax Assistant",
    symbol: "B", // 400.000
    scenario: "tahap_1",
  },
  baiti: {
    key: "baiti",
    name: "Baiti",
    jobTitle: "Tax Administrative Staff",
    symbol: "A", // 250.000
    scenario: "tahap_1",
  },
  aini: {
    key: "aini",
    name: "Aini",
    jobTitle: "Tax Administrative Staff",
    symbol: "A", // 250.000
    scenario: "tahap_1",
  },
  azizah: {
    key: "azizah",
    name: "Azizah",
    jobTitle: "Tax Assistant",
    symbol: "B", // 400.000
    scenario: "tahap_1",
  },
  tegar: {
    key: "tegar",
    name: "Tegar",
    jobTitle: "Developer IT",
    symbol: "-", // Tanpa uang jabatan
    scenario: "tahap_1",
  },
  mario: {
    key: "mario",
    name: "Mario",
    jobTitle: "Tax Support Staff",
    symbol: "A", // 250.000
    scenario: "tahap_1",
  },
};

/**
 * Mengambil key kanonik yang stabil untuk seorang staf (berbasis prefix email akun,
 * fallback ke nama atau ID) agar tidak berubah saat staf mengubah nama tampilan.
 */
export function getCanonicalStaffKey(user) {
  if (!user) return "";
  const email = String(user.email || "").toLowerCase().trim();
  const emailPrefix = email.includes("@") ? email.split("@")[0].trim() : "";
  const nameKey = String(user.name || "").toLowerCase().trim();
  return emailPrefix || nameKey || String(user.id || "");
}

/**
 * Mencari metadata default (jabatan, simbol, skenario) dari DEFAULT_STAFF_ASSIGNMENTS
 * berdasarkan key kanonik, prefix email, atau nama user.
 */
export function findDefaultStaffAssignment(user) {
  if (!user) return null;
  const email = String(user.email || "").toLowerCase().trim();
  const emailPrefix = email.includes("@") ? email.split("@")[0].trim() : "";
  const nameKey = String(user.name || "").toLowerCase().trim();

  if (emailPrefix && DEFAULT_STAFF_ASSIGNMENTS[emailPrefix]) {
    return DEFAULT_STAFF_ASSIGNMENTS[emailPrefix];
  }
  if (nameKey && DEFAULT_STAFF_ASSIGNMENTS[nameKey]) {
    return DEFAULT_STAFF_ASSIGNMENTS[nameKey];
  }

  return (
    Object.values(DEFAULT_STAFF_ASSIGNMENTS).find((def) => {
      const defName = def.name.toLowerCase();
      return (
        defName === nameKey ||
        (nameKey && (defName.includes(nameKey) || nameKey.includes(def.key)))
      );
    }) || null
  );
}

/**
 * Mengecek apakah staf termasuk kategori pekerjaan 24 jam standby (khusus Tegar Darmawan):
 * - Tidak ada potongan keterlambatan datang (Uang Tertib tidak hangus & Potongan Terlambat Lama Rp 0)
 * - Hanya ada potongan tunjangan makan (hangus harian) & transport (potong 50% harian) saat terlambat
 * - Uang lembur tidak dihitung dan ditampilkan sebagai "-"
 */
export function isStandby24hStaff({ staffKey = "", staffName = "", staffEmail = "" } = {}) {
  const name = String(staffName || "").toLowerCase().trim();
  const key = String(staffKey || "").toLowerCase().trim();
  const email = String(staffEmail || "").toLowerCase().trim();
  const emailPrefix = email.includes("@") ? email.split("@")[0].trim() : email;

  return (
    name.includes("tegar darmawan") ||
    name === "tegar" ||
    name.startsWith("tegar ") ||
    key === "tegar" ||
    key.startsWith("tegar") ||
    emailPrefix === "tegar" ||
    emailPrefix.startsWith("tegar")
  );
}

/**
 * Mengecek apakah staf adalah Septi (mis. "Septi" / "Septia Rahmadani"),
 * tanpa mencocokkan staf lain seperti "Aulia Septiana".
 */
export function isSeptiStaff({ staffKey = "", staffName = "", staffEmail = "" } = {}) {
  const name = String(staffName || "").toLowerCase().trim();
  const key = String(staffKey || "").toLowerCase().trim();
  const email = String(staffEmail || "").toLowerCase().trim();
  const emailPrefix = email.includes("@") ? email.split("@")[0].trim() : email;

  if (name.includes("aulia")) return false;
  const firstWord = name.split(/\s+/)[0] || "";
  return (
    firstWord === "septi" ||
    firstWord.startsWith("septi") ||
    key === "septi" ||
    key.startsWith("septi") ||
    emailPrefix === "septi" ||
    emailPrefix.startsWith("septi")
  );
}

/**
 * Format angka ke format Rupiah standar
 */
export function formatRupiah(val) {
  const num = Math.round(Number(val) || 0);
  return `Rp ${num.toLocaleString("id-ID")}`;
}

/**
 * Konversi angka ke kalimat terbilang Bahasa Indonesia
 */
export function terbilang(angka) {
  const bilangan = Math.floor(Math.abs(Number(angka) || 0));
  const kata = [
    "",
    "Satu",
    "Dua",
    "Tiga",
    "Empat",
    "Lima",
    "Enam",
    "Tujuh",
    "Delapan",
    "Sembilan",
    "Sepuluh",
    "Sebelas",
  ];

  function convert(n) {
    if (n < 12) return kata[n];
    if (n < 20) return convert(n - 10) + " Belas";
    if (n < 100) return convert(Math.floor(n / 10)) + " Puluh " + convert(n % 10);
    if (n < 200) return "Seratus " + convert(n - 100);
    if (n < 1000) return convert(Math.floor(n / 100)) + " Ratus " + convert(n % 100);
    if (n < 2000) return "Seribu " + convert(n - 1000);
    if (n < 1000000) return convert(Math.floor(n / 1000)) + " Ribu " + convert(n % 1000);
    if (n < 1000000000) return convert(Math.floor(n / 1000000)) + " Juta " + convert(n % 1000000);
    if (n < 1000000000000) return convert(Math.floor(n / 1000000000)) + " Milyar " + convert(n % 1000000000);
    return convert(Math.floor(n / 1000000000000)) + " Triliun " + convert(n % 1000000000000);
  }

  if (bilangan === 0) return "Nol Rupiah";
  const hasil = convert(bilangan).replace(/\s+/g, " ").trim();
  return `${hasil} Rupiah`;
}

/**
 * Mengembalikan rentang tanggal cutoff penggajian Umara untuk bulan target `YYYY-MM`:
 * dari tanggal 27 bulan sebelumnya s/d tanggal 26 bulan target.
 */
export function getPayrollCutoffRange(yearMonth = "") {
  const match = /^(\d{4})-(\d{2})$/.exec(String(yearMonth || "").trim());
  if (!match) return null;
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;

  const prevYear = month === 1 ? year - 1 : year;
  const prevMonth = month === 1 ? 12 : month - 1;
  return {
    startDate: `${prevYear}-${String(prevMonth).padStart(2, "0")}-27`,
    endDate: `${year}-${String(month).padStart(2, "0")}-26`,
  };
}

/**
 * Mengembalikan bulan target cutoff penggajian aktif berdasarkan tanggal hari ini.
 * Jika tanggal > 26, otomatis masuk ke periode cutoff bulan berikutnya (27 bln ini - 26 bln depan).
 */
export function getCurrentPayrollMonth(referenceDate = new Date()) {
  const year = referenceDate.getFullYear();
  const month = referenceDate.getMonth() + 1;
  const day = referenceDate.getDate();
  if (day > 26) {
    const nextYear = month === 12 ? year + 1 : year;
    const nextMonth = month === 12 ? 1 : month + 1;
    return `${nextYear}-${String(nextMonth).padStart(2, "0")}`;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

/**
 * Menghitung statistik presensi real-time untuk 1 staf pada periode cutoff tertentu (27-26),
 * atau seluruh waktu (all-time) jika yearMonth === "ALL".
 * Menggunakan filterStaffAttendance() sehingga alias (mis. "Mario" <-> "Tomie Mario") ikut tergabung.
 */
export function computeStaffAttendanceStats(user, allAttendance = [], yearMonth = "") {
  const isAllTime = yearMonth === "ALL";
  const periodMonth = isAllTime ? "ALL" : (yearMonth || getCurrentPayrollMonth());
  const cutoffRange = isAllTime ? null : getPayrollCutoffRange(periodMonth);
  if (!user) {
    return {
      periodMonth,
      cutoffRange,
      hariMasuk: 0,
      hariTepatWaktu: 0,
      hariTerlambat: 0,
      hariIzin: 0,
      targetDays: WORK_DAYS_PER_MONTH,
      percent: 0,
    };
  }

  const canonicalKey = getCanonicalStaffKey(user);
  const defaultMeta = findDefaultStaffAssignment(user);
  const records = filterStaffAttendance(
    allAttendance,
    [user.name, canonicalKey, defaultMeta?.key, defaultMeta?.name],
    isAllTime ? "" : periodMonth,
  );

  let hariTepatWaktu = 0;
  let hariTerlambat = 0;
  let hariIzin = 0;
  const seenDates = new Set();

  records.forEach((att) => {
    if (!att.date || seenDates.has(att.date)) return;
    seenDates.add(att.date);

    const rawStatus = (att.status || "").toLowerCase().trim();
    const checkInStr = (att.checkIn || "").trim();
    const isLateByCheckIn = Boolean(checkInStr && checkInStr.slice(0, 5) > "08:00");
    const isLate = rawStatus === "terlambat" || (!rawStatus && isLateByCheckIn);

    if (isLate) {
      hariTerlambat += 1;
    } else if (["izin", "sakit"].includes(rawStatus)) {
      hariIzin += 1;
    } else if (["hadir", "remote"].includes(rawStatus) || !rawStatus) {
      hariTepatWaktu += 1;
    }
  });

  const hariMasuk = hariTepatWaktu + hariTerlambat;
  const percent = Math.min(
    100,
    Math.round((hariMasuk / WORK_DAYS_PER_MONTH) * 100),
  );

  return {
    periodMonth,
    cutoffRange,
    hariMasuk,
    hariTepatWaktu,
    hariTerlambat,
    hariIzin,
    targetDays: WORK_DAYS_PER_MONTH,
    percent,
  };
}

/**
 * Filter data presensi untuk staf tertentu pada periode cutoff bulan yang dipilih
 * (tgl 27 bulan sebelumnya s/d tgl 26 bulan target)
 * @param {Array} attendanceList - seluruh riwayat attendance
 * @param {string} staffIdentifier - nama atau id staf
 * @param {string} yearMonth - format 'YYYY-MM' (contoh: '2026-11' => 2026-10-27 s/d 2026-11-26)
 */
export function filterStaffAttendance(attendanceList = [], staffIdentifier = "", yearMonth = "") {
  const cutoffRange = getPayrollCutoffRange(yearMonth);
  const identifiers = (Array.isArray(staffIdentifier) ? staffIdentifier : [staffIdentifier])
    .filter(Boolean)
    .map((s) => String(s).toLowerCase().trim());

  // Expand with stripped prefixes like "bu ", "pak "
  const variants = new Set();
  identifiers.forEach((id) => {
    variants.add(id);
    const withoutTitle = id.replace(/^(bu|pak)\s+/i, "").trim();
    if (withoutTitle) variants.add(withoutTitle);
  });

  return attendanceList.filter((att) => {
    if (!att.date) return false;
    if (cutoffRange) {
      if (att.date < cutoffRange.startDate || att.date > cutoffRange.endDate) return false;
    } else if (yearMonth && !att.date.startsWith(yearMonth)) {
      return false;
    }

    const attStaff = String(att.staff || "").toLowerCase().trim();
    if (!attStaff) return false;

    const attWithoutTitle = attStaff.replace(/^(bu|pak)\s+/i, "").trim();
    const attAliasKey = normalizeAliasKey(attWithoutTitle);
    const attFirstWord = attWithoutTitle.split(/\s+/)[0] || "";

    for (const v of variants) {
      if (attStaff === v || attWithoutTitle === v || attAliasKey === normalizeAliasKey(v)) {
        return true;
      }
      if (v.length >= 3) {
        if (
          attWithoutTitle.startsWith(`${v} `) ||
          v.startsWith(`${attWithoutTitle} `)
        ) {
          return true;
        }
        // Dukung variasi panggilan pada nama depan saja (mis. "Septi" <-> "Septia Rahmadani"),
        // tanpa mencocokkan nama belakang milik staf lain (mis. "Aulia Septiana").
        if (!v.includes(" ") && v.length >= 4 && attFirstWord.startsWith(v)) {
          return true;
        }
        if (
          !attWithoutTitle.includes(" ") &&
          attWithoutTitle.length >= 4 &&
          v.split(/\s+/)[0].startsWith(attWithoutTitle)
        ) {
          return true;
        }
      }
    }
    return false;
  });
}

function parseTimeMinutes(timeStr) {
  if (!timeStr) return null;
  const parts = String(timeStr).trim().split(":");
  if (parts.length < 2) return null;
  const h = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

/**
 * Menghitung jam lembur otomatis dari presensi sesuai aturan Umara:
 * - Jam kerja dihitung dari jam check-in asli.
 * - Senin–Jumat: wajib 9 jam 15 menit (555 mnt) & pulang >= 17:00; kelebihan dibulatkan 1 jam penuh.
 * - Sabtu: wajib 6 jam 15 menit (375 mnt) & pulang >= 14:00; kelebihan dibulatkan 1 jam penuh.
 * - Minggu: 0 (kecuali diinput manual).
 */
export function estimateOvertimeFromAttendance(staffAttendance = []) {
  const WEEKDAY_REQUIRED_MIN = 9 * 60 + 15; // 9 jam 15 menit
  const SATURDAY_REQUIRED_MIN = 6 * 60 + 15; // 6 jam 15 menit

  let overtimeHours = 0;
  staffAttendance.forEach((att) => {
    if (!att.checkIn || !att.checkOut || !att.date) return;
    const dateParts = String(att.date).split("-").map(Number);
    if (dateParts.length !== 3 || dateParts.some(Number.isNaN)) return;
    const dayOfWeek = new Date(Date.UTC(dateParts[0], dateParts[1] - 1, dateParts[2])).getUTCDay();
    if (dayOfWeek === 0) return;

    const inMinutes = parseTimeMinutes(att.checkIn);
    const outMinutes = parseTimeMinutes(att.checkOut);
    if (inMinutes === null || outMinutes === null) return;

    const isSaturday = dayOfWeek === 6;
    const minCheckOut = isSaturday ? 14 * 60 : 17 * 60;
    const requiredDuration = isSaturday ? SATURDAY_REQUIRED_MIN : WEEKDAY_REQUIRED_MIN;
    const extraMinutes = outMinutes - inMinutes - requiredDuration;

    if (outMinutes >= minCheckOut && extraMinutes >= 60) {
      overtimeHours += Math.floor(extraMinutes / 60);
    }
  });
  return overtimeHours;
}

/**
 * Menghitung jam terlambat lama otomatis dari check-in presensi (kecuali Izin):
 * - 09:00-09:59 => 1 jam, 10:00-10:59 => 2 jam, 11:00-11:59 => 3 jam,
 * - 12:00-13:59 => 4 jam (potong jam istirahat), 14:00+ => 5+ jam.
 */
export function estimateLateLongHoursFromAttendance(staffAttendance = []) {
  let lateLongHours = 0;
  staffAttendance.forEach((att) => {
    const rawStatus = (att.status || "").toLowerCase().trim();
    if (["izin", "sakit", "remote"].includes(rawStatus)) return;
    const inMinutes = parseTimeMinutes(att.checkIn);
    if (inMinutes === null || inMinutes < 9 * 60) return;

    if (inMinutes < 12 * 60) {
      lateLongHours += Math.floor((inMinutes - 8 * 60) / 60);
    } else if (inMinutes < 14 * 60) {
      lateLongHours += 4;
    } else {
      lateLongHours += 5 + Math.floor((inMinutes - 14 * 60) / 60);
    }
  });
  return lateLongHours;
}

/**
 * Menghitung masa kerja (tenure) staf berdasarkan tanggal bergabung sampai bulan target
 */
export function calculateTenure(joinDateStr, targetYearMonth) {
  if (!joinDateStr) {
    return {
      hasJoined: false,
      monthsWorked: 0,
      totalDays: 0,
      tenureText: "Belum diisi",
      formattedJoinDate: "-",
    };
  }

  const joinDate = new Date(joinDateStr);
  if (isNaN(joinDate.getTime())) {
    return {
      hasJoined: false,
      monthsWorked: 0,
      totalDays: 0,
      tenureText: "Format tidak valid",
      formattedJoinDate: "-",
    };
  }

  const formattedJoinDate = joinDate.toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

  // Target akhir bulan dari targetYearMonth (contoh: 2026-10 -> hari terakhir bulan itu)
  let targetDate;
  if (targetYearMonth) {
    const [y, m] = targetYearMonth.split("-");
    targetDate = new Date(parseInt(y, 10), parseInt(m, 10), 0);
  } else {
    targetDate = new Date();
  }

  const diffTime = targetDate.getTime() - joinDate.getTime();
  const totalDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));

  let months = (targetDate.getFullYear() - joinDate.getFullYear()) * 12 + (targetDate.getMonth() - joinDate.getMonth());
  if (targetDate.getDate() < joinDate.getDate()) {
    months = Math.max(0, months - 1);
  }

  let tenureText = "";
  if (months >= 12) {
    const years = Math.floor(months / 12);
    const remMonths = months % 12;
    tenureText = remMonths > 0 ? `${years} Thn ${remMonths} Bln` : `${years} Tahun`;
  } else if (months > 0) {
    tenureText = `${months} Bulan`;
  } else {
    tenureText = `${totalDays} Hari`;
  }

  return {
    hasJoined: true,
    totalDays,
    monthsWorked: months,
    tenureText,
    formattedJoinDate,
  };
}

/**
 * Otomatis menentukan Skenario Penggajian berdasarkan Masa Kerja / Tanggal Bergabung:
 * - < 3 Bulan: Skenario Training (0 - 3 bulan)
 * - 3 s/d 6 Bulan: Skenario Tahap Kedua (3 - 6 bulan)
 * - >= 6 Bulan: Skenario Tahap Pertama (Staf Tetap / Senior)
 */
export function determineScenarioFromJoinDate(joinDateStr, targetYearMonth) {
  const tenure = calculateTenure(joinDateStr, targetYearMonth);
  if (!tenure.hasJoined) {
    return {
      scenarioId: null,
      tenure,
      badgeText: "Manual",
      reason: "Tanggal bergabung belum diisi staf di profil pribadi",
    };
  }

  if (tenure.monthsWorked < 3) {
    return {
      scenarioId: "training",
      tenure,
      badgeText: "Auto Training",
      reason: `Masa kerja ${tenure.tenureText} (< 3 bln) → Skenario Training`,
    };
  }

  if (tenure.monthsWorked < 6) {
    return {
      scenarioId: "tahap_2",
      tenure,
      badgeText: "Auto Tahap 2",
      reason: `Masa kerja ${tenure.tenureText} (3-6 bln) → Skenario Tahap Kedua`,
    };
  }

  return {
    scenarioId: "tahap_1",
    tenure,
    badgeText: "Auto Tahap 1",
    reason: `Masa kerja ${tenure.tenureText} (≥ 6 bln) → Skenario Tahap Pertama`,
  };
}

/**
 * Hitung Penggajian Lengkap untuk Staf
 * 
 * Aturan Perhitungan:
 * 1. Gaji Pokok:
 *    - Jika masuk >= 26 hari: Gaji Pokok Penuh.
 *    - Jika masuk < 26 hari: hariMasuk * dailyRate.
 * 2. Uang Makan:
 *    - Tepat waktu: Rp tarif / hari.
 *    - Terlambat: HANGUS (Rp 0 / hari terlambat).
 *    - Total = hariTepatWaktu * mealRate.
 * 3. Uang Transport:
 *    - Tepat waktu: Rp tarif / hari.
 *    - Terlambat: DIPOTONG 50% (Rp tarif * 0.5 / hari terlambat).
 *    - Total = (hariTepatWaktu * transportRate) + (hariTerlambat * (transportRate * 0.5)).
 * 4. Uang Tertib:
 *    - Standar Rp 260.000.
 *    - Jika hariTerlambat >= 1: HANGUS = Rp 0.
 *    - Jika hariTerlambat === 0 & hariMasuk > 0: Rp 260.000.
 * 5. Uang Jabatan:
 *    - Sesuai simbol A (250k), B (400k), C (550k), D (800k), - (0).
 * 6. Uang Lembur:
 *    - Rumus: 1/173 x (Gaji Pokok + Total Tunjangan) per jam.
 *    - Rate per jam: Math.round((baseSalary + standardAllowances) / 173).
 *    - Total = jamLembur * rateLemburPerJam.
 * 7. Potongan Terlambat Lama:
 *    - Rp 10.000 per jam keterlambatan lama (jamTerlambatLama x 10.000).
 * 8. Total Bersih:
 *    - Gaji Pokok + Uang Makan + Uang Transport + Uang Tertib + Uang Jabatan + Uang Lembur + Bonus - (Potongan Terlambat Lama + Potongan Lain).
 */
export function calculateStaffSalary({
  staffKey = "",
  staffName = "",
  staffEmail = "",
  jobTitle = "",
  scenarioId = null,
  positionSymbol = "A",
  customPositionAmount = null,
  joinDate = "",
  targetYearMonth = "",
  staffAttendance = [],
  manualOvertimeHours = null,
  manualLateLongHours = null,
  bonus = 0,
  deductions = 0,
  notes = "",
}) {
  const isStandby24h = isStandby24hStaff({ staffKey, staffName, staffEmail });

  // Hitung masa kerja dan auto scenario dari join date
  const autoDetect = determineScenarioFromJoinDate(joinDate, targetYearMonth);
  const resolvedScenarioId =
    normalizeScenarioId(scenarioId) || autoDetect.scenarioId || DEFAULT_SCENARIO_ID;
  const scenario = PAYROLL_SCENARIOS[resolvedScenarioId] || PAYROLL_SCENARIOS[DEFAULT_SCENARIO_ID];
  const resolvedPositionSymbol = isStandby24h ? "-" : positionSymbol;
  const position = POSITION_SYMBOLS[resolvedPositionSymbol] || POSITION_SYMBOLS["-"];

  // Hitung hari masuk dan status kehadiran dari presensi
  let hariTepatWaktu = 0;
  let hariTerlambat = 0;
  let hariIzin = 0;
  const lateDates = [];

  staffAttendance.forEach((att) => {
    const rawStatus = (att.status || "").toLowerCase().trim();
    // Prioritaskan status eksplisit dari data presensi (Hadir / Terlambat / Izin);
    // fallback ke check-in > 08:00 hanya jika status belum diisi.
    const checkInStr = (att.checkIn || "").trim();
    const isLateByCheckIn = Boolean(checkInStr && checkInStr.slice(0, 5) > "08:00");
    const isLate = rawStatus === "terlambat" || (!rawStatus && isLateByCheckIn);

    if (isLate) {
      hariTerlambat++;
      lateDates.push({ date: att.date, checkIn: att.checkIn });
    } else if (rawStatus === "hadir") {
      hariTepatWaktu++;
    } else if (["izin", "sakit", "remote"].includes(rawStatus)) {
      hariIzin++;
    }
  });

  const hariMasuk = hariTepatWaktu + hariTerlambat;

  // 1. Gaji Pokok
  // Khusus staf 24 jam standby (Tegar Darmawan): gaji pokok tetap Rp 1.000.000 tanpa hitungan per hari
  const gajiPokokStandar = isStandby24h ? STANDBY_FIXED_BASE_SALARY : scenario.baseSalary;
  const dailyRate = isStandby24h ? 0 : scenario.dailyRate;
  let gajiPokok = 0;
  if (isStandby24h) {
    gajiPokok = STANDBY_FIXED_BASE_SALARY;
  } else if (hariMasuk >= WORK_DAYS_PER_MONTH) {
    gajiPokok = scenario.baseSalary;
  } else {
    gajiPokok = hariMasuk * scenario.dailyRate;
  }

  // 2. Uang Makan (hangus saat terlambat — tetap berlaku termasuk untuk staf 24 jam standby)
  const uangMakanPerHari = scenario.mealRate;
  const uangMakan = hariTepatWaktu * uangMakanPerHari;
  const uangMakanHangus = hariTerlambat * uangMakanPerHari;
  const uangMakanPotensial = WORK_DAYS_PER_MONTH * uangMakanPerHari;

  // 3. Uang Transport (potong 50% saat terlambat — tetap berlaku termasuk untuk staf 24 jam standby)
  const transportPerHari = scenario.transportRate;
  const transportPotonganPerHari = transportPerHari * 0.5;
  const uangTransportTepat = hariTepatWaktu * transportPerHari;
  const uangTransportTerlambat = hariTerlambat * transportPotonganPerHari;
  const uangTransport = uangTransportTepat + uangTransportTerlambat;
  const uangTransportDipotong = hariTerlambat * (transportPerHari * 0.5);
  const uangTransportPotensial = WORK_DAYS_PER_MONTH * transportPerHari;

  // 4. Uang Tertib (Rp 260.000, hangus jika terlambat >= 1 kali; khusus Tegar Darmawan ditiadakan = 0)
  // Ketentuan khusus: untuk Septi pada periode November 2026 (2026-11), Uang Tertib dihanguskan.
  const isForcedOrderlyForfeited =
    !isStandby24h &&
    isSeptiStaff({ staffKey, staffName, staffEmail }) &&
    targetYearMonth === "2026-11";
  const uangTertibStandar = isStandby24h ? 0 : scenario.orderlyAllowance;
  const isOrderlyForfeited = isStandby24h
    ? false
    : (hariTerlambat > 0 || isForcedOrderlyForfeited);
  const uangTertib = (!isStandby24h && !isOrderlyForfeited && hariMasuk > 0) ? uangTertibStandar : 0;
  const orderlyForfeitReason = isOrderlyForfeited
    ? (isForcedOrderlyForfeited && hariTerlambat === 0
        ? "Hangus sesuai ketentuan bulan November 2026"
        : `Tercatat terlambat ${hariTerlambat} kali`)
    : "";

  // 5. Uang Jabatan (khusus Tegar Darmawan ditiadakan = 0)
  const uangJabatan = isStandby24h
    ? 0
    : customPositionAmount !== null && customPositionAmount !== undefined
      ? Number(customPositionAmount)
      : position.amount;

  // 6. Uang Lembur
  // Formula Depnaker: 1/173 x (Gaji Pokok + Tunjangan Tetap)
  // Tunjangan tetap: Uang Makan Penuh (26 hari) + Uang Transport Penuh (26 hari) + Uang Jabatan + Uang Tertib
  // Khusus staf 24 jam standby (Tegar Darmawan): tidak menghitung lembur (0, tampil "-")
  const totalTunjanganStandar = uangMakanPotensial + uangTransportPotensial + uangJabatan + uangTertibStandar;
  const upahDasarLembur = scenario.baseSalary + totalTunjanganStandar;
  const rateLemburPerJam = isStandby24h ? 0 : Math.round(upahDasarLembur / 173);

  // Jam lembur
  const jamLembur = isStandby24h
    ? 0
    : manualOvertimeHours !== null && manualOvertimeHours !== undefined
      ? Number(manualOvertimeHours)
      : estimateOvertimeFromAttendance(staffAttendance);

  const uangLembur = isStandby24h ? 0 : Math.round(jamLembur * rateLemburPerJam);

  // 7. Potongan Terlambat Lama (Rp 10.000 / jam), Bonus & Potongan Tambahan
  // Khusus staf 24 jam standby (Tegar Darmawan): bebas potongan keterlambatan datang
  const jamTerlambatLama = isStandby24h
    ? 0
    : manualLateLongHours !== null && manualLateLongHours !== undefined
      ? Math.max(0, Number(manualLateLongHours) || 0)
      : estimateLateLongHoursFromAttendance(staffAttendance);
  const ratePotonganTerlambatLama = isStandby24h ? 0 : LATE_LONG_PENALTY_PER_HOUR;
  const potonganTerlambatLama = isStandby24h ? 0 : Math.round(jamTerlambatLama * ratePotonganTerlambatLama);

  const bonusVal = Number(bonus) || 0;
  const deductionsVal = Number(deductions) || 0;
  const totalPotongan = potonganTerlambatLama + deductionsVal;

  // 8. Total Gaji Bersih (Take Home Pay)
  const totalGaji = Math.max(
    0,
    gajiPokok + uangMakan + uangTransport + uangTertib + uangJabatan + uangLembur + bonusVal - totalPotongan
  );

  return {
    staffKey,
    staffName,
    isStandby24h,
    jobTitle: jobTitle || position.title,
    scenarioId: scenario.id,
    scenarioName: scenario.name,
    positionSymbol: position.symbol,
    positionTitle: isStandby24h ? "Tanpa Uang Jabatan" : position.title,
    positionAmount: isStandby24h ? 0 : position.amount,

    // Rekap Kehadiran
    hariMasuk,
    hariTepatWaktu,
    hariTerlambat,
    hariIzin,
    targetHari: WORK_DAYS_PER_MONTH,
    lateDates,

    // Rincian Komponen Gaji
    gajiPokok,
    gajiPokokStandar,
    dailyRate,

    uangMakan,
    uangMakanPerHari,
    uangMakanHangus,
    uangMakanPotensial,

    uangTransport,
    transportPerHari,
    uangTransportDipotong,
    uangTransportPotensial,

    uangTertib,
    uangTertibStandar,
    isOrderlyForfeited,
    isForcedOrderlyForfeited,
    orderlyForfeitReason,

    uangJabatan,

    jamLembur,
    rateLemburPerJam,
    uangLembur,
    upahDasarLembur,

    jamTerlambatLama,
    ratePotonganTerlambatLama,
    potonganTerlambatLama,
    bonus: bonusVal,
    deductions: deductionsVal,
    totalPotongan,
    totalGaji,
    totalGajiTerbilang: terbilang(totalGaji),
    notes,

    // Informasi Tanggal Bergabung & Masa Kerja
    joinDate,
    tenure: autoDetect.tenure,
    autoScenario: autoDetect,
  };
}
