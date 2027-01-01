import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  Plus,
  Search,
  X,
  Pencil,
  Trash2,
  Check,
  RotateCcw,
  Download,
  Eye,
  Calendar,
  User,
  FolderKanban,
  ChevronLeft,
  ChevronRight,
  MoveHorizontal,
  FileText,
  ExternalLink,
  CheckSquare,
  AlertTriangle,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { Input } from "../components/ui/Input";
import { Badge } from "../components/ui/Badge";
import { ConfirmModal } from "../components/ui/ConfirmModal";
import { useClientCases } from "../hooks/useClientCases";
import { uploadCaseInvoice } from "../services/clientCases";
import { useAppData } from "../hooks/useAppData";
import { useAuth } from "../hooks/useAuth";
import { taxServiceDefinitions } from "../constants/taxServices";

const TAX_LETTER_TYPES = [
  "SP2DK",
  "P2H / Pemeriksaan",
  "Pemberitahuan",
  "Imbauan",
  "STP",
  "SKP",
  "Keberatan",
  "Lainnya",
];

const LEGALITAS_LETTER_TYPES = [
  "Legalitas - Pembuatan Akta",
  "Legalitas - RUPS",
  "Legalitas - OSS",
];

const SPT_LETTER_TYPES = [
  "SPT Tahunan - OP",
  "SPT Tahunan - Badan",
];

const CHECKLIST_ITEMS = [
  { key: "skk", label: "SKK", desc: "Surat Kuasa Khusus" },
  { key: "ttd", label: "TTD", desc: "Tanda Tangan" },
  { key: "ba", label: "BA", desc: "Berita Acara" },
  { key: "sj", label: "SJ", desc: "Surat Jawaban" },
];

const LEGALITAS_CHECKLIST_ITEMS = [
  { key: "skk", label: "BERKAS", desc: "Dokumen & Syarat Klien" },
  { key: "ttd", label: "TTD", desc: "Tanda Tangan / Persetujuan" },
  { key: "ba", label: "PROSES", desc: "Drafting / Notaris / OSS" },
  { key: "sj", label: "TERBIT", desc: "Akta / SK / NIB Terbit" },
];

const SPT_CHECKLIST_ITEMS = [
  { key: "skk", label: "DATA", desc: "Dokumen & Laporan Keuangan" },
  { key: "ttd", label: "DRAFT", desc: "Drafting & Hitung Pajak" },
  { key: "ba", label: "BAYAR", desc: "Konfirmasi / Kode Billing" },
  { key: "sj", label: "LAPOR", desc: "E-Filing / BPE Terbit" },
];

const MAX_PDF_FILES = 15;
const MAX_PDF_SIZE_BYTES = 10 * 1024 * 1024; // 10MB per file

function parsePdfList(rawValue) {
  if (!rawValue) return [];
  if (Array.isArray(rawValue)) return rawValue.filter((x) => x && x.url);
  const str = String(rawValue).trim();
  if (!str) return [];
  if (str.startsWith("[")) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item, idx) =>
            typeof item === "string"
              ? { name: `Dokumen_${idx + 1}.pdf`, url: item }
              : item && item.url
                ? { name: item.name || `Dokumen_${idx + 1}.pdf`, url: item.url }
                : null,
          )
          .filter(Boolean);
      }
    } catch {
      // Fallback: treat as single URL string
    }
  }
  return [{ name: "Dokumen_1.pdf", url: str }];
}

function serializePdfList(list) {
  const clean = (list || []).filter((x) => x && x.url);
  if (clean.length === 0) return "";
  if (clean.length === 1 && clean[0].name === "Dokumen_1.pdf") return clean[0].url;
  return JSON.stringify(clean.map((x) => ({ name: x.name, url: x.url })));
}

function isLegalitasType(jenisSurat = "") {
  return String(jenisSurat || "").toLowerCase().startsWith("legalitas");
}

function isSptType(jenisSurat = "") {
  return String(jenisSurat || "").toLowerCase().startsWith("spt tahunan");
}

function getChecklistItems(jenisSurat = "") {
  if (isLegalitasType(jenisSurat)) return LEGALITAS_CHECKLIST_ITEMS;
  if (isSptType(jenisSurat)) return SPT_CHECKLIST_ITEMS;
  return CHECKLIST_ITEMS;
}

const emptyCaseForm = {
  nomor_surat: "",
  jenis_surat: "SP2DK",
  tahun_pajak: new Date().getFullYear().toString(),
  wajib_pajak: "",
  pic: "",
  tanggal: new Date().toISOString().split("T")[0],
  ar_name: "",
  skk: false,
  ttd: false,
  ba: false,
  sj: false,
  uraian: "",
  penyelesaian: "",
  invoice_url: "",
  status: "Case Berjalan",
};

export function ClientCasesPage({ mode = "tax" }) {
  const isLegalitasMode = mode === "legalitas";
  const isSptMode = mode === "spt";
  const isSpecialMode = isLegalitasMode || isSptMode;
  const activeLetterTypes = isLegalitasMode
    ? LEGALITAS_LETTER_TYPES
    : isSptMode
      ? SPT_LETTER_TYPES
      : TAX_LETTER_TYPES;
  const activeChecklistItems = isLegalitasMode
    ? LEGALITAS_CHECKLIST_ITEMS
    : isSptMode
      ? SPT_CHECKLIST_ITEMS
      : CHECKLIST_ITEMS;
  const { user } = useAuth();
  const { data: appData } = useAppData();
  const {
    cases,
    isLoading,
    isError,
    error,
    refetch,
    createCase,
    updateCase,
    deleteCase,
    isCreating,
    isUpdating,
    isDeleting,
  } = useClientCases();

  // URL Search Params: ?status=berjalan or ?status=close
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get("status");

  // Determine active status: "berjalan" (default) or "close"
  const isCloseView = statusParam === "close";

  // Search filter
  const [search, setSearch] = useState("");

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingCase, setEditingCase] = useState(null);
  const [formData, setFormData] = useState(emptyCaseForm);
  const [detailCase, setDetailCase] = useState(null);
  const [caseToDelete, setCaseToDelete] = useState(null);

  // Close Confirmation Modal State
  const [caseToClose, setCaseToClose] = useState(null);
  const [closingNote, setClosingNote] = useState("");
  const [autoMarkSj, setAutoMarkSj] = useState(true);
  const [isClosingAction, setIsClosingAction] = useState(false);

  // Layanan Checklist (Centang) States for Penyelesaian
  const [selectedServices, setSelectedServices] = useState([]);
  const [penyelesaianNotes, setPenyelesaianNotes] = useState("");
  const [serviceSearch, setServiceSearch] = useState("");
  const [filterServiceCategory, setFilterServiceCategory] = useState("ALL");

  // Layanan Checklist for Close Confirmation Modal
  const [selectedCloseServices, setSelectedCloseServices] = useState([]);
  const [closeServiceSearch, setCloseServiceSearch] = useState("");
  const [closeFilterCategory, setCloseFilterCategory] = useState("ALL");

  // Invoice Upload States (Multiple PDF, maks 15 file @ 10MB)
  const [invoiceFiles, setInvoiceFiles] = useState([]);
  const [closeInvoiceFiles, setCloseInvoiceFiles] = useState([]);
  const [isUploadingInvoice, setIsUploadingInvoice] = useState(false);

  function handleInvoiceFileChange(e, isCloseModal = false) {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;

    const existingCount = isCloseModal
      ? parsePdfList(caseToClose?.invoice_url).length + closeInvoiceFiles.length
      : parsePdfList(formData.invoice_url).length + invoiceFiles.length;

    const validFiles = [];
    for (const file of picked) {
      const isPdf =
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
        toast.error(`"${file.name}" bukan file PDF (.pdf) — dilewati.`);
        continue;
      }
      if (file.size > MAX_PDF_SIZE_BYTES) {
        toast.error(`"${file.name}" melebihi batas 10MB — dilewati.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) {
      e.target.value = "";
      return;
    }

    const availableSlots = Math.max(0, MAX_PDF_FILES - existingCount);
    if (availableSlots === 0) {
      toast.error(`Maksimal ${MAX_PDF_FILES} file PDF per kasus.`);
      e.target.value = "";
      return;
    }

    const toAdd = validFiles.slice(0, availableSlots);
    if (validFiles.length > availableSlots) {
      toast.warning(`Hanya ${availableSlots} file ditambahkan (batas maks ${MAX_PDF_FILES} PDF).`);
    }

    if (isCloseModal) {
      setCloseInvoiceFiles((prev) => [...prev, ...toAdd]);
    } else {
      setInvoiceFiles((prev) => [...prev, ...toAdd]);
    }
    toast.success(`${toAdd.length} file PDF siap diunggah.`);
    e.target.value = "";
  }

  const serviceCategories = useMemo(() => {
    if (!appData?.taxServices || appData.taxServices.length === 0) {
      return taxServiceDefinitions;
    }
    const grouped = appData.taxServices.reduce((acc, service) => {
      const cat = service.category || "Lainnya";
      if (!acc[cat]) acc[cat] = [];
      acc[cat].push({ name: service.name, basePoints: service.basePoints });
      return acc;
    }, {});
    return Object.entries(grouped).map(([category, services]) => ({
      category,
      services,
    }));
  }, [appData?.taxServices]);

  const allServicesList = useMemo(() => {
    const list = [];
    serviceCategories.forEach((g) => {
      g.services.forEach((s) => {
        list.push({ name: s.name, category: g.category });
      });
    });
    return list;
  }, [serviceCategories]);

  const displayedServices = useMemo(() => {
    return allServicesList.filter((s) => {
      if (filterServiceCategory !== "ALL" && s.category !== filterServiceCategory) {
        return false;
      }
      if (serviceSearch.trim()) {
        const q = serviceSearch.toLowerCase().trim();
        return (
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allServicesList, filterServiceCategory, serviceSearch]);

  const displayedCloseServices = useMemo(() => {
    return allServicesList.filter((s) => {
      if (closeFilterCategory !== "ALL" && s.category !== closeFilterCategory) {
        return false;
      }
      if (closeServiceSearch.trim()) {
        const q = closeServiceSearch.toLowerCase().trim();
        return (
          s.name.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [allServicesList, closeFilterCategory, closeServiceSearch]);

  function toggleService(serviceName) {
    setSelectedServices((prev) =>
      prev.includes(serviceName)
        ? prev.filter((s) => s !== serviceName)
        : [...prev, serviceName]
    );
  }

  function toggleCloseService(serviceName) {
    setSelectedCloseServices((prev) =>
      prev.includes(serviceName)
        ? prev.filter((s) => s !== serviceName)
        : [...prev, serviceName]
    );
  }

  // Reopen Confirmation Modal State
  const [caseToReopen, setCaseToReopen] = useState(null);
  const [isReopeningAction, setIsReopeningAction] = useState(false);

  // Drag-to-scroll state (geser tabel pakai klik kiri tahan)
  const tableContainerRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeftPos, setScrollLeftPos] = useState(0);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollPosition = useCallback(() => {
    if (tableContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = tableContainerRef.current;
      setCanScrollLeft(scrollLeft > 5);
      setCanScrollRight(scrollLeft < scrollWidth - clientWidth - 5);
    }
  }, []);

  useEffect(() => {
    checkScrollPosition();
    const handleResize = () => checkScrollPosition();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [checkScrollPosition, cases]);

  useEffect(() => {
    const handleGlobalMouseUp = () => {
      setIsDragging(false);
    };
    window.addEventListener("mouseup", handleGlobalMouseUp);
    return () => window.removeEventListener("mouseup", handleGlobalMouseUp);
  }, []);

  const handleMouseDown = (e) => {
    // Jangan drag jika yang diklik adalah tombol, input, link, atau modal
    if (e.target.closest("button, a, input, select, textarea, .no-drag")) return;
    setIsDragging(true);
    setStartX(e.pageX - (tableContainerRef.current?.offsetLeft || 0));
    setScrollLeftPos(tableContainerRef.current?.scrollLeft || 0);
  };

  const handleMouseMove = (e) => {
    if (!isDragging || !tableContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - (tableContainerRef.current.offsetLeft || 0);
    const walk = (x - startX) * 1.5; // drag multiplier
    tableContainerRef.current.scrollLeft = scrollLeftPos - walk;
    checkScrollPosition();
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const scrollTable = (direction) => {
    if (tableContainerRef.current) {
      tableContainerRef.current.scrollBy({
        left: direction === "left" ? -300 : 300,
        behavior: "smooth",
      });
      setTimeout(checkScrollPosition, 350);
    }
  };

  // Suggestions for Form
  const clientOptions = useMemo(() => {
    const list = (appData?.clients || []).map((c) => c.name).filter(Boolean);
    return Array.from(new Set(list)).sort();
  }, [appData?.clients]);

  const picOptions = useMemo(() => {
    const fromUsers = (appData?.users || []).map((u) => u.name).filter(Boolean);
    const fromCases = cases.map((c) => c.pic).filter(Boolean);
    return Array.from(new Set([...fromUsers, ...fromCases])).sort();
  }, [appData?.users, cases]);

  // Filtered List based on mode (Tax vs Legalitas), status view, and search
  const filteredCases = useMemo(() => {
    return cases.filter((item) => {
      // Mode separation: Legalitas vs SPT Tahunan vs Tax Cases (SP2DK etc.)
      const itemIsLegalitas = isLegalitasType(item.jenis_surat);
      const itemIsSpt = isSptType(item.jenis_surat);
      if (isLegalitasMode && !itemIsLegalitas) return false;
      if (isSptMode && !itemIsSpt) return false;
      if (!isSpecialMode && (itemIsLegalitas || itemIsSpt)) return false;

      // Status filter
      if (isCloseView && item.status !== "Case Close") return false;
      if (!isCloseView && item.status === "Case Close") return false;

      // Search query
      if (search.trim()) {
        const q = search.toLowerCase();
        const matchSurat = item.nomor_surat?.toLowerCase().includes(q);
        const matchWP = item.wajib_pajak?.toLowerCase().includes(q);
        const matchPic = item.pic?.toLowerCase().includes(q);
        const matchAr = item.ar_name?.toLowerCase().includes(q);
        const matchJenis = item.jenis_surat?.toLowerCase().includes(q);
        const matchTahun = item.tahun_pajak?.toLowerCase().includes(q);
        const matchUraian = item.uraian?.toLowerCase().includes(q);
        const matchPenyelesaian = item.penyelesaian?.toLowerCase().includes(q);
        if (
          !matchSurat &&
          !matchWP &&
          !matchPic &&
          !matchAr &&
          !matchJenis &&
          !matchTahun &&
          !matchUraian &&
          !matchPenyelesaian
        ) {
          return false;
        }
      }

      return true;
    });
  }, [cases, isCloseView, search]);

  // Quick toggle for checklist columns: SKK, TTD, BA, SJ
  async function handleToggleChecklist(item, key) {
    const nextVal = !item[key];
    const updates = { [key]: nextVal };

    // If staff checks SJ, open close confirmation modal
    if (key === "sj" && nextVal && item.status === "Case Berjalan") {
      handlePromptClose(item);
      return;
    }

    try {
      await updateCase({ id: item.id, updates });
      toast.success(`${key.toUpperCase()} diperbarui untuk ${item.nomor_surat}`);
    } catch (err) {
      toast.error(`Gagal mengubah ${key.toUpperCase()}: ${err?.message || "Terjadi kesalahan"}`);
    }
  }

  // Open Close Confirmation Modal
  function handlePromptClose(item) {
    setCaseToClose(item);
    setCloseInvoiceFiles([]);
    setCloseServiceSearch("");
    setCloseFilterCategory("ALL");
    setAutoMarkSj(true);

    const rawPenyelesaian = item.penyelesaian || "";
    let parsedServices = [];
    let parsedNotes = rawPenyelesaian;

    const bracketMatch = rawPenyelesaian.match(/^\[(.*?)\]\s*(.*)$/s);
    if (bracketMatch) {
      parsedServices = bracketMatch[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      parsedNotes = bracketMatch[2] || "";
    } else {
      parsedServices = allServicesList
        .map((s) => s.name)
        .filter((name) => rawPenyelesaian.includes(name));
    }

    setSelectedCloseServices(parsedServices);
    setClosingNote(parsedNotes);
  }

  // Execute Case Close Confirmation
  async function handleConfirmCloseCase() {
    if (!caseToClose) return;
    try {
      setIsClosingAction(true);
      const existingPdfs = parsePdfList(caseToClose.invoice_url);
      if (closeInvoiceFiles.length > 0) {
        toast.info(`Mengunggah ${closeInvoiceFiles.length} file PDF...`);
        for (const file of closeInvoiceFiles) {
          const uploadedUrl = await uploadCaseInvoice(file, caseToClose.id);
          existingPdfs.push({ name: file.name, url: uploadedUrl });
        }
      }
      const finalInvoiceUrl = serializePdfList(existingPdfs);

      let finalPenyelesaian = closingNote.trim();
      if (selectedCloseServices.length > 0) {
        const srvPrefix = `[${selectedCloseServices.join(", ")}]`;
        finalPenyelesaian = finalPenyelesaian
          ? `${srvPrefix} ${finalPenyelesaian}`
          : selectedCloseServices.join(", ");
      }

      const updates = {
        status: "Case Close",
        closed_at: new Date().toISOString(),
        penyelesaian: finalPenyelesaian || caseToClose.penyelesaian,
        invoice_url: finalInvoiceUrl,
      };
      if (autoMarkSj) {
        updates.sj = true;
      }

      await updateCase({
        id: caseToClose.id,
        updates,
      });

      toast.success(`Kasus ${caseToClose.nomor_surat} berhasil ditutup (Case Close).`);
      setCaseToClose(null);
      setCloseInvoiceFiles([]);
      if (detailCase && detailCase.id === caseToClose.id) {
        setDetailCase({ ...detailCase, ...updates });
      }
    } catch (err) {
      toast.error(`Gagal menutup kasus: ${err?.message || "Terjadi kesalahan"}`);
    } finally {
      setIsClosingAction(false);
    }
  }

  // Execute Reopen Case Confirmation
  async function handleConfirmReopenCase() {
    if (!caseToReopen) return;
    try {
      setIsReopeningAction(true);
      const updates = {
        status: "Case Berjalan",
        closed_at: null,
      };

      await updateCase({
        id: caseToReopen.id,
        updates,
      });

      toast.success(`Kasus ${caseToReopen.nomor_surat} dibuka kembali ke Case Berjalan.`);
      setCaseToReopen(null);
      if (detailCase && detailCase.id === caseToReopen.id) {
        setDetailCase({ ...detailCase, ...updates });
      }
    } catch (err) {
      toast.error(`Gagal membuka kasus: ${err?.message || "Terjadi kesalahan"}`);
    } finally {
      setIsReopeningAction(false);
    }
  }

  // Open Form Modal
  function handleOpenForm(caseToEdit = null) {
    setInvoiceFiles([]);
    setServiceSearch("");
    setFilterServiceCategory("ALL");

    if (caseToEdit) {
      setEditingCase(caseToEdit);
      const rawPenyelesaian = caseToEdit.penyelesaian || "";
      let parsedServices = [];
      let parsedNotes = rawPenyelesaian;

      const bracketMatch = rawPenyelesaian.match(/^\[(.*?)\]\s*(.*)$/s);
      if (bracketMatch) {
        parsedServices = bracketMatch[1]
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean);
        parsedNotes = bracketMatch[2] || "";
      } else {
        parsedServices = allServicesList
          .map((s) => s.name)
          .filter((name) => rawPenyelesaian.includes(name));
      }

      setSelectedServices(parsedServices);
      setPenyelesaianNotes(parsedNotes);

      setFormData({
        nomor_surat: caseToEdit.nomor_surat || "",
        jenis_surat: caseToEdit.jenis_surat || "SP2DK",
        tahun_pajak: caseToEdit.tahun_pajak || "",
        wajib_pajak: caseToEdit.wajib_pajak || "",
        pic: caseToEdit.pic || "",
        tanggal: caseToEdit.tanggal || new Date().toISOString().split("T")[0],
        ar_name: caseToEdit.ar_name || "",
        skk: Boolean(caseToEdit.skk),
        ttd: Boolean(caseToEdit.ttd),
        ba: Boolean(caseToEdit.ba),
        sj: Boolean(caseToEdit.sj),
        uraian: caseToEdit.uraian || "",
        penyelesaian: rawPenyelesaian,
        invoice_url: caseToEdit.invoice_url || "",
        status: caseToEdit.status || "Case Berjalan",
      });
    } else {
      setEditingCase(null);
      setSelectedServices([]);
      setPenyelesaianNotes("");
      setFormData({
        ...emptyCaseForm,
        jenis_surat: isLegalitasMode
          ? LEGALITAS_LETTER_TYPES[0]
          : isSptMode
            ? SPT_LETTER_TYPES[0]
            : "SP2DK",
        status: isCloseView ? "Case Close" : "Case Berjalan",
        pic: user?.name || user?.email || "",
      });
    }
    setIsFormModalOpen(true);
  }

  // Submit Form
  async function handleSubmitForm(e) {
    e.preventDefault();
    if (!formData.nomor_surat.trim()) {
      toast.error("Nomor Surat wajib diisi.");
      return;
    }
    if (!formData.wajib_pajak.trim()) {
      toast.error("Wajib Pajak (Klien) wajib diisi.");
      return;
    }

    try {
      setIsUploadingInvoice(true);
      const existingPdfs = parsePdfList(formData.invoice_url);
      if (invoiceFiles.length > 0) {
        toast.info(`Mengunggah ${invoiceFiles.length} file PDF...`);
        const uploadTargetId = editingCase?.id || `case_${Date.now()}`;
        for (const file of invoiceFiles) {
          const uploadedUrl = await uploadCaseInvoice(file, uploadTargetId);
          existingPdfs.push({ name: file.name, url: uploadedUrl });
        }
      }
      const finalInvoiceUrl = serializePdfList(existingPdfs);

      let finalPenyelesaian = penyelesaianNotes.trim();
      if (selectedServices.length > 0) {
        const srvPrefix = `[${selectedServices.join(", ")}]`;
        finalPenyelesaian = finalPenyelesaian
          ? `${srvPrefix} ${finalPenyelesaian}`
          : selectedServices.join(", ");
      }

      const payload = {
        ...formData,
        penyelesaian: finalPenyelesaian,
        invoice_url: finalInvoiceUrl,
      };

      if (editingCase) {
        await updateCase({
          id: editingCase.id,
          updates: payload,
        });
        toast.success(`Data kasus ${formData.nomor_surat} berhasil disimpan.`);
      } else {
        await createCase({
          ...payload,
          created_by: user?.name || user?.email || "Staff",
        });
        toast.success(`Kasus baru ${formData.nomor_surat} berhasil ditambahkan.`);
      }
      setIsFormModalOpen(false);
      setEditingCase(null);
      setInvoiceFiles([]);
    } catch (err) {
      toast.error(`Gagal menyimpan: ${err?.message || "Terjadi kesalahan"}`);
    } finally {
      setIsUploadingInvoice(false);
    }
  }

  // Delete
  async function handleConfirmDelete() {
    if (!caseToDelete) return;
    try {
      await deleteCase(caseToDelete.id);
      toast.success(`Kasus ${caseToDelete.nomor_surat} berhasil dihapus.`);
      setCaseToDelete(null);
    } catch (err) {
      toast.error(`Gagal menghapus data kasus: ${err?.message || "Terjadi kesalahan"}`);
    }
  }

  // Export CSV
  function handleExportCsv() {
    if (!filteredCases.length) {
      toast.error("Tidak ada data untuk diekspor.");
      return;
    }

    const headers = [
      "No",
      "Nomor Surat",
      "Jenis Surat",
      "Tahun Pajak",
      "Wajib Pajak",
      "PIC",
      "Tanggal",
      "SKK",
      "TTD",
      "BA",
      "SJ",
      "Uraian",
      "Penyelesaian",
      "Invoice URL",
      "Status",
    ];

    const rows = filteredCases.map((item, idx) => [
      idx + 1,
      `"${(item.nomor_surat || "").replace(/"/g, '""')}"`,
      `"${(item.jenis_surat || "").replace(/"/g, '""')}"`,
      `"${(item.tahun_pajak || "").replace(/"/g, '""')}"`,
      `"${(item.wajib_pajak || "").replace(/"/g, '""')}"`,
      `"${(item.pic || "").replace(/"/g, '""')}"`,
      item.tanggal || "",
      item.skk ? "V" : "-",
      item.ttd ? "V" : "-",
      item.ba ? "V" : "-",
      item.sj ? "V" : "-",
      `"${(item.uraian || "").replace(/"/g, '""')}"`,
      `"${(item.penyelesaian || "").replace(/"/g, '""')}"`,
      `"${(item.invoice_url || "").replace(/"/g, '""')}"`,
      item.status || "Case Berjalan",
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8," +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `Umara_Cases_${isCloseView ? "Close" : "Berjalan"}_${new Date().toISOString().split("T")[0]}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("File CSV berhasil diunduh.");
  }

  return (
    <div className="space-y-4 pb-12">
      {/* Header Bersih & Ringkas */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-sm ${
              isCloseView ? "bg-emerald-600" : "bg-blue-600"
            }`}
          >
            <FolderKanban className="h-5 w-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {isLegalitasMode
                  ? isCloseView
                    ? "Legalitas — Selesai"
                    : "Legalitas — Berjalan"
                  : isSptMode
                    ? isCloseView
                      ? "SPT Tahunan — Selesai"
                      : "SPT Tahunan — Berjalan"
                    : isCloseView
                      ? "Case Close"
                      : "Case Berjalan"}
              </h1>
              <Badge tone={isCloseView ? "green" : "blue"} className="text-[10px] font-bold">
                {filteredCases.length}{" "}
                {isLegalitasMode ? "Legalitas" : isSptMode ? "SPT" : "Kasus"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isLegalitasMode
                ? "Layanan Legalitas terpisah (Pembuatan Akta, RUPS & OSS) dengan alur ceklist BERKAS, TTD, PROSES, TERBIT."
                : isSptMode
                  ? "Monitoring SPT Tahunan OP & Badan (periode Januari – Mei) dengan alur ceklist DATA, DRAFT, BAYAR, LAPOR."
                  : isCloseView
                    ? "Daftar berkas kasus surat pajak yang sudah selesai / tuntas ditangani."
                    : "Daftar berkas surat masuk KPP yang sedang aktif diproses staf."}
            </p>
            {isSpecialMode && (
              <div className="mt-2 inline-flex rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setSearchParams({ status: "berjalan" })}
                  className={`rounded-md px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    !isCloseView
                      ? "bg-white text-blue-700 shadow-xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  Berjalan
                </button>
                <button
                  type="button"
                  onClick={() => setSearchParams({ status: "close" })}
                  className={`rounded-md px-3 py-1 text-[11px] font-semibold transition cursor-pointer ${
                    isCloseView
                      ? "bg-white text-emerald-700 shadow-xs dark:bg-slate-700 dark:text-white"
                      : "text-slate-600 hover:text-slate-900 dark:text-slate-400"
                  }`}
                >
                  Selesai
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={handleExportCsv}
            className="gap-1.5 h-8 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export CSV</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => handleOpenForm()}
            className="gap-1.5 bg-blue-600 hover:bg-blue-700 text-white shadow-sm h-8 text-xs"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Tambah Kasus</span>
          </Button>
        </div>
      </div>

      {/* SEARCH BAR (Hanya Search) */}
      <div className="relative">
        <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
        <Input
          type="text"
          placeholder="Cari nomor surat, jenis surat, wajib pajak, PIC, AR, uraian, penyelesaian..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9 h-9 text-xs bg-white dark:bg-slate-900 border-slate-200 dark:border-white/10"
        />
        {search && (
          <button
            type="button"
            onClick={() => setSearch("")}
            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* TABEL DATA KASUS */}
      {isLoading ? (
        <Card className="p-10 text-center text-slate-400">
          <Clock className="h-7 w-7 mx-auto animate-spin mb-2 text-blue-500" />
          <p className="text-xs">Memuat data kasus...</p>
        </Card>
      ) : isError ? (
        <Card className="p-8 text-center border-rose-200 dark:border-rose-900/50 bg-rose-50/40 dark:bg-rose-950/10">
          <div className="flex h-10 w-10 mx-auto items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-900/40 dark:text-rose-400">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h3 className="mt-2.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
            Gagal Memuat Data Kasus dari Database
          </h3>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 max-w-lg mx-auto">
            {error?.code === "PGRST205" || error?.code === "42P01"
              ? "Tabel public.client_cases belum tersedia di Supabase. Jalankan skrip supabase/create_client_cases_table.sql di Supabase SQL Editor untuk mengaktifkan fitur ini."
              : error?.message || "Terjadi kesalahan saat mengambil data kasus dari Supabase."}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => refetch()}
            className="mt-4 gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Coba Lagi</span>
          </Button>
        </Card>
      ) : filteredCases.length === 0 ? (
        <Card className="p-10 text-center border-dashed">
          <div className="flex h-10 w-10 mx-auto items-center justify-center rounded-full bg-slate-100 text-slate-400 dark:bg-slate-800">
            <FolderKanban className="h-5 w-5" />
          </div>
          <h3 className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
            {search ? "Tidak Ada Hasil Pencarian" : "Belum Ada Data Kasus"}
          </h3>
          <p className="mt-0.5 text-[11px] text-slate-500 max-w-sm mx-auto">
            {search
              ? "Tidak ditemukan data yang cocok dengan kata kunci pencarian."
              : isCloseView
                ? "Belum ada berkas kasus yang diselesaikan (Case Close)."
                : "Klik tombol '+ Tambah Kasus' untuk mulai mencatat surat masuk."}
          </p>
        </Card>
      ) : (
        <Card className="overflow-hidden border-slate-200/80 dark:border-white/10 shadow-xs relative">
          {/* Baris Navigasi Scroll & Petunjuk Geser */}
          <div className="flex items-center justify-between px-3 py-1.5 border-b border-slate-100 dark:border-white/5 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] text-slate-500">
            <div className="flex items-center gap-1.5 font-medium">
              <MoveHorizontal className="h-3.5 w-3.5 text-blue-500 shrink-0" />
              <span>Geser tabel: <strong>klik kiri tahan lalu geser mouse</strong> ke samping</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => scrollTable("left")}
                disabled={!canScrollLeft}
                className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition flex items-center gap-0.5 text-[10px]"
                title="Geser ke Kiri"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Kiri</span>
              </button>
              <button
                type="button"
                onClick={() => scrollTable("right")}
                disabled={!canScrollRight}
                className="p-1 rounded text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/10 disabled:opacity-25 disabled:pointer-events-none transition flex items-center gap-0.5 text-[10px]"
                title="Geser ke Kanan"
              >
                <span>Kanan</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            ref={tableContainerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
            onScroll={checkScrollPosition}
            className={`overflow-x-auto relative select-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/90 font-semibold text-slate-700 dark:border-white/10 dark:bg-slate-800/80 dark:text-slate-200">
                  <th className="py-2.5 px-2.5 w-10 text-center font-bold">No</th>
                  <th className="py-2.5 px-3 min-w-[190px]">Nomor Surat</th>
                  <th className="py-2.5 px-3 min-w-[110px]">Jenis Surat</th>
                  <th className="py-2.5 px-2.5 min-w-[90px] text-center">Tahun Pajak</th>
                  <th className="py-2.5 px-3 min-w-[180px]">Wajib Pajak</th>
                  <th className="py-2.5 px-3 min-w-[110px]">PIC</th>
                  <th className="py-2.5 px-3 min-w-[100px]">Tanggal</th>
                  {activeChecklistItems.map((chk, idx) => (
                    <th
                      key={chk.key}
                      className={`py-2.5 px-2 text-center ${
                        isSpecialMode ? "min-w-[60px]" : "w-12"
                      } bg-indigo-50/60 dark:bg-indigo-950/20 ${
                        idx === 0 ? "border-l border-slate-200 dark:border-white/10" : ""
                      } ${
                        idx === activeChecklistItems.length - 1
                          ? "border-r border-slate-200 dark:border-white/10"
                          : ""
                      }`}
                      title={chk.desc}
                    >
                      {chk.label}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 min-w-[220px]">Uraian</th>
                  <th className="py-2.5 px-3 min-w-[220px]">Penyelesaian</th>
                  <th className="py-2.5 px-2.5 text-center min-w-[85px]">Invoice</th>
                  <th className="py-2.5 px-2.5 min-w-[120px] text-center">Status</th>
                  <th className="py-2.5 px-2.5 w-16 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {filteredCases.map((item, index) => {
                  const isClosed = item.status === "Case Close";

                  return (
                    <tr
                      key={item.id}
                      className={`group hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors ${
                        isClosed ? "bg-slate-50/40 dark:bg-slate-900/40 opacity-90" : ""
                      }`}
                    >
                      {/* No */}
                      <td className="py-2.5 px-2.5 text-center font-mono text-slate-400">
                        {index + 1}
                      </td>

                      {/* Nomor Surat */}
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 text-xs">
                          {item.nomor_surat}
                        </div>
                        {item.ar_name && (
                          <div className="text-[11px] text-blue-600 dark:text-blue-400 font-medium mt-0.5">
                            <span className="text-slate-400">AR:</span> {item.ar_name}
                          </div>
                        )}
                      </td>

                      {/* Jenis Surat */}
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold bg-blue-50 text-blue-700 ring-1 ring-blue-600/20 dark:bg-blue-500/10 dark:text-blue-300">
                          {item.jenis_surat}
                        </span>
                      </td>

                      {/* Tahun Pajak */}
                      <td className="py-2.5 px-2.5 text-center font-medium text-slate-700 dark:text-slate-300">
                        {item.tahun_pajak || "-"}
                      </td>

                      {/* Wajib Pajak */}
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {item.wajib_pajak}
                        </div>
                      </td>

                      {/* PIC */}
                      <td className="py-2.5 px-3">
                        <Badge tone="purple" className="text-[11px]">
                          <User className="h-3 w-3" />
                          <span>{item.pic || "Unassigned"}</span>
                        </Badge>
                      </td>

                      {/* Tanggal */}
                      <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-slate-400" />
                          <span>{item.tanggal || "-"}</span>
                        </div>
                      </td>

                      {/* SKK */}
                      <td className="py-2.5 px-2 text-center bg-indigo-50/30 dark:bg-indigo-950/10 border-l border-slate-200 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(item, "skk")}
                          title={`SKK: ${item.skk ? "Sudah Ada" : "Belum Ada"} (Klik untuk ubah)`}
                          className={`h-6 w-6 mx-auto rounded flex items-center justify-center transition-all ${
                            item.skk
                              ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-500/20"
                              : "bg-slate-200 text-slate-400 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-500"
                          }`}
                        >
                          {item.skk ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            <span className="text-[10px] font-bold">-</span>
                          )}
                        </button>
                      </td>

                      {/* TTD */}
                      <td className="py-2.5 px-2 text-center bg-indigo-50/30 dark:bg-indigo-950/10">
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(item, "ttd")}
                          title={`TTD: ${item.ttd ? "Sudah TTD" : "Belum TTD"} (Klik untuk ubah)`}
                          className={`h-6 w-6 mx-auto rounded flex items-center justify-center transition-all ${
                            item.ttd
                              ? "bg-indigo-600 text-white shadow-sm ring-2 ring-indigo-500/20"
                              : "bg-slate-200 text-slate-400 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-500"
                          }`}
                        >
                          {item.ttd ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            <span className="text-[10px] font-bold">-</span>
                          )}
                        </button>
                      </td>

                      {/* BA */}
                      <td className="py-2.5 px-2 text-center bg-indigo-50/30 dark:bg-indigo-950/10">
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(item, "ba")}
                          title={`BA: ${item.ba ? "Sudah BA" : "Belum BA"} (Klik untuk ubah)`}
                          className={`h-6 w-6 mx-auto rounded flex items-center justify-center transition-all ${
                            item.ba
                              ? "bg-purple-600 text-white shadow-sm ring-2 ring-purple-500/20"
                              : "bg-slate-200 text-slate-400 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-500"
                          }`}
                        >
                          {item.ba ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            <span className="text-[10px] font-bold">-</span>
                          )}
                        </button>
                      </td>

                      {/* SJ */}
                      <td className="py-2.5 px-2 text-center bg-indigo-50/30 dark:bg-indigo-950/10 border-r border-slate-200 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => handleToggleChecklist(item, "sj")}
                          title={`SJ: ${item.sj ? "Sudah Terbit" : "Belum Terbit"} (Klik untuk ubah)`}
                          className={`h-6 w-6 mx-auto rounded flex items-center justify-center transition-all ${
                            item.sj
                              ? "bg-teal-600 text-white shadow-sm ring-2 ring-teal-500/20"
                              : "bg-slate-200 text-slate-400 hover:bg-slate-300 dark:bg-slate-700 dark:text-slate-500"
                          }`}
                        >
                          {item.sj ? (
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          ) : (
                            <span className="text-[10px] font-bold">-</span>
                          )}
                        </button>
                      </td>

                      {/* Uraian */}
                      <td className="py-2.5 px-3">
                        <div
                          onClick={() => setDetailCase(item)}
                          className="cursor-pointer max-w-xs group-hover:text-blue-600 dark:group-hover:text-blue-400"
                        >
                          <p className="line-clamp-2 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed">
                            {item.uraian || "-"}
                          </p>
                        </div>
                      </td>

                      {/* Penyelesaian */}
                      <td className="py-2.5 px-3">
                        <div
                          onClick={() => setDetailCase(item)}
                          className="cursor-pointer max-w-xs group-hover:text-emerald-600 dark:group-hover:text-emerald-400"
                        >
                          <p className="line-clamp-2 text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                            {item.penyelesaian || "-"}
                          </p>
                        </div>
                      </td>

                      {/* Invoice / Dokumen PDF */}
                      <td className="py-2.5 px-2.5 text-center">
                        {(() => {
                          const pdfs = parsePdfList(item.invoice_url);
                          if (pdfs.length === 0) {
                            return (
                              <span className="text-[11px] text-slate-300 dark:text-slate-600">—</span>
                            );
                          }
                          if (pdfs.length === 1) {
                            return (
                              <a
                                href={pdfs[0].url}
                                target="_blank"
                                rel="noreferrer"
                                title={pdfs[0].name || "Buka PDF"}
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40 transition-colors shadow-2xs"
                              >
                                <FileText className="h-3 w-3" />
                                <span>PDF</span>
                              </a>
                            );
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => setDetailCase(item)}
                              title={`Lihat ${pdfs.length} file PDF`}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/40 dark:text-rose-300 border border-rose-200 dark:border-rose-900/40 transition-colors shadow-2xs cursor-pointer"
                            >
                              <FileText className="h-3 w-3" />
                              <span>{pdfs.length} PDF</span>
                            </button>
                          );
                        })()}
                      </td>

                      {/* Status & Konfirmasi */}
                      <td className="py-2.5 px-2.5 text-center">
                        {isClosed ? (
                          <div className="flex flex-col items-center gap-1">
                            <Badge tone="green" className="text-[10px] font-semibold gap-1">
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Case Close</span>
                            </Badge>
                            <button
                              type="button"
                              onClick={() => setCaseToReopen(item)}
                              className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition"
                              title="Buka kembali ke Case Berjalan"
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              <span>Buka Kembali</span>
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-col items-center gap-1">
                            <Badge tone="blue" className="text-[10px] font-semibold">
                              Case Berjalan
                            </Badge>
                            <button
                              type="button"
                              onClick={() => handlePromptClose(item)}
                              className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-semibold text-emerald-700 hover:text-white bg-emerald-50 hover:bg-emerald-600 border border-emerald-300/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800 transition"
                              title="Tandai Selesai & Konfirmasi Case Close"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              <span>Close Case</span>
                            </button>
                          </div>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-2.5 px-2.5 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            type="button"
                            title="Lihat Detail"
                            onClick={() => setDetailCase(item)}
                            className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Edit Kasus"
                            onClick={() => handleOpenForm(item)}
                            className="p-1 rounded text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-500/10 transition"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            title="Hapus Kasus"
                            onClick={() => setCaseToDelete(item)}
                            className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* DETAIL MODAL */}
      {detailCase && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setDetailCase(null)}
            aria-hidden="true"
          />
          <Card className="relative w-full max-w-xl max-h-[90vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 z-10">
            <button
              type="button"
              onClick={() => setDetailCase(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2 mb-3">
              <Badge tone={detailCase.status === "Case Close" ? "green" : "blue"}>
                {detailCase.status}
              </Badge>
              <span className="text-xs text-slate-400">
                Jenis: {detailCase.jenis_surat}
              </span>
            </div>

            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
              {detailCase.nomor_surat}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Wajib Pajak:{" "}
              <strong className="text-slate-800 dark:text-slate-200">
                {detailCase.wajib_pajak}
              </strong>
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-3 rounded-lg border border-slate-200/80 dark:border-white/5">
              <div>
                <span className="text-slate-400 block">PIC Staff</span>
                <span className="font-semibold text-purple-600 dark:text-purple-300">
                  {detailCase.pic || "-"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Tanggal Masuk</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {detailCase.tanggal || "-"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">Tahun Pajak</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {detailCase.tahun_pajak || "-"}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block">AR KPP</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {detailCase.ar_name || "-"}
                </span>
              </div>
            </div>

            {/* Checklist items status */}
            <div className="mt-4">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                {isLegalitasType(detailCase.jenis_surat)
                  ? "Status Checklist Tahapan Legalitas"
                  : isSptType(detailCase.jenis_surat)
                    ? "Status Checklist SPT Tahunan"
                    : "Status Checklist Dokumen"}
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {getChecklistItems(detailCase.jenis_surat).map((chk) => {
                  const val = Boolean(detailCase[chk.key]);
                  return (
                    <div
                      key={chk.key}
                      className={`p-2 rounded-lg border text-center text-xs ${
                        val
                          ? "bg-indigo-50 border-indigo-200 text-indigo-800 dark:bg-indigo-950/20 dark:border-indigo-800 dark:text-indigo-200"
                          : "bg-slate-50 border-slate-200 text-slate-400 dark:bg-slate-800/40 dark:border-white/5"
                      }`}
                    >
                      <div className="font-bold">{chk.label}</div>
                      <div className="text-[10px] mt-0.5">
                        {val ? "Sudah Ada" : "Belum Ada"}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Uraian */}
            <div className="mt-4">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Uraian
              </h4>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-white/5 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                {detailCase.uraian || "Belum ada uraian kasus."}
              </div>
            </div>

            {/* Penyelesaian */}
            <div className="mt-4">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Penyelesaian
              </h4>
              <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/70 dark:border-emerald-900/30 text-xs text-emerald-900 dark:text-emerald-200 whitespace-pre-wrap leading-relaxed">
                {detailCase.penyelesaian || "Belum ada catatan penyelesaian."}
              </div>
            </div>

            {/* Dokumen / Invoice PDF Bukti */}
            {(() => {
              const detailPdfs = parsePdfList(detailCase.invoice_url);
              return (
                <div className="mt-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-white/10 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-rose-500" />
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Dokumen / Invoice PDF ({detailPdfs.length} file):
                      </span>
                    </div>
                  </div>
                  {detailPdfs.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">Belum ada file PDF terlampir</span>
                  ) : (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {detailPdfs.map((pdf, idx) => (
                        <div
                          key={`${pdf.url}-${idx}`}
                          className="flex items-center justify-between gap-2 rounded-md bg-white dark:bg-slate-900/60 border border-slate-200/70 dark:border-white/5 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate font-medium text-slate-700 dark:text-slate-200">
                            {idx + 1}. {pdf.name}
                          </span>
                          <a
                            href={pdf.url}
                            target="_blank"
                            rel="noreferrer"
                            className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Buka
                          </a>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
              {detailCase.status === "Case Berjalan" ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setDetailCase(null);
                    handlePromptClose(detailCase);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Konfirmasi Case Close</span>
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDetailCase(null);
                    setCaseToReopen(detailCase);
                  }}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Buka Kembali (Reopen)</span>
                </Button>
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setDetailCase(null);
                    handleOpenForm(detailCase);
                  }}
                  className="gap-1.5"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  <span>Edit Kasus</span>
                </Button>
                <Button type="button" size="sm" onClick={() => setDetailCase(null)}>
                  Tutup
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* CONFIRM CASE CLOSE MODAL */}
      {caseToClose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => !isClosingAction && setCaseToClose(null)}
            aria-hidden="true"
          />

          <Card className="relative w-full max-w-lg p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 z-10 animate-in zoom-in-95 duration-150">
            <button
              type="button"
              disabled={isClosingAction}
              onClick={() => setCaseToClose(null)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-3 mb-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  Konfirmasi Case Close
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Kasus ini akan ditandai selesai dan dipindahkan ke tab Case Close.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800/60 p-3.5 rounded-lg border border-slate-200/80 dark:border-white/5 text-xs space-y-1.5 mb-4">
              <div className="flex justify-between">
                <span className="text-slate-500">Nomor Surat:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {caseToClose.nomor_surat}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Wajib Pajak:</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {caseToClose.wajib_pajak}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">PIC Staff:</span>
                <span className="font-semibold text-purple-600 dark:text-purple-300">
                  {caseToClose.pic || "-"}
                </span>
              </div>
              <div className="flex justify-between items-center pt-1.5 border-t border-slate-200 dark:border-white/10">
                <span className="text-slate-500">Kelengkapan Dokumen:</span>
                <div className="flex gap-1.5">
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      caseToClose.skk
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    SKK
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      caseToClose.ttd
                        ? "bg-indigo-100 text-indigo-700"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    TTD
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      caseToClose.ba
                        ? "bg-purple-100 text-purple-700"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    BA
                  </span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                      caseToClose.sj || autoMarkSj
                        ? "bg-teal-100 text-teal-700"
                        : "bg-slate-200 text-slate-500"
                    }`}
                  >
                    SJ
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Catatan Penyelesaian Akhir
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Bisa sisipkan dari layanan
                  </span>
                </div>

                {/* Pemilihan dari Layanan untuk Case Close dengan Centang */}
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Centang Layanan Penyelesaian:</span>
                    </span>
                    <input
                      type="text"
                      placeholder="Cari layanan..."
                      value={closeServiceSearch}
                      onChange={(e) => setCloseServiceSearch(e.target.value)}
                      className="h-6 w-32 rounded border border-slate-200 bg-white px-2 text-[10px] text-slate-800 outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                    />
                  </div>

                  {/* Grid Checkboxes (Centang) */}
                  <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto pr-1">
                    {displayedCloseServices.map((srv) => {
                      const isChecked = selectedCloseServices.includes(srv.name);
                      return (
                        <label
                          key={srv.name}
                          className={`flex items-start gap-1.5 p-1.5 rounded border text-[11px] cursor-pointer transition select-none ${
                            isChecked
                              ? "bg-emerald-50 border-emerald-400 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-200 font-semibold"
                              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70 dark:bg-slate-800 dark:border-white/10 dark:text-slate-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleCloseService(srv.name)}
                            className="mt-0.5 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-3 w-3 shrink-0"
                          />
                          <span className="truncate leading-tight">{srv.name}</span>
                        </label>
                      );
                    })}
                  </div>

                  {/* Badges Dicentang */}
                  {selectedCloseServices.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-200/60 dark:border-white/10">
                      <span className="text-[10px] text-slate-500">Dicentang:</span>
                      {selectedCloseServices.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200"
                        >
                          ✓ {name}
                          <button
                            type="button"
                            onClick={() => toggleCloseService(name)}
                            className="hover:text-red-500 font-bold"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <textarea
                  rows={3}
                  value={closingNote}
                  onChange={(e) => setClosingNote(e.target.value)}
                  placeholder="Tuliskan catatan penyelesaian akhir (contoh: BA LHP2DK terbit tgl ..., berkas diserahkan ke AR, case closed tanpa temuan/sanksi)..."
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 outline-none focus:border-emerald-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <label className="flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoMarkSj}
                  onChange={(e) => setAutoMarkSj(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 h-4 w-4"
                />
                <span className="text-xs text-slate-700 dark:text-slate-300">
                  Otomatis centang Surat Jawaban (SJ) sebagai selesai
                </span>
              </label>

              {/* Upload Dokumen / Invoice PDF (Bisa Banyak, maks 15 file @ 10MB) */}
              {(() => {
                const savedClosePdfs = parsePdfList(caseToClose.invoice_url);
                return (
                  <div className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-white/10">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-rose-500" />
                        <span>
                          Upload Dokumen / Invoice PDF (Bisa Banyak, maks {MAX_PDF_FILES} file)
                        </span>
                      </label>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {savedClosePdfs.length + closeInvoiceFiles.length}/{MAX_PDF_FILES}
                      </span>
                    </div>

                    <input
                      type="file"
                      multiple
                      accept=".pdf,application/pdf"
                      onChange={(e) => handleInvoiceFileChange(e, true)}
                      className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-rose-50 file:text-rose-700 hover:file:bg-rose-100 dark:file:bg-rose-950/40 dark:file:text-rose-300"
                    />

                    {savedClosePdfs.length > 0 && (
                      <div className="space-y-1">
                        {savedClosePdfs.map((pdf, idx) => (
                          <div
                            key={`saved-close-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 bg-white dark:bg-slate-900/50 rounded px-2 py-1 border border-slate-200/70 dark:border-white/5"
                          >
                            <a
                              href={pdf.url}
                              target="_blank"
                              rel="noreferrer"
                              className="truncate hover:underline text-rose-600 dark:text-rose-400"
                            >
                              {idx + 1}. {pdf.name}
                            </a>
                          </div>
                        ))}
                      </div>
                    )}

                    {closeInvoiceFiles.length > 0 && (
                      <div className="space-y-1">
                        {closeInvoiceFiles.map((file, idx) => (
                          <div
                            key={`new-close-${file.name}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 rounded px-2 py-1 border border-emerald-200/70 dark:border-emerald-900/40"
                          >
                            <span className="truncate">
                              + {file.name} ({(file.size / 1024).toFixed(0)} KB)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setCloseInvoiceFiles((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-slate-400 hover:text-rose-600 shrink-0"
                              title="Batal unggah file ini"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Format PDF (.pdf), bisa pilih banyak file sekaligus (maks 10MB per file, hingga {MAX_PDF_FILES} file).
                    </p>
                  </div>
                );
              })()}
            </div>

            <div className="mt-5 flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-white/10">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isClosingAction}
                onClick={() => setCaseToClose(null)}
              >
                Batal
              </Button>
              <Button
                type="button"
                size="sm"
                loading={isClosingAction}
                onClick={handleConfirmCloseCase}
                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 shadow-sm"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Konfirmasi Case Close</span>
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* CONFIRM REOPEN MODAL */}
      <ConfirmModal
        isOpen={Boolean(caseToReopen)}
        onClose={() => setCaseToReopen(null)}
        onConfirm={handleConfirmReopenCase}
        title="Buka Kembali Kasus (Reopen)"
        message={`Apakah Anda yakin ingin membuka kembali kasus "${caseToReopen?.nomor_surat}" untuk Wajib Pajak "${caseToReopen?.wajib_pajak}" ke status Case Berjalan?`}
        confirmText="Buka Kembali"
        cancelText="Batal"
        variant="primary"
        icon="info"
        isLoading={isReopeningAction}
      />

      {/* CREATE / EDIT MODAL */}
      {isFormModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div
            className="fixed inset-0"
            onClick={() => setIsFormModalOpen(false)}
            aria-hidden="true"
          />

          <Card className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900 z-10 animate-in zoom-in-95 duration-150">
            <button
              type="button"
              onClick={() => setIsFormModalOpen(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-white/5"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-4">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                {editingCase ? "Edit Data Kasus" : "Input Kasus Surat Masuk"}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Lengkapi rincian berkas surat, PIC, checklist (SKK, TTD, BA, SJ),
                uraian, dan penyelesaian.
              </p>
            </div>

            <form onSubmit={handleSubmitForm} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Nomor Surat */}
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nomor Surat *
                  </label>
                  <Input
                    type="text"
                    required
                    placeholder="Contoh: S-375/WPJ./KP.3202/2024"
                    value={formData.nomor_surat}
                    onChange={(e) =>
                      setFormData({ ...formData, nomor_surat: e.target.value })
                    }
                    className="text-xs h-9"
                  />
                </div>

                {/* Jenis Surat */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Jenis Surat *
                  </label>
                  <select
                    value={formData.jenis_surat}
                    onChange={(e) =>
                      setFormData({ ...formData, jenis_surat: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
                  >
                    {activeLetterTypes.map((type) => (
                      <option key={type} value={type}>
                        {type}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Tahun Pajak */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tahun Pajak
                  </label>
                  <Input
                    type="text"
                    placeholder="Contoh: 2020, 2021-2022"
                    value={formData.tahun_pajak}
                    onChange={(e) =>
                      setFormData({ ...formData, tahun_pajak: e.target.value })
                    }
                    className="text-xs h-9"
                  />
                </div>

                {/* Wajib Pajak */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Wajib Pajak (Klien) *
                  </label>
                  <Input
                    type="text"
                    required
                    list="wp-suggestions"
                    placeholder="Nama Klien / Perusahaan"
                    value={formData.wajib_pajak}
                    onChange={(e) =>
                      setFormData({ ...formData, wajib_pajak: e.target.value })
                    }
                    className="text-xs h-9"
                  />
                  <datalist id="wp-suggestions">
                    {clientOptions.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>

                {/* PIC */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    PIC Staff *
                  </label>
                  <Input
                    type="text"
                    required
                    list="staff-pic-suggestions"
                    placeholder="Nama PIC Staf"
                    value={formData.pic}
                    onChange={(e) =>
                      setFormData({ ...formData, pic: e.target.value })
                    }
                    className="text-xs h-9"
                  />
                  <datalist id="staff-pic-suggestions">
                    {picOptions.map((p) => (
                      <option key={p} value={p} />
                    ))}
                  </datalist>
                </div>

                {/* Tanggal */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Tanggal Masuk *
                  </label>
                  <Input
                    type="date"
                    required
                    value={formData.tanggal}
                    onChange={(e) =>
                      setFormData({ ...formData, tanggal: e.target.value })
                    }
                    className="text-xs h-9"
                  />
                </div>

                {/* AR KPP (Optional) */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Nama AR KPP (Optional)
                  </label>
                  <Input
                    type="text"
                    placeholder="Contoh: Dariyanto / Bpk Joko"
                    value={formData.ar_name}
                    onChange={(e) =>
                      setFormData({ ...formData, ar_name: e.target.value })
                    }
                    className="text-xs h-9"
                  />
                </div>

                {/* Status: Case Berjalan / Case Close */}
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Status Kasus
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) =>
                      setFormData({ ...formData, status: e.target.value })
                    }
                    className="w-full h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="Case Berjalan">Case Berjalan</option>
                    <option value="Case Close">Case Close</option>
                  </select>
                </div>
              </div>

              {/* Checklist 4 Tahapan (adaptif: SP2DK vs Legalitas) */}
              <div className="pt-2">
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  {isLegalitasType(formData.jenis_surat)
                    ? "Checklist Tahapan Legalitas (BERKAS, TTD, PROSES, TERBIT)"
                    : isSptType(formData.jenis_surat)
                      ? "Checklist Tahapan SPT Tahunan (DATA, DRAFT, BAYAR, LAPOR)"
                      : "Checklist Tahapan (SKK, TTD, BA, SJ)"}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {getChecklistItems(formData.jenis_surat).map((chk) => (
                    <label
                      key={chk.key}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs cursor-pointer transition select-none ${
                        formData[chk.key]
                          ? "bg-indigo-50 border-indigo-300 text-indigo-900 dark:bg-indigo-950/30 dark:border-indigo-800 dark:text-indigo-200"
                          : "bg-slate-50 border-slate-200 text-slate-600 dark:bg-slate-800/50 dark:border-white/10 dark:text-slate-400"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(formData[chk.key])}
                        onChange={(e) =>
                          setFormData({ ...formData, [chk.key]: e.target.checked })
                        }
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                      />
                      <span className="font-semibold">{chk.label}</span>
                      <span className="text-[10px] text-slate-400">
                        ({chk.desc})
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Uraian */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Uraian
                </label>
                <textarea
                  rows={3}
                  placeholder="Uraian temuan/materi pajak: transaksi lawan transaksi, PPh Badan, PPh 21, draft SPT, dll..."
                  value={formData.uraian}
                  onChange={(e) =>
                    setFormData({ ...formData, uraian: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Penyelesaian dengan Checklist Centang Layanan */}
              <div className="space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Penyelesaian
                  </label>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Centang layanan yang sesuai & tulis catatan bila perlu
                  </span>
                </div>

                {/* Box Checklist Layanan */}
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-white/10 space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <CheckSquare className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                      <span>Centang Layanan Terkait:</span>
                    </span>

                    {/* Filter Kategori & Search */}
                    <div className="flex items-center gap-1.5">
                      <select
                        value={filterServiceCategory}
                        onChange={(e) => setFilterServiceCategory(e.target.value)}
                        className="h-7.5 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-800 outline-none dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <option value="ALL">Semua Kategori</option>
                        {serviceCategories.map((g) => (
                          <option key={g.category} value={g.category}>
                            {g.category}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        placeholder="Cari layanan..."
                        value={serviceSearch}
                        onChange={(e) => setServiceSearch(e.target.value)}
                        className="h-7.5 w-32 sm:w-40 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-200"
                      />
                    </div>
                  </div>

                  {/* Grid Checkboxes (Centang) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
                    {displayedServices.map((srv) => {
                      const isChecked = selectedServices.includes(srv.name);
                      return (
                        <label
                          key={srv.name}
                          className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer transition select-none ${
                            isChecked
                              ? "bg-blue-50 border-blue-400 text-blue-900 dark:bg-blue-950/40 dark:border-blue-700 dark:text-blue-200 font-semibold shadow-xs"
                              : "bg-white border-slate-200 text-slate-700 hover:bg-slate-100/70 dark:bg-slate-800 dark:border-white/10 dark:text-slate-300"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleService(srv.name)}
                            className="mt-0.5 rounded border-slate-300 text-blue-600 focus:ring-blue-500 h-3.5 w-3.5 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <span className="block truncate leading-tight">{srv.name}</span>
                            <span className="text-[10px] text-slate-400 font-normal block truncate">
                              {srv.category}
                            </span>
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Badge Dicentang */}
                  {selectedServices.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-200/60 dark:border-white/10">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Dicentang ({selectedServices.length}):
                      </span>
                      {selectedServices.map((name) => (
                        <span
                          key={name}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-200"
                        >
                          ✓ {name}
                          <button
                            type="button"
                            onClick={() => toggleService(name)}
                            className="hover:text-red-500 ml-0.5 text-xs font-bold"
                            title="Hapus pilihan"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={() => setSelectedServices([])}
                        className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline ml-auto"
                      >
                        Hapus Semua
                      </button>
                    </div>
                  )}
                </div>

                {/* Textarea Catatan Tambahan */}
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1">
                    Catatan Tambahan / Keterangan Penyelesaian:
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Tuliskan catatan tambahan (contoh: BA telah ditandatangani, file dsb dikirim ke AR tgl ..., pembayaran PPh pengalihan, dll)..."
                    value={penyelesaianNotes}
                    onChange={(e) => setPenyelesaianNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 p-2.5 text-xs text-slate-900 outline-none focus:border-blue-500 dark:border-white/10 dark:bg-slate-800 dark:text-slate-100 leading-relaxed"
                  />
                </div>
              </div>

              {/* Upload Dokumen / Invoice PDF (Bisa Banyak, maks 15 file @ 10MB) */}
              {(() => {
                const savedPdfs = parsePdfList(formData.invoice_url);
                return (
                  <div className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/80 dark:border-white/10">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                        <FileText className="h-4 w-4 text-rose-500" />
                        <span>
                          Upload Dokumen / Invoice PDF (Bisa Banyak, maks {MAX_PDF_FILES} file)
                        </span>
                      </label>
                      <span className="text-[10px] font-semibold text-slate-500">
                        {savedPdfs.length + invoiceFiles.length}/{MAX_PDF_FILES}
                      </span>
                    </div>

                    <input
                      type="file"
                      multiple
                      accept=".pdf,application/pdf"
                      onChange={(e) => handleInvoiceFileChange(e, false)}
                      className="block w-full text-xs text-slate-500 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-rose-50 file:text-rose-700 hover:file:bg-rose-100 dark:file:bg-rose-950/40 dark:file:text-rose-300"
                    />

                    {savedPdfs.length > 0 && (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {savedPdfs.map((pdf, idx) => (
                          <div
                            key={`saved-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] bg-white dark:bg-slate-900/50 rounded px-2 py-1 border border-slate-200/70 dark:border-white/5"
                          >
                            <a
                              href={pdf.url}
                              target="_blank"
                              rel="noreferrer"
                              className="truncate font-medium text-rose-600 dark:text-rose-400 hover:underline"
                            >
                              {idx + 1}. {pdf.name}
                            </a>
                            <button
                              type="button"
                              onClick={() => {
                                const next = savedPdfs.filter((_, i) => i !== idx);
                                setFormData((prev) => ({
                                  ...prev,
                                  invoice_url: serializePdfList(next),
                                }));
                              }}
                              className="text-slate-400 hover:text-rose-600 shrink-0"
                              title="Hapus PDF ini"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {invoiceFiles.length > 0 && (
                      <div className="space-y-1 max-h-36 overflow-y-auto">
                        {invoiceFiles.map((file, idx) => (
                          <div
                            key={`new-${file.name}-${idx}`}
                            className="flex items-center justify-between gap-2 text-[11px] text-emerald-700 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 rounded px-2 py-1 border border-emerald-200/70 dark:border-emerald-900/40"
                          >
                            <span className="truncate">
                              + {file.name} ({(file.size / 1024).toFixed(0)} KB) — siap diunggah
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setInvoiceFiles((prev) =>
                                  prev.filter((_, i) => i !== idx),
                                )
                              }
                              className="text-slate-400 hover:text-rose-600 shrink-0"
                              title="Batal unggah file ini"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      Hanya menerima file PDF (.pdf), bisa pilih banyak file sekaligus (maks 10MB per file, hingga {MAX_PDF_FILES} file).
                    </p>
                  </div>
                );
              })()}

              {/* Actions */}
              <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-200 dark:border-white/10">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setIsFormModalOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  loading={isCreating || isUpdating || isUploadingInvoice}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  {editingCase ? "Simpan Perubahan" : "Simpan Kasus"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* DELETE MODAL */}
      <ConfirmModal
        isOpen={Boolean(caseToDelete)}
        onClose={() => setCaseToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Hapus Data Kasus"
        message={`Apakah Anda yakin ingin menghapus data kasus "${caseToDelete?.nomor_surat}" untuk Wajib Pajak "${caseToDelete?.wajib_pajak}"? Tindakan ini tidak dapat dibatalkan.`}
        confirmText="Hapus"
        cancelText="Batal"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
}
