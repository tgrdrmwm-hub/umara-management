import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Briefcase,
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  FolderKanban,
  Medal,
  ShieldCheck,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  Radar,
  RadarChart,
  PolarAngleAxis,
  PolarGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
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
import { fetchClientCases, getLocalClientCases } from "../services/clientCases";
import { cn } from "../utils/cn";

export function DashboardPage() {
  const { data } = useAppData();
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

  // Real-time Indonesian date
  const todayFormatted = new Intl.DateTimeFormat("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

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

  // 8 Clean Executive Metrics (2 Baris x 4 Kolom Simetris)
  const stats = [
    {
      label: "Total Klien",
      value: data.clients.length,
      subtext: "Wajib pajak terdaftar",
      icon: Briefcase,
      color: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-50 dark:bg-blue-500/10",
    },
    {
      label: "Kasus Berjalan",
      value: casesBerjalan.length,
      subtext: "SP2DK & Pemeriksaan aktif",
      icon: FolderKanban,
      color: "text-indigo-600 dark:text-indigo-400",
      bg: "bg-indigo-50 dark:bg-indigo-500/10",
    },
    {
      label: "Layanan Pajak",
      value: totalTaxServices,
      subtext: "Katalog layanan siap",
      icon: ShieldCheck,
      color: "text-teal-600 dark:text-teal-400",
      bg: "bg-teal-50 dark:bg-teal-500/10",
    },
    {
      label: "Total Staff",
      value: staffCount,
      subtext: "Staff & tim operasional",
      icon: Users,
      color: "text-violet-600 dark:text-violet-400",
      bg: "bg-violet-50 dark:bg-violet-500/10",
    },
    {
      label: "Task Berjalan",
      value: data.tasks.filter((t) => t.status !== "done").length,
      subtext: "Tugas sedang dikerjakan",
      icon: Clock3,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-50 dark:bg-amber-500/10",
    },
    {
      label: "Task Selesai",
      value: data.tasks.filter((t) => t.status === "done").length,
      subtext: "Tugas tuntas",
      icon: CheckCircle2,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-50 dark:bg-emerald-500/10",
    },
    {
      label: "Rata-rata Presensi",
      value: `${averageAttendance}%`,
      subtext: "Tingkat kehadiran tim",
      icon: CalendarCheck,
      color: "text-sky-600 dark:text-sky-400",
      bg: "bg-sky-50 dark:bg-sky-500/10",
    },
    {
      label: "Total Point",
      value: formattedTotalPoints,
      subtext: "Akumulasi point kinerja",
      icon: Medal,
      color: "text-rose-600 dark:text-rose-400",
      bg: "bg-rose-50 dark:bg-rose-500/10",
    },
  ];

  // Pie Data for Task Status
  const pieData = [
    { name: "Selesai (Done)", value: data.tasks.filter((w) => w.status === "done").length },
    {
      name: "Dikerjakan (In Progress)",
      value: data.tasks.filter((w) => w.status === "in_progress").length,
    },
    {
      name: "Menunggu (To Do)",
      value: data.tasks.filter((w) => w.status === "todo").length,
    },
  ].filter((d) => d.value > 0);

  return (
    <div className="space-y-6">
      {/* Clean Minimalist Header */}
      <motion.div
        initial={{ opacity: 0, y: -6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-1"
      >
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard Operasional
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            Ringkasan performa perpajakan dan operasional tim UMARA TAX.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-white/10 shadow-2xs">
            <Calendar className="h-3.5 w-3.5 text-slate-400" />
            {todayFormatted}
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-500/10 border border-emerald-200/60 dark:border-emerald-500/20 shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Sistem Aktif
          </span>
        </div>
      </motion.div>

      {/* 8 Clean Stat Cards (Symmetric 4 Columns x 2 Rows) */}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 lg:grid-cols-4">
        {stats.map((stat, i) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.04, duration: 0.35, ease: "easeOut" }}
          >
            <Card className="p-4 sm:p-4.5 rounded-xl border border-slate-200/80 dark:border-white/8 bg-white dark:bg-slate-900 shadow-2xs hover:shadow-xs transition-shadow duration-200 h-full flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                  {stat.label}
                </span>
                <div
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded-lg shrink-0",
                    stat.bg,
                  )}
                >
                  <stat.icon className={cn("h-4 w-4", stat.color)} />
                </div>
              </div>

              <div className="mt-2.5">
                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {stat.value}
                </p>
                <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 truncate">
                  {stat.subtext}
                </p>
              </div>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Charts Grid: All 5 Charts Visible Directly (Clean & Spacious) */}
      <div className="grid items-start gap-4 sm:gap-5 xl:grid-cols-2">
        {/* 1. Line Chart: Task Selesai Bulanan */}
        <ChartCard
          title="Task Selesai per Bulan"
          subtitle="Tren penyelesaian tugas operasional"
          delay={0}
        >
          <AreaChart
            data={data.analytics}
            margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
          >
            <defs>
              <linearGradient id="lineGradDone" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={PALETTE[0]} stopOpacity={0.2} />
                <stop offset="95%" stopColor={PALETTE[0]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridStyle} vertical={false} />
            <XAxis
              dataKey="month"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="natural"
              dataKey="done"
              name="Selesai"
              stroke={PALETTE[0]}
              strokeWidth={3}
              fill="url(#lineGradDone)"
              dot={{ r: 4, fill: "#fff", stroke: PALETTE[0], strokeWidth: 2 }}
              activeDot={{
                r: 6,
                fill: PALETTE[0],
                stroke: "#fff",
                strokeWidth: 2,
              }}
              {...lineAnimationProps}
            />
          </AreaChart>
        </ChartCard>

        {/* 2. Donut Pie: Status Task Pekerjaan */}
        <ChartCard
          title="Status Task Pekerjaan"
          subtitle="Distribusi status seluruh tugas aktif saat ini"
          delay={0.05}
        >
          <PieChart>
            <Pie
              data={pieData}
              dataKey="value"
              nameKey="name"
              outerRadius={100}
              innerRadius={60}
              paddingAngle={5}
              strokeWidth={0}
              {...animationProps}
              animationDuration={900}
            >
              {pieData.map((_, i) => (
                <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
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
        </ChartCard>

        {/* 3. Bar Chart: Kategori Layanan Pajak */}
        <ChartCard
          title="Kategori Layanan Pajak"
          subtitle="Distribusi jumlah layanan per kategori"
          delay={0.1}
        >
          <BarChart
            data={taxCategoryChart}
            margin={{ top: 8, right: 12, left: -16, bottom: 16 }}
          >
            <CartesianGrid {...gridStyle} vertical={false} />
            <XAxis
              dataKey="category"
              tick={{ ...axisTick, angle: -30, textAnchor: "end", height: 42 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              allowDecimals={false}
            />
            <Tooltip content={<CustomTooltip />} />
            <Bar
              dataKey="layanan"
              name="Jumlah Layanan"
              radius={[6, 6, 0, 0]}
              maxBarSize={48}
              {...animationProps}
            >
              {taxCategoryChart.map((_, i) => (
                <Cell
                  key={i}
                  fill={PALETTE[i % PALETTE.length]}
                  fillOpacity={0.88}
                />
              ))}
            </Bar>
          </BarChart>
        </ChartCard>

        {/* 4. Area Chart: Tren Point Staff */}
        <ChartCard
          title="Tren Point Staff"
          subtitle="Akumulasi point kinerja bulanan"
          delay={0.15}
        >
          <AreaChart
            data={data.analytics}
            margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
          >
            <defs>
              <linearGradient id="gradPointsMinimal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={PALETTE[2]} stopOpacity={0.22} />
                <stop offset="95%" stopColor={PALETTE[2]} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridStyle} vertical={false} />
            <XAxis
              dataKey="month"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
            />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} />
            <Tooltip content={<CustomTooltip />} />
            <Area
              type="natural"
              dataKey="points"
              name="Point"
              stroke={PALETTE[2]}
              strokeWidth={3}
              fill="url(#gradPointsMinimal)"
              dot={{ r: 4, fill: "#fff", stroke: PALETTE[2], strokeWidth: 2 }}
              activeDot={{
                r: 6,
                fill: PALETTE[2],
                stroke: "#fff",
                strokeWidth: 2,
              }}
              {...lineAnimationProps}
            />
          </AreaChart>
        </ChartCard>

        {/* 5. Radar Operasional (Lebar Penuh) */}
        <ChartCard
          title="Radar Keseimbangan Operasional"
          subtitle="Keseimbangan performa lintas 5 dimensi operasional"
          className="xl:col-span-2"
          delay={0.2}
        >
          <RadarChart
            cx="50%"
            cy="50%"
            outerRadius="72%"
            data={[
              { item: "Klien", score: data.clients.length },
              { item: "Staff", score: staffCount },
              { item: "Task", score: data.tasks.length },
              { item: "Presensi", score: data.attendance.length },
              {
                item: "Point",
                score: Math.max(
                  1,
                  Math.round(
                    data.users.reduce((s, u) => s + (u.points || 0), 0),
                  ),
                ),
              },
            ]}
          >
            <defs>
              <linearGradient id="radarGradMinimal" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={PALETTE[4]} stopOpacity={0.25} />
                <stop offset="100%" stopColor={PALETTE[4]} stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <PolarGrid stroke="#e2e8f0" strokeOpacity={0.7} />
            <PolarAngleAxis
              dataKey="item"
              tick={{ fontSize: 11, fill: "#64748b", fontWeight: 600 }}
            />
            <Radar
              dataKey="score"
              stroke={PALETTE[4]}
              fill="url(#radarGradMinimal)"
              strokeWidth={2.5}
              dot={{ r: 4, fill: "#fff", stroke: PALETTE[4], strokeWidth: 2 }}
              {...lineAnimationProps}
            />
            <Tooltip content={<CustomTooltip />} />
          </RadarChart>
        </ChartCard>
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, children, className, delay = 0 }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.2 + delay, duration: 0.4, ease: "easeOut" }}
      className={className}
    >
      <Card className="p-5 sm:p-5.5 rounded-xl border border-slate-200/80 dark:border-white/8 bg-white dark:bg-slate-900 shadow-2xs h-full">
        <div className="mb-4">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h2>
          {subtitle && (
            <p className="mt-0.5 text-xs text-slate-400 dark:text-slate-500">
              {subtitle}
            </p>
          )}
        </div>
        <div className="h-56 sm:h-64 lg:h-72 w-full min-w-0 min-h-0">
          <ResponsiveContainer width="100%" height="100%">
            {children}
          </ResponsiveContainer>
        </div>
      </Card>
    </motion.div>
  );
}
