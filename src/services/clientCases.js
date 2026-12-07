import { supabase } from "./supabase";

const LEGACY_LOCAL_STORAGE_KEY = "umara_client_cases_v2";

function clearLegacyLocalCases() {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.removeItem(LEGACY_LOCAL_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors
  }
}

function normalizeRow(raw) {
  if (!raw) return null;
  return {
    id: raw.id,
    nomor_surat: raw.nomor_surat || raw.case_number || "",
    jenis_surat: raw.jenis_surat || raw.tax_letter_type || "SP2DK",
    tahun_pajak: raw.tahun_pajak || raw.tax_year || "",
    wajib_pajak: raw.wajib_pajak || raw.client_name || "",
    pic: raw.pic || raw.pic_name || "",
    tanggal: raw.tanggal || raw.received_date || new Date().toISOString().split("T")[0],
    ar_name: raw.ar_name || "",
    skk: raw.skk !== undefined ? Boolean(raw.skk) : Boolean(raw.stage_dk),
    ttd: raw.ttd !== undefined ? Boolean(raw.ttd) : Boolean(raw.stage_ar_meeting),
    ba: raw.ba !== undefined ? Boolean(raw.ba) : Boolean(raw.stage_ba),
    sj: raw.sj !== undefined ? Boolean(raw.sj) : Boolean(raw.stage_close),
    uraian: raw.uraian || raw.notes || "",
    penyelesaian: raw.penyelesaian || "",
    invoice_url: raw.invoice_url || null,
    status: raw.status || (raw.sj ? "Case Close" : "Case Berjalan"),
    created_by: raw.created_by || "",
    created_at: raw.created_at || new Date().toISOString(),
    updated_at: raw.updated_at || new Date().toISOString(),
    closed_at: raw.closed_at || null,
  };
}

export async function fetchClientCases() {
  clearLegacyLocalCases();

  if (!supabase) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const { data, error } = await supabase
    .from("client_cases")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(normalizeRow);
}

export async function createClientCase(caseData) {
  if (!supabase) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const isClose = caseData.status === "Case Close";
  const nowIso = new Date().toISOString();

  const { data, error } = await supabase
    .from("client_cases")
    .insert({
      case_number: (caseData.nomor_surat || caseData.case_number || "").trim(),
      jenis_surat: caseData.jenis_surat || caseData.tax_letter_type || "SP2DK",
      tahun_pajak: (caseData.tahun_pajak || caseData.tax_year || "").trim(),
      wajib_pajak: (caseData.wajib_pajak || caseData.client_name || "").trim(),
      pic: (caseData.pic || caseData.pic_name || "").trim(),
      tanggal: caseData.tanggal || caseData.received_date || nowIso.split("T")[0],
      ar_name: (caseData.ar_name || "").trim(),
      skk: Boolean(caseData.skk),
      ttd: Boolean(caseData.ttd),
      ba: Boolean(caseData.ba),
      sj: Boolean(caseData.sj),
      uraian: (caseData.uraian || "").trim(),
      penyelesaian: (caseData.penyelesaian || "").trim(),
      invoice_url: caseData.invoice_url || null,
      status: isClose ? "Case Close" : "Case Berjalan",
      created_by: caseData.created_by || "Staff",
      closed_at: isClose ? nowIso : null,
    })
    .select()
    .single();

  if (error) {
    throw error;
  }

  return normalizeRow(data);
}

export async function updateClientCase(id, updates) {
  if (!supabase) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const hasStatusUpdate = updates.status !== undefined;
  const isClose = hasStatusUpdate ? updates.status === "Case Close" : undefined;
  const nowIso = new Date().toISOString();

  const dbPayload = {
    ...(updates.nomor_surat !== undefined ? { case_number: updates.nomor_surat.trim() } : {}),
    ...(updates.jenis_surat !== undefined ? { jenis_surat: updates.jenis_surat } : {}),
    ...(updates.tahun_pajak !== undefined ? { tahun_pajak: updates.tahun_pajak.trim() } : {}),
    ...(updates.wajib_pajak !== undefined ? { wajib_pajak: updates.wajib_pajak.trim() } : {}),
    ...(updates.pic !== undefined ? { pic: updates.pic.trim() } : {}),
    ...(updates.tanggal !== undefined && updates.tanggal ? { tanggal: updates.tanggal } : {}),
    ...(updates.ar_name !== undefined ? { ar_name: updates.ar_name.trim() } : {}),
    ...(updates.skk !== undefined ? { skk: Boolean(updates.skk) } : {}),
    ...(updates.ttd !== undefined ? { ttd: Boolean(updates.ttd) } : {}),
    ...(updates.ba !== undefined ? { ba: Boolean(updates.ba) } : {}),
    ...(updates.sj !== undefined ? { sj: Boolean(updates.sj) } : {}),
    ...(updates.uraian !== undefined ? { uraian: updates.uraian.trim() } : {}),
    ...(updates.penyelesaian !== undefined ? { penyelesaian: updates.penyelesaian.trim() } : {}),
    ...(updates.invoice_url !== undefined ? { invoice_url: updates.invoice_url || null } : {}),
    ...(isClose !== undefined
      ? {
          status: isClose ? "Case Close" : "Case Berjalan",
          closed_at: isClose ? updates.closed_at || nowIso : null,
        }
      : updates.closed_at !== undefined
        ? { closed_at: updates.closed_at }
        : {}),
    updated_at: nowIso,
  };

  const { data, error } = await supabase
    .from("client_cases")
    .update(dbPayload)
    .eq("id", id)
    .select()
    .single();

  if (error) {
    throw error;
  }

  return normalizeRow(data);
}

export async function deleteClientCase(id) {
  if (!supabase) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const { error } = await supabase.from("client_cases").delete().eq("id", id);

  if (error) {
    throw error;
  }

  return true;
}

export async function uploadCaseInvoice(file, caseId) {
  if (!file) return null;

  // Wajib PDF
  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");
  if (!isPdf) {
    throw new Error("File invoice harus berformat PDF (.pdf)!");
  }

  // Max 10MB
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("Ukuran file PDF maksimal 10MB!");
  }

  if (!supabase) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const cleanCaseId = (caseId || `case_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${cleanCaseId}_${Date.now()}.pdf`;
  const filePath = `client_cases/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from("invoices")
    .upload(filePath, file, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = supabase.storage.from("invoices").getPublicUrl(filePath);
  if (!data?.publicUrl) {
    throw new Error("Gagal mendapatkan URL publik invoice PDF.");
  }
  return data.publicUrl;
}
