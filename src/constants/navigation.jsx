import {
  Activity,
  BarChart3,
  BriefcaseBusiness,
  CalendarCheck,
  CalendarDays,
  ClipboardList,
  ClipboardCheck,
  FileSpreadsheet,
  LayoutDashboard,
  Medal,
  MonitorCheck,
  Settings,
  ShieldCheck,
  Users,
  FileText,
  UserCog,
  Wallet,
  FolderKanban,
  Scale,
} from "lucide-react";

export const navigation = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: LayoutDashboard,
  },
  {
    label: "Manajemen Klien",
    icon: BriefcaseBusiness,
    children: [
      { label: "Daftar Klien", href: "/clients", icon: BriefcaseBusiness },
      { label: "Monitoring Klien", href: "/client-monitoring", icon: MonitorCheck },
      {
        label: "Case Berjalan",
        href: "/client-cases?status=berjalan",
        icon: FolderKanban,
        status: "berjalan",
      },
      {
        label: "Case Close",
        href: "/client-cases?status=close",
        icon: FolderKanban,
        status: "close",
      },
      {
        label: "Legalitas",
        href: "/legalitas",
        icon: Scale,
      },
      {
        label: "SPT Tahunan",
        href: "/spt-tahunan",
        icon: FileSpreadsheet,
      },
    ],
  },
  {
    label: "Tugas & Jadwal",
    icon: ClipboardList,
    children: [
      { label: "Tugas Karyawan", href: "/tasks", icon: ClipboardList },
      { label: "Tugas Magang", href: "/intern-tasks", icon: FileText },
      { label: "Kalender Kegiatan", href: "/calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Staff & HR",
    icon: Users,
    children: [
      {
        label: "Data Staff",
        href: "/staff",
        icon: Users,
        roles: ["owner", "developer", "manager", "admin", "staff"],
      },
      { label: "Presensi", href: "/attendance", icon: CalendarCheck },
      { label: "Laporan Harian", href: "/daily-reports", icon: ClipboardCheck },
      { label: "Point Staff", href: "/points", icon: Medal },
      {
        label: "Gaji Staff",
        href: "/payroll",
        icon: Wallet,
        roles: ["owner", "developer", "manager", "admin"],
      },
    ],
  },
  {
    label: "Laporan & Analitik",
    icon: BarChart3,
    children: [
      {
        label: "Monitoring Aktivitas",
        href: "/monitoring",
        icon: Activity,
        roles: ["owner", "developer"],
      },
      {
        label: "Rekap Laporan",
        href: "/reports",
        icon: FileSpreadsheet,
        roles: ["owner", "developer", "manager", "admin"],
      },
    ],
  },
  {
    label: "Pengaturan & Master",
    icon: Settings,
    children: [
      { label: "Kategori & Layanan", href: "/tax", icon: ShieldCheck },
      {
        label: "Manajemen Users",
        href: "/users-management",
        icon: UserCog,
        roles: ["developer"],
      },
      {
        label: "Pengaturan Sistem",
        href: "/settings",
        icon: Settings,
        roles: ["owner", "developer"],
      },
    ],
  },
];

export const chartTabs = [
  { label: "Line", icon: BarChart3 },
  { label: "Bar", icon: BarChart3 },
  { label: "Pie", icon: BarChart3 },
  { label: "Area", icon: BarChart3 },
  { label: "Radar", icon: BarChart3 },
];
