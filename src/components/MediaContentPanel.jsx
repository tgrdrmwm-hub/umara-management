import { useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  ExternalLink,
  Film,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  getCurrentPayrollMonth,
  getPayrollCutoffRange,
} from "../utils/payrollCalculator";
import {
  createMediaContent,
  deleteMediaContent,
  fetchMediaContents,
  updateMediaContent,
} from "../services/mediaContents";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Input } from "./ui/Input";

const PLATFORMS = ["Instagram", "TikTok", "YouTube", "Website / Artikel", "Lainnya"];
const CONTENT_TYPES = ["Reels / Video", "Feed / Carousel", "Story", "Artikel", "Lainnya"];

function getRecentMonths(count = 12) {
  const now = new Date();
  const baseMonth = getCurrentPayrollMonth(now);
  const [baseY, baseM] = baseMonth.split("-").map(Number);
  const months = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(baseY, baseM - 1 - i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const label = d.toLocaleDateString("id-ID", { month: "long", year: "numeric" });
    months.push({ value, label });
  }
  return months;
}

function getEmptyForm() {
  return {
    contentDate: new Date().toISOString().slice(0, 10),
    platform: "Instagram",
    contentType: "Reels / Video",
    title: "",
    postUrl: "",
    status: "Tayang",
    notes: "",
  };
}

function formatShortDate(dateStr) {
  if (!dateStr) return "";
  const [y, m, d] = String(dateStr).split("-").map(Number);
  if (!y || !m || !d) return dateStr;
  return new Date(y, m - 1, d).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function MediaContentPanel({ user, canEdit = true }) {
  const monthOptions = useMemo(() => getRecentMonths(12), []);
  const [selectedMonth, setSelectedMonth] = useState(
    () => monthOptions[0]?.value || getCurrentPayrollMonth(),
  );
  const [items, setItems] = useState([]);
  const [dataSource, setDataSource] = useState("supabase");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(getEmptyForm);
  const [saving, setSaving] = useState(false);

  const cutoff = useMemo(
    () => getPayrollCutoffRange(selectedMonth),
    [selectedMonth],
  );

  async function loadItems() {
    setLoading(true);
    const res = await fetchMediaContents(user);
    setItems(res.items || []);
    setDataSource(res.source);
    setLoading(false);
  }

  useEffect(() => {
    void loadItems();
  }, [user?.id]);

  const filteredItems = useMemo(() => {
    if (!cutoff) return items;
    return items.filter(
      (item) =>
        item.contentDate &&
        item.contentDate >= cutoff.startDate &&
        item.contentDate <= cutoff.endDate,
    );
  }, [items, cutoff]);

  const stats = useMemo(() => {
    const tayang = filteredItems.filter((i) => i.status === "Tayang").length;
    const draft = filteredItems.filter((i) => i.status !== "Tayang").length;
    const byPlatform = {};
    filteredItems.forEach((i) => {
      byPlatform[i.platform] = (byPlatform[i.platform] || 0) + 1;
    });
    return { total: filteredItems.length, tayang, draft, byPlatform };
  }, [filteredItems]);

  function openAdd() {
    setEditingId(null);
    setForm(getEmptyForm());
    setShowForm(true);
  }

  function openEdit(item) {
    setEditingId(item.id);
    setForm({
      contentDate: item.contentDate || new Date().toISOString().slice(0, 10),
      platform: item.platform || "Instagram",
      contentType: item.contentType || "Reels / Video",
      title: item.title || "",
      postUrl: item.postUrl || "",
      status: item.status || "Tayang",
      notes: item.notes || "",
    });
    setShowForm(true);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (saving) return;
    if (!form.title.trim()) {
      toast.error("Judul / topik konten wajib diisi.");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateMediaContent(editingId, form);
        toast.success("Data konten berhasil diperbarui.");
      } else {
        await createMediaContent({
          ...form,
          userId: user?.id || null,
          staffName: user?.name || "Intan",
        });
        toast.success("Konten baru berhasil dicatat!");
      }
      setShowForm(false);
      setEditingId(null);
      setForm(getEmptyForm());
      await loadItems();
    } catch {
      toast.error("Gagal menyimpan data konten.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(item) {
    if (!window.confirm(`Hapus catatan konten "${item.title}"?`)) return;
    try {
      await deleteMediaContent(item.id);
      toast.success("Catatan konten dihapus.");
      await loadItems();
    } catch {
      toast.error("Gagal menghapus catatan konten.");
    }
  }

  return (
    <div className="space-y-4">
      {/* Header Periode Cutoff */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-white/8 dark:bg-white/4">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            <CalendarDays className="h-4 w-4 text-rose-500" />
            <span>Tracker Konten Media Umara Tax</span>
          </div>
          {cutoff && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Periode cutoff: {formatShortDate(cutoff.startDate)} –{" "}
              {formatShortDate(cutoff.endDate)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
          >
            {monthOptions.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
          {canEdit && (
            <Button type="button" size="sm" onClick={openAdd} className="gap-1 h-9 text-xs shrink-0">
              <Plus className="h-3.5 w-3.5" />
              <span>Tambah</span>
            </Button>
          )}
        </div>
      </div>

      {/* Ringkasan Angka (Acuan Bonus Manual Bu Uma) */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-rose-200/80 bg-rose-50/60 p-2.5 dark:border-rose-500/20 dark:bg-rose-500/10">
          <div className="text-[10px] font-medium text-rose-700 dark:text-rose-300">
            Total Konten
          </div>
          <div className="text-xl font-bold text-rose-700 dark:text-rose-200 tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-2.5 dark:border-emerald-500/20 dark:bg-emerald-500/10">
          <div className="text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
            Sudah Tayang
          </div>
          <div className="text-xl font-bold text-emerald-700 dark:text-emerald-200 tabular-nums">
            {stats.tayang}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-2.5 dark:border-amber-500/20 dark:bg-amber-500/10">
          <div className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
            Draft
          </div>
          <div className="text-xl font-bold text-amber-700 dark:text-amber-200 tabular-nums">
            {stats.draft}
          </div>
        </div>
      </div>

      {/* Rincian per Platform */}
      {Object.keys(stats.byPlatform).length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {Object.entries(stats.byPlatform).map(([platform, count]) => (
            <Badge key={platform} tone="slate" className="text-[10px] font-semibold">
              {platform}: {count}
            </Badge>
          ))}
        </div>
      )}

      {dataSource === "local" && (
        <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300">
          Mode penyimpanan sementara di browser. Jalankan SQL <code>create_media_contents_table.sql</code> agar data tersimpan ke database &amp; langsung terlihat oleh Owner.
        </div>
      )}

      {/* Form Tambah / Edit Konten */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3 dark:border-white/10 dark:bg-slate-800/50"
        >
          <div className="flex items-center justify-between">
            <div className="text-xs font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
              <Film className="h-3.5 w-3.5 text-rose-500" />
              <span>{editingId ? "Edit Konten" : "Catat Konten Baru"}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Tanggal Tayang *
              </label>
              <Input
                type="date"
                value={form.contentDate}
                onChange={(e) => setForm({ ...form, contentDate: e.target.value })}
                className="text-xs h-9"
                required
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Status
              </label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
              >
                <option value="Tayang">Tayang</option>
                <option value="Draft">Draft</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Platform
              </label>
              <select
                value={form.platform}
                onChange={(e) => setForm({ ...form, platform: e.target.value })}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
              >
                {PLATFORMS.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Jenis Konten
              </label>
              <select
                value={form.contentType}
                onChange={(e) => setForm({ ...form, contentType: e.target.value })}
                className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-slate-400 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
              >
                {CONTENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Judul / Topik Konten *
              </label>
              <Input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="cth: Edukasi Lapor SPT Tahunan via Coretax"
                className="text-xs h-9"
                required
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <label className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                Link Postingan <span className="text-slate-400 font-normal">(opsional, bukti tayang)</span>
              </label>
              <Input
                type="url"
                value={form.postUrl}
                onChange={(e) => setForm({ ...form, postUrl: e.target.value })}
                placeholder="https://www.instagram.com/reel/..."
                className="text-xs h-9"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowForm(false);
                setEditingId(null);
              }}
              className="text-xs h-8"
            >
              Batal
            </Button>
            <Button
              type="submit"
              size="sm"
              disabled={saving}
              loading={saving}
              className="text-xs h-8"
            >
              {editingId ? "Simpan Perubahan" : "Simpan Konten"}
            </Button>
          </div>
        </form>
      )}

      {/* Daftar Konten */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>Memuat daftar konten...</span>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          Belum ada konten tercatat pada periode ini.
        </div>
      ) : (
        <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
          {filteredItems.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs dark:border-white/10 dark:bg-slate-900/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </span>
                    <Badge
                      tone={item.status === "Tayang" ? "green" : "amber"}
                      className="text-[10px]"
                    >
                      {item.status}
                    </Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                    <span>{formatShortDate(item.contentDate)}</span>
                    <span>•</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {item.platform}
                    </span>
                    <span>•</span>
                    <span>{item.contentType}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {item.postUrl && (
                    <a
                      href={item.postUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg p-1.5 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-500/10"
                      title="Buka link postingan"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                  {canEdit && (
                    <>
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-indigo-600 dark:hover:bg-white/10 dark:hover:text-indigo-400"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-500/10 dark:hover:text-rose-400"
                        title="Hapus"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Rekap jumlah konten ini menjadi acuan bagi <strong>Bu Uma (Owner)</strong> untuk menambahkan bonus secara manual di halaman <strong>Gaji Staff (/payroll)</strong>.
      </p>
    </div>
  );
}
