import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Medal,
  PieChart as PieChartIcon,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  UserCheck,
  Users,
  ChevronRight,
  AlertCircle,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "../components/ui/Badge";
import { Card } from "../components/ui/Card";
import {
  PALETTE,
  CustomTooltip,
  axisTick,
  gridStyle,
  animationProps,
  lineAnimationProps,
} from "../components/ui/ChartWrapper";
import { taxServiceDefinitions } from "../constants/taxServices";
import { useAppData } from "../hooks/useAppData";
import { useAuth } from "../hooks/useAuth";
import { fetchClientCases, getLocalClientCases } from "../services/clientCases";
import { cn } from "../utils/cn";

export function DashboardPage() {
  const { data } = useAppData();
  const { user } = useAuth();
  const [activeChartTab, setActiveChartTab] = useState("trend"); // 'trend' | 'status' | 'services'
  const [clientCases, setClientCases] = useState(() => getLocalClientCases());

  useEffect(() => {
    let isMounted = true;
    fetchClientCases().then((res) => {
      if (isMounted && res) {
        setClientCases(res);
      }
    });
    return () => {
      isMounted = false;
    };
  }, []);

  if (!data) return null;

  // Real-time Indonesian date & greeting
  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const currentHour = new Date().getHours();
  const greeting =
    currentHour < 11
      ? "Pagi"
      : currentHour < 15
        ? "Siang"
        : currentHour < 18
          ? "Sore"
          : "Malam";

  // Calculations
  const staffCount = data.users.length;
  const averageAttendance = data.users.length
    ? Math.round(
        data.users.reduce((s, u) => s + (u.attendanceRate || 0), 0) /
          data.users.length,
      )
    : 0;

  const totalPoints = Math.round(
    data.users.reduce((s, u) => s + (u.points || 0), 0) * 100,
  ) / 100;
  const formattedTotalPoints = totalPoints.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });

  // Client Cases metrics
  const casesBerjalan = clientCases.filter((c) => c.status === "Case Berjalan");
  const casesClose = clientCases.filter((c) => c.status === "Case Close");

  // Task metrics
  const totalTasks = data.tasks.length;
  const doneTasks = data.tasks.filter((t) => t.status === "done").length;
  const inProgressTasks = data.tasks.filter((t) => t.status === "in_progress").length;
  const todoTasks = data.tasks.filter((t) => t.status === "todo").length;
  const completionRate =
    totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  // Tax Services Catalog
  const categories = (() => {
    if (!data?.taxServices || data.taxServices.length === 0)
      return taxServiceDefinitions;
    const grouped = data.taxServices.reduce((acc, service) => {
      if (!acc[service.category]) acc[service.category] = [];
      acc[service.category].push(service);
      return acc;
    }, {});

    return Object.entries(grouped).map(([category, services]) => ({
      category,
      services: services.sort((a, b) => a.name.localeCompare(b.name)),
    }));
  })();

  const totalTaxServices = categories.reduce(
    (s, g) => s + g.services.length,
    0,
  );

  const taxCategoryChart = categories.map((g) => ({
    category: g.category.replace("Aktivasi ", "").replace("Layanan ", ""),
    layanan: g.services.length,
  }));

  // Pie Data for Task Status
  const pieData = [
    { name: "Selesai (Done)", value: doneTasks, color: "#10b981" },
    { name: "Dikerjakan (In Progress)", value: inProgressTasks, color: "#3b82f6" },
    { name: "Menunggu (To Do)", value: todoTasks, color: "#f59e0b" },
  ].filter((d) => d.value > 0);

  // Top Staff Leaderboard (Sorted by points)
  const topStaff = [...(data.users || [])]
    .filter((u) => u.role !== "developer")
    .sort((a, b) => (b.points || 0) - (a.points || 0))
    .slice(0, 4);

  // Active pending tasks (limit 4)
  const pendingTasks = data.tasks
    .filter((t) => t.status !== "done")
    .slice(0, 4);

  // Normalized Radar Data (0 - 100 Scale)
  const radarData = [
    {
      item: "Klien",
      score: Math.min(100, Math.max(20, (data.clients.length / 50) * 100)),
      raw: `${data.clients.length} Klien`,
    },
    {
      item: "Kapasitas Tim",
      score: Math.min(100, Math.max(20, (staffCount / 15) * 100)),
      raw: `${staffCount} Staff`,
    },
    {
      item: "Penyelesaian Task",
      score: completionRate || 25,
      raw: `${completionRate}% Tuntas`,
    },
    {
      item: "Presensi",
      score: averageAttendance || 50,
      raw: `${averageAttendance}% Hadir`,
    },
    {
      item: "Point Kinerja",
      score: Math.min(100, Math.max(25, Math.round((totalPoints / (staffCount * 30 || 1)) * 100))),
      raw: `${formattedTotalPoints} Pts`,
    },
  ];

  return (
    <div className="space-y-6 pb-6">
      {/* 1. Hero Welcome Banner (Executive & Elegant) */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-6 sm:p-8 text-white shadow-xl border border-slate-700/60"
      >
        {/* Glow ambient background effects */}
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-blue-500/20 blur-3xl" />
        <div className="pointer-events-none absolute right-40 -bottom-20 h-56 w-56 rounded-full bg-indigo-500/15 blur-2xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-blue-200 border border-white/15 backdrop-blur-md">
                <Calendar className="h-3.5 w-3.5 text-blue-300" />
                {todayFormatted}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 backdrop-blur-md">
                <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
                Sistem Operasional Aktif
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Selamat {greeting}, {user?.name || "King IDK"} 👋
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Pantau seluruh aktivitas perpajakan, berkas kasus klien, dan efisiensi tim UMARA TAX secara real-time.
            </p>
          </div>

          {/* Quick Action Shortcuts */}
          <div className="flex flex-wrap items-center gap-2.5 pt-2 lg:pt-0">
            <Link
              to="/tasks"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white text-slate-900 hover:bg-slate-100 transition shadow-sm active:scale-95"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
              <span>Kelola Task</span>
            </Link>
            <Link
              to="/client-cases?status=berjalan"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md transition active:scale-95"
            >
              <FolderKanban className="h-3.5 w-3.5 text-indigo-300" />
              <span>Kasus Berjalan</span>
            </Link>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-semibold bg-white/10 hover:bg-white/20 text-white border border-white/20 backdrop-blur-md transition active:scale-95"
            >
              <UserCheck className="h-3.5 w-3.5 text-emerald-300" />
              <span>Presensi</span>
            </Link>
          </div>
        </div>
      </motion.div>

      {/* 2. Top Executive Highlight KPI Cards (4 Kolom Utama) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Klien */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
        >
          <Card className="p-5 h-full relative overflow-hidden group hover:shadow-md hover:border-blue-500/30 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Total Klien
              </span>
              <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600 dark:bg-blue-500/10 dark:text-blue-400 group-hover:scale-110 transition-transform">
                <Briefcase className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {data.clients.length}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">Wajib Pajak</span>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">Terdaftar aktif</span>
              <Link
                to="/clients"
                className="text-blue-600 dark:text-blue-400 font-semibold hover:underline inline-flex items-center gap-0.5"
              >
                Lihat Semua <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </Card>
        </motion.div>

        {/* Kasus Perpajakan */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <Card className="p-5 h-full relative overflow-hidden group hover:shadow-md hover:border-indigo-500/30 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Kasus Berjalan
              </span>
              <div className="p-2.5 rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-500/10 dark:text-indigo-400 group-hover:scale-110 transition-transform">
                <FolderKanban className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-indigo-600 dark:text-indigo-400">
                {casesBerjalan.length}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                / {clientCases.length} total kasus
              </span>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
              <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                {casesClose.length} Kasus Selesai
              </span>
              <Link
                to="/client-cases?status=berjalan"
                className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline inline-flex items-center gap-0.5"
              >
                Monitor <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </Card>
        </motion.div>

        {/* Task Efisiensi */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          <Card className="p-5 h-full relative overflow-hidden group hover:shadow-md hover:border-emerald-500/30 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Penyelesaian Task
              </span>
              <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400 group-hover:scale-110 transition-transform">
                <CheckCircle2 className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-emerald-600 dark:text-emerald-400">
                {completionRate}%
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                ({doneTasks}/{totalTasks} tuntas)
              </span>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5">
              <div className="w-full bg-slate-100 dark:bg-white/10 h-1.5 rounded-full overflow-hidden">
                <div
                  className="bg-emerald-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${completionRate}%` }}
                />
              </div>
            </div>
          </Card>
        </motion.div>

        {/* Staff & Presensi */}
        <motion.div
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <Card className="p-5 h-full relative overflow-hidden group hover:shadow-md hover:border-amber-500/30 transition-all duration-300">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Presensi & Tim
              </span>
              <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400 group-hover:scale-110 transition-transform">
                <Users className="h-4 w-4" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-slate-100">
                {averageAttendance}%
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400">Kehadiran</span>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-slate-400">{staffCount} Orang Staff</span>
              <Link
                to="/attendance"
                className="text-amber-600 dark:text-amber-400 font-semibold hover:underline inline-flex items-center gap-0.5"
              >
                Presensi <ArrowUpRight className="h-3 w-3" />
              </Link>
            </div>
          </Card>
        </motion.div>
      </div>

      {/* 3. Secondary Quick Operational Metrics Ribbon */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200/80 dark:border-white/8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-teal-50 dark:bg-teal-500/10 text-teal-600 dark:text-teal-400 shrink-0">
            <ShieldCheck className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Layanan Pajak
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              {totalTaxServices} Layanan
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-white/8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-violet-50 dark:bg-violet-500/10 text-violet-600 dark:text-violet-400 shrink-0">
            <Medal className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Akumulasi Point
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              {formattedTotalPoints} Pts
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-white/8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-pink-50 dark:bg-pink-500/10 text-pink-600 dark:text-pink-400 shrink-0">
            <FileSpreadsheet className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Laporan Harian
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              {data.dailyReports?.length || 0} Terkirim
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200/80 dark:border-white/8 bg-white/70 dark:bg-slate-900/70 backdrop-blur-sm p-3.5 flex items-center gap-3">
          <div className="p-2 rounded-lg bg-sky-50 dark:bg-sky-500/10 text-sky-600 dark:text-sky-400 shrink-0">
            <Calendar className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              Agenda Kalender
            </p>
            <p className="text-base font-bold text-slate-900 dark:text-slate-100">
              {data.calendarEvents?.length || 0} Jadwal
            </p>
          </div>
        </div>
      </div>

      {/* 4. Core Grid: Analytics & Operational Intelligence */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Interactive Analytics + Kasus Berjalan */}
        <div className="lg:col-span-8 space-y-6">
          {/* Interactive Tabbed Chart */}
          <Card className="p-5 sm:p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Analitik & Performa Operasional
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Visualisasi progres penyelesaian tugas, status berkas, dan layanan pajak
                </p>
              </div>

              {/* Tab Selector */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setActiveChartTab("trend")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                    activeChartTab === "trend"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                  )}
                >
                  Tren Task
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChartTab("status")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                    activeChartTab === "status"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                  )}
                >
                  Status Tugas
                </button>
                <button
                  type="button"
                  onClick={() => setActiveChartTab("services")}
                  className={cn(
                    "px-3 py-1.5 rounded-lg text-xs font-semibold transition-all",
                    activeChartTab === "services"
                      ? "bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-white"
                      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white",
                  )}
                >
                  Katalog Layanan
                </button>
              </div>
            </div>

            {/* Chart Canvas */}
            <div className="h-64 sm:h-72 w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                {activeChartTab === "trend" ? (
                  <AreaChart
                    data={data.analytics}
                    margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="colorDone" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={PALETTE[0]} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={PALETTE[0]} stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorPoints" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor={PALETTE[2]} stopOpacity={0.25} />
                        <stop offset="95%" stopColor={PALETTE[2]} stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid {...gridStyle} vertical={false} />
                    <XAxis dataKey="month" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Area
                      type="natural"
                      dataKey="done"
                      name="Task Selesai"
                      stroke={PALETTE[0]}
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorDone)"
                      dot={{ r: 4, fill: "#fff", stroke: PALETTE[0], strokeWidth: 2 }}
                      activeDot={{ r: 6, fill: PALETTE[0], stroke: "#fff", strokeWidth: 2 }}
                      {...lineAnimationProps}
                    />
                    <Area
                      type="natural"
                      dataKey="points"
                      name="Point Staff"
                      stroke={PALETTE[2]}
                      strokeWidth={3}
                      fillOpacity={1}
                      fill="url(#colorPoints)"
                      dot={{ r: 4, fill: "#fff", stroke: PALETTE[2], strokeWidth: 2 }}
                      activeDot={{ r: 6, fill: PALETTE[2], stroke: "#fff", strokeWidth: 2 }}
                      {...lineAnimationProps}
                    />
                  </AreaChart>
                ) : activeChartTab === "status" ? (
                  <PieChart>
                    <Pie
                      data={pieData}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={100}
                      innerRadius={65}
                      paddingAngle={5}
                      strokeWidth={0}
                      {...animationProps}
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip content={<CustomTooltip />} />
                    <Legend
                      iconType="circle"
                      iconSize={8}
                      formatter={(value) => (
                        <span className="text-xs text-slate-600 dark:text-slate-300 font-medium">
                          {value}
                        </span>
                      )}
                    />
                  </PieChart>
                ) : (
                  <BarChart
                    data={taxCategoryChart}
                    margin={{ top: 10, right: 12, left: -16, bottom: 20 }}
                  >
                    <CartesianGrid {...gridStyle} vertical={false} />
                    <XAxis
                      dataKey="category"
                      tick={{ ...axisTick, angle: -30, textAnchor: "end", height: 45 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis tick={axisTick} axisLine={false} tickLine={false} />
                    <Tooltip content={<CustomTooltip />} />
                    <Bar
                      dataKey="layanan"
                      name="Jumlah Layanan"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={44}
                      {...animationProps}
                    >
                      {taxCategoryChart.map((_, i) => (
                        <Cell
                          key={i}
                          fill={PALETTE[i % PALETTE.length]}
                          fillOpacity={0.9}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </Card>

          {/* Active Client Cases Monitor */}
          <Card className="p-5 sm:p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-lg bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                  <FolderKanban className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    Kasus Klien Berjalan Terkini
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Monitoring kasus pajak aktif (SP2DK, P2H, Pemeriksaan)
                  </p>
                </div>
              </div>

              <Link
                to="/client-cases?status=berjalan"
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Lihat Semua Kasus</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {casesBerjalan.length === 0 ? (
              <div className="text-center py-8 rounded-xl bg-slate-50 dark:bg-white/2 border border-dashed border-slate-200 dark:border-white/10">
                <CheckCircle2 className="h-8 w-8 text-emerald-500 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                  Semua kasus selesai!
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Tidak ada kasus klien berstatus berjalan saat ini.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200/80 dark:border-white/8 text-slate-400 font-semibold uppercase tracking-wider">
                      <th className="pb-2.5 pl-1">Nomor Surat / Jenis</th>
                      <th className="pb-2.5">Wajib Pajak</th>
                      <th className="pb-2.5">PIC</th>
                      <th className="pb-2.5 text-center">Tahapan (SKK · TTD · BA · SJ)</th>
                      <th className="pb-2.5 text-right pr-1">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                    {casesBerjalan.slice(0, 4).map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/80 dark:hover:bg-white/2 transition">
                        <td className="py-3 pl-1 font-medium text-slate-900 dark:text-slate-100">
                          <div>{c.nomor_surat || "Tanpa Nomor"}</div>
                          <span className="inline-block mt-0.5 text-[10px] px-1.5 py-0.5 rounded-sm bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 font-semibold">
                            {c.jenis_surat || "SP2DK"}
                          </span>
                        </td>
                        <td className="py-3 text-slate-700 dark:text-slate-300 font-semibold max-w-[160px] truncate">
                          {c.wajib_pajak || "-"}
                        </td>
                        <td className="py-3 text-slate-600 dark:text-slate-400">
                          {c.pic || "-"}
                        </td>
                        <td className="py-3 text-center">
                          <div className="inline-flex items-center gap-1">
                            <span
                              title="SKK"
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-bold",
                                c.skk
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-400 dark:bg-white/5",
                              )}
                            >
                              SKK
                            </span>
                            <span
                              title="TTD"
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-bold",
                                c.ttd
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-400 dark:bg-white/5",
                              )}
                            >
                              TTD
                            </span>
                            <span
                              title="BA"
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-bold",
                                c.ba
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-400 dark:bg-white/5",
                              )}
                            >
                              BA
                            </span>
                            <span
                              title="SJ"
                              className={cn(
                                "px-1.5 py-0.5 rounded text-[10px] font-bold",
                                c.sj
                                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-400 dark:bg-white/5",
                              )}
                            >
                              SJ
                            </span>
                          </div>
                        </td>
                        <td className="py-3 text-right pr-1">
                          <Link
                            to="/client-cases?status=berjalan"
                            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                          >
                            Detail →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>

        {/* Right Column (4 cols): Pending Tasks, Leaderboard & Radar */}
        <div className="lg:col-span-4 space-y-6">
          {/* Priority Tasks Widget */}
          <Card className="p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Clock3 className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Tugas Prioritas
                </h3>
              </div>
              <Badge tone="amber">{data.tasks.filter((t) => t.status !== "done").length} Aktif</Badge>
            </div>

            {pendingTasks.length === 0 ? (
              <p className="text-xs text-slate-400 py-3 text-center">
                Tidak ada tugas berjalan saat ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {pendingTasks.map((t) => (
                  <div
                    key={t.id}
                    className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/4 border border-slate-100 dark:border-white/5 flex flex-col gap-1.5 hover:border-slate-300 dark:hover:border-white/10 transition"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 line-clamp-1">
                        {t.title}
                      </p>
                      <span
                        className={cn(
                          "shrink-0 text-[10px] px-1.5 py-0.5 rounded font-bold uppercase",
                          t.status === "in_progress"
                            ? "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300"
                            : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
                        )}
                      >
                        {t.status === "in_progress" ? "Proses" : "To Do"}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate max-w-[140px]">{t.client || "Umum"}</span>
                      {t.deadline && (
                        <span className="font-medium text-slate-600 dark:text-slate-300">
                          Due: {t.deadline}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-white/5 text-center">
              <Link
                to="/tasks"
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1"
              >
                <span>Lihat Semua Daftar Tugas</span>
                <ChevronRight className="h-3 w-3" />
              </Link>
            </div>
          </Card>

          {/* Top Staff Leaderboard Widget */}
          <Card className="p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Medal className="h-4 w-4 text-amber-500" />
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Top Point & Performa Staff
                </h3>
              </div>
              <Link
                to="/points"
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
              >
                Papan Peringkat
              </Link>
            </div>

            <div className="space-y-2.5">
              {topStaff.map((st, index) => {
                const initials = st.name
                  ? st.name
                      .split(" ")
                      .map((n) => n[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()
                  : "U";

                const rankColors = [
                  "bg-amber-500 text-white font-bold",
                  "bg-slate-300 text-slate-800 font-bold",
                  "bg-amber-700 text-white font-bold",
                  "bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-slate-300",
                ];

                return (
                  <div
                    key={st.id || index}
                    className="flex items-center justify-between p-2.5 rounded-xl hover:bg-slate-50 dark:hover:bg-white/4 transition"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={cn(
                          "h-5 w-5 rounded-full flex items-center justify-center text-[10px] shrink-0",
                          rankColors[index] || rankColors[3],
                        )}
                      >
                        {index + 1}
                      </span>
                      {st.avatar &&
                      (st.avatar.startsWith("http") || st.avatar.startsWith("data:image")) ? (
                        <img
                          src={st.avatar}
                          alt={st.name}
                          className="h-8 w-8 rounded-full object-cover shrink-0 ring-1 ring-slate-200 dark:ring-white/10"
                        />
                      ) : (
                        <div className="h-8 w-8 rounded-full bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 flex items-center justify-center text-xs font-semibold shrink-0">
                          {initials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {st.name}
                        </p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 capitalize truncate">
                          {st.role?.replace("_", " ")}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <span className="inline-block text-xs font-bold text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40 px-2 py-0.5 rounded-md">
                        {st.points || 0} Pts
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* Radar Kesehatan Operasional Widget */}
          <Card className="p-5 shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                Radar Keseimbangan Operasional
              </h3>
              <Sparkles className="h-4 w-4 text-indigo-500" />
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              Keseimbangan kinerja lintas 5 pilar operasional
            </p>

            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="70%" data={radarData}>
                  <defs>
                    <linearGradient id="radarFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={PALETTE[0]} stopOpacity={0.4} />
                      <stop offset="100%" stopColor={PALETTE[0]} stopOpacity={0.08} />
                    </linearGradient>
                  </defs>
                  <PolarGrid stroke="#e2e8f0" strokeOpacity={0.6} />
                  <PolarAngleAxis
                    dataKey="item"
                    tick={{ fontSize: 10, fill: "#64748b", fontWeight: 600 }}
                  />
                  <Radar
                    dataKey="score"
                    stroke={PALETTE[0]}
                    fill="url(#radarFill)"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: "#fff", stroke: PALETTE[0], strokeWidth: 2 }}
                    {...lineAnimationProps}
                  />
                  <Tooltip content={<CustomTooltip />} />
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
