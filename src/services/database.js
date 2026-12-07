import { supabase } from "./supabase";

export const emptyAppData = {
  analytics: [],
  attendance: [],
  clients: [],
  reportTypes: ["Pajak", "Staff", "Presensi", "Client", "Point", "Task", "Laporan Harian"],
  tasks: [],
  internTasks: [],
  taxWorks: [],
  users: [],
  activityLogs: [],
  taxServices: [],
  calendarEvents: [],
  dailyReports: [],
};

const LOCAL_DAILY_REPORTS_KEY = "umara_daily_reports_fallback";

function getLocalDailyReports() {
  try {
    const raw = localStorage.getItem(LOCAL_DAILY_REPORTS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveLocalDailyReports(list) {
  try {
    localStorage.setItem(LOCAL_DAILY_REPORTS_KEY, JSON.stringify(list));
  } catch {}
}

export async function fetchAppData() {
  if (!supabase) {
    // Return dummy data when Supabase is not configured
    return {
      ...emptyAppData,
      users: [],
      clients: [],
      tasks: [],
      internTasks: [],
      taxWorks: [],
      attendance: [],
      analytics: [],
      taxServices: [],
      calendarEvents: [],
      dailyReports: getLocalDailyReports(),
    };
  }

  const [
    usersResult,
    clientsResult,
    tasksResult,
    attendanceResult,
    taxResult,
    internTasksResult,
    activityResult,
    taxServicesResult,
    calendarResult,
    dailyReportsResult,
  ] = await Promise.all([
    supabase
      .from("users")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("clients")
      .select("*")
      .order("created_at", { ascending: true }),
    supabase.from("tasks").select("*").order("deadline", { ascending: true }),
    supabase.from("attendance").select("*").order("date", { ascending: false }),
    supabase.from("tax").select("*").order("deadline", { ascending: true }),
    supabase
      .from("intern_tasks")
      .select("*")
      .order("date", { ascending: false }),
    supabase
      .from("activity_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    supabase
      .from("tax_services_catalog")
      .select("*")
      .order("category", { ascending: true })
      .order("service_name", { ascending: true }),
    supabase
      .from("calendar_events")
      .select("*")
      .order("event_date", { ascending: true }),
    supabase
      .from("daily_reports")
      .select("*")
      .order("report_date", { ascending: false })
      .order("created_at", { ascending: false }),
  ]);

  if (usersResult.error) console.error("Supabase users error:", usersResult.error);
  if (clientsResult.error) console.error("Supabase clients error:", clientsResult.error);
  if (tasksResult.error) console.error("Supabase tasks error:", tasksResult.error);
  if (attendanceResult.error) console.error("Supabase attendance error:", attendanceResult.error);
  if (taxResult.error) console.error("Supabase tax error:", taxResult.error);
  if (internTasksResult.error) console.error("Supabase intern_tasks error:", internTasksResult.error);
  if (activityResult.error) console.error("Supabase activity error:", activityResult.error);
  if (taxServicesResult.error) console.warn("Supabase tax_services notice:", taxServicesResult.error?.message);
  if (calendarResult.error) console.warn("Supabase calendar_events notice:", calendarResult.error?.message);
  if (dailyReportsResult.error) console.warn("Supabase daily_reports notice:", dailyReportsResult.error?.message);

  const users = (usersResult.data ?? []).map(toUser);
  const tasks = (tasksResult.data ?? []).map(toTask);
  const internTasks = (internTasksResult.data ?? []).map(toInternTask);

  const taxWorks = (taxResult.data ?? []).map(toTaxWork);
  const attendance = (attendanceResult.data ?? []).map(toAttendance);
  const activityLogs = activityResult.data ?? [];
  const taxServices = (taxServicesResult.data ?? []).map(toTaxService);
  const calendarEvents = (calendarResult.data ?? []).map(toCalendarEvent);

  const dbReports = (dailyReportsResult.data ?? []).map(toDailyReport);
  let localReports = getLocalDailyReports();

  // If supabase query succeeded and we have local reports pending, attempt auto-sync
  if (!dailyReportsResult.error && localReports.length > 0) {
    try {
      await syncLocalDailyReportsToSupabase();
      localReports = getLocalDailyReports();
    } catch (e) {
      console.warn("Auto-sync local reports notice:", e);
    }
  }

  // Combine dbReports with any still-unpersisted localReports (avoid duplicates)
  const dbIds = new Set(dbReports.map((r) => r.id));
  const pendingLocal = localReports.filter((r) => !dbIds.has(r.id));
  const dailyReports = [...pendingLocal, ...dbReports];

  return {
    analytics: buildAnalytics(
      clientsResult.data ?? [],
      tasks,
      users,
      taxWorks,
      attendance,
    ),
    attendance,
    clients: (clientsResult.data ?? []).map(toClient),
    reportTypes: emptyAppData.reportTypes,
    tasks,
    internTasks,
    taxWorks,
    users,
    activityLogs,
    taxServices,
    calendarEvents,
    dailyReports,
  };
}

export async function fetchUserProfile(email) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("email", email)
    .maybeSingle();
  if (error) {
    if (
      error.code === "PGRST205" ||
      error.message.includes("Could not find the table 'public.users'")
    ) {
      throw new Error(
        "Tabel public.users belum dibuat di Supabase. Jalankan supabase/schema.sql di SQL Editor.",
      );
    }
    throw error;
  }
  return data ? toUser(data) : null;
}

export async function updateUserFirstLogin(id) {
  if (!supabase) return;
  const changedAt = new Date().toISOString();
  const { error } = await supabase
    .from("users")
    .update({
      is_first_login: false,
      password_changed_at: changedAt,
      updated_at: changedAt,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function updateUserBiodata(userId, data) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");

  const updates = {
    updated_at: new Date().toISOString(),
  };

  if (data.name !== undefined) updates.name = data.name.trim();
  if (data.avatar !== undefined) updates.avatar = data.avatar;
  if (data.phone !== undefined) updates.phone = data.phone.trim();
  if (data.personalEmail !== undefined) updates.personal_email = data.personalEmail.trim();
  if (data.address !== undefined) updates.address = data.address.trim();
  if (data.emergencyContactName !== undefined) updates.emergency_contact_name = data.emergencyContactName.trim();
  if (data.emergencyContactPhone !== undefined) updates.emergency_contact_phone = data.emergencyContactPhone.trim();
  if (data.joinDate !== undefined) {
    const cleanDate = data.joinDate ? String(data.joinDate).slice(0, 10) : null;
    updates.join_date = cleanDate;
    try {
      const localJoinDates = JSON.parse(localStorage.getItem("umara_user_join_dates") || "{}");
      localJoinDates[String(userId)] = cleanDate;
      if (data.name) localJoinDates[String(data.name).toLowerCase().trim()] = cleanDate;
      localStorage.setItem("umara_user_join_dates", JSON.stringify(localJoinDates));
    } catch (e) {
      console.warn("Save local join date error:", e);
    }
  }

  const { error } = await supabase.from("users").update(updates).eq("id", userId);
  if (error) {
    if (error.message && (error.message.includes("column") || error.message.includes("does not exist"))) {
      const basicUpdates = { updated_at: new Date().toISOString() };
      if (data.name !== undefined) basicUpdates.name = data.name.trim();
      if (data.avatar !== undefined) basicUpdates.avatar = data.avatar;
      if (data.phone !== undefined) basicUpdates.phone = data.phone.trim();

      const { error: fallbackErr } = await supabase.from("users").update(basicUpdates).eq("id", userId);
      if (fallbackErr) throw fallbackErr;
    } else {
      throw error;
    }
  }

  // Jika nama diupdate dan user adalah auth user saat ini, update juga metadata auth
  try {
    const { data: authData } = await supabase.auth.getUser();
    if (authData?.user?.id === userId && data.name) {
      await supabase.auth.updateUser({ data: { name: data.name.trim() } });
    }
  } catch {}

  return true;
}

export async function createClient(values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");

  let metaKeterangan = values.keterangan || "";
  if (
    values.pph_25 !== undefined ||
    values.pph_final !== undefined ||
    values.ppn !== undefined ||
    values.pph_21 !== undefined
  ) {
    metaKeterangan = JSON.stringify({
      pph_25: Boolean(values.pph_25),
      pph_final: Boolean(values.pph_final),
      ppn: Boolean(values.ppn),
      pph_21: Boolean(values.pph_21),
      notes: typeof values.keterangan === "string" && !values.keterangan.startsWith("{") ? values.keterangan : "",
    });
  }

  const { error } = await supabase.from("clients").insert({
    name: values.name,
    npwp: values.npwp,
    type: values.type,
    status: values.status,
    pic: values.pic,
    email: values.email,
    link_gdrive: values.link_gdrive,
    keterangan_aktivasi: values.keterangan_aktivasi,
    keterangan_konfirmasi: values.keterangan_konfirmasi,
    password_djp: values.password_djp,
    nik_op: values.nik_op,
    password_coretax: values.password_coretax,
    passphrase: values.passphrase,
    kode_aktivasi: values.kode_aktivasi,
    efin: values.efin,
    alamat: values.alamat,
    password_email: values.password_email,
    no_telepon: values.no_telepon,
    nik_pj: values.nik_pj,
    npwp_pj: values.npwp_pj,
    alamat_pj: values.alamat_pj,
    konfirmasi: values.konfirmasi,
    tanggal_mulai_kontrak: values.tanggal_mulai_kontrak,
    tanggal_akhir_kontrak: values.tanggal_akhir_kontrak,
    kontrak: values.kontrak,
    keterangan: metaKeterangan,
    spt_tahunan_2024: values.spt_tahunan_2024,
  });
  if (error) throw error;
}

export async function updateClient(id, values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");

  let metaKeterangan = values.keterangan || "";
  if (
    values.pph_25 !== undefined ||
    values.pph_final !== undefined ||
    values.ppn !== undefined ||
    values.pph_21 !== undefined
  ) {
    let existingNotes = "";
    if (typeof values.keterangan === "string" && values.keterangan.startsWith("{")) {
      try {
        const parsed = JSON.parse(values.keterangan);
        existingNotes = parsed.notes || "";
      } catch {}
    } else {
      existingNotes = values.keterangan || "";
    }

    metaKeterangan = JSON.stringify({
      pph_25: Boolean(values.pph_25),
      pph_final: Boolean(values.pph_final),
      ppn: Boolean(values.ppn),
      pph_21: Boolean(values.pph_21),
      notes: existingNotes,
    });
  }

  const { error } = await supabase
    .from("clients")
    .update({
      name: values.name,
      npwp: values.npwp,
      type: values.type,
      status: values.status,
      pic: values.pic,
      email: values.email,
      link_gdrive: values.link_gdrive,
      keterangan_aktivasi: values.keterangan_aktivasi,
      keterangan_konfirmasi: values.keterangan_konfirmasi,
      password_djp: values.password_djp,
      nik_op: values.nik_op,
      password_coretax: values.password_coretax,
      passphrase: values.passphrase,
      kode_aktivasi: values.kode_aktivasi,
      efin: values.efin,
      alamat: values.alamat,
      password_email: values.password_email,
      no_telepon: values.no_telepon,
      nik_pj: values.nik_pj,
      npwp_pj: values.npwp_pj,
      alamat_pj: values.alamat_pj,
      konfirmasi: values.konfirmasi,
      tanggal_mulai_kontrak: values.tanggal_mulai_kontrak,
      tanggal_akhir_kontrak: values.tanggal_akhir_kontrak,
      kontrak: values.kontrak,
      keterangan: metaKeterangan,
      spt_tahunan_2024: values.spt_tahunan_2024,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteClient(id) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw error;
}

export async function logActivity(action, details, overrideUserName = null) {
  if (!supabase) return;

  let userName = overrideUserName;

  if (!userName) {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { data: userData } = await supabase
      .from("users")
      .select("name")
      .eq("id", user.id)
      .single();
    userName = userData?.name || user.email;
  }

  await supabase.from("activity_logs").insert([
    {
      user_name: userName,
      action,
      details,
    },
  ]);
}

function getLocalDateString() {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

// ==========================================
// Tasks
// ==========================================
export async function createTask(task) {
  if (!supabase) return;
  const taskRow = toTaskRow(task);
  const { error } = await supabase.from("tasks").insert([taskRow]);
  if (error) throw error;

  await logActivity("Menambah Task", `Task: ${taskRow.title}`);
}

export async function updateTask(id, updates, oldStatus, completionMeta = {}) {
  if (!supabase) return { earnedPoints: 0, isOverdue: false, isOvertime: false };
  const taskRow = toTaskRow(updates);
  const { error } = await supabase.from("tasks").update(taskRow).eq("id", id);
  if (error) throw error;

  let earnedPoints = 0;
  let isOverdue = false;
  let isOvertime = false;

  if (oldStatus !== "done" && updates.status === "done") {
    const todayStr = getLocalDateString();
    
    // 1. Cek tepat waktu vs terlambat berdasarkan tenggat waktu (deadline)
    isOverdue = Boolean(updates.deadline && updates.deadline < todayStr);

    if (isOverdue) {
      // Selesai terlambat (melebihi tenggat waktu): TIDAK DAPAT POIN
      earnedPoints = 0;
      await logActivity(
        "Menyelesaikan Task",
        `Task: ${taskRow.title} (Selesai TERLAMBAT - Lewat tenggat ${updates.deadline} • 0 pt)`,
        updates.pic
      );
    } else {
      // Selesai TEPAT WAKTU (sebelum atau pada tenggat waktu): DAPAT POIN PENUH!
      earnedPoints = Number(
        updates.points !== undefined && updates.points !== null && Number(updates.points) > 0
          ? updates.points
          : 0.25
      );
      if (updates.pic) {
        await awardPointsToPic(updates.pic, earnedPoints);
      }
      await logActivity(
        "Poin Tepat Waktu",
        `Task: ${taskRow.title} (Selesai TEPAT WAKTU • Diberikan +${earnedPoints} pt)`,
        updates.pic
      );
    }
  } else if (oldStatus !== updates.status) {
    await logActivity(
      "Mengubah Status Task",
      `Task: ${taskRow.title} menjadi ${updates.status}`,
    );
  }

  return { earnedPoints, isOverdue, isOvertime: Boolean(updates.is_overtime) };
}

export async function uploadInvoice(file, taskId) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  if (!file) return null;

  const fileExt = file.name.split(".").pop();
  const fileName = `${taskId}_${Date.now()}.${fileExt}`;
  const filePath = `tasks/${fileName}`;

  const { error: uploadError } = await supabase.storage
    .from("invoices")
    .upload(filePath, file);

  if (uploadError) throw uploadError;

  const { data } = supabase.storage.from("invoices").getPublicUrl(filePath);
  return data.publicUrl;
}

export async function deleteTask(id, taskTitle = "Task", reason = null) {
  if (!supabase) return;
  const { error } = await supabase.from("tasks").delete().eq("id", id);
  if (error) throw error;

  if (reason === "return_to_client") {
    await logActivity(
      "Mengembalikan Task ke Data Client",
      `Task "${taskTitle}" belum dikerjakan dan dikembalikan ke Data Client`,
    );
  } else {
    await logActivity("Menghapus Task", `Task: ${taskTitle} (${id})`);
  }
}

export async function createInternTask(values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("intern_tasks")
    .insert(toInternTaskRow(values));
  if (error) throw error;
}

export async function updateInternTask(id, values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("intern_tasks")
    .update({
      ...toInternTaskRow(values),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteInternTask(id) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("intern_tasks").delete().eq("id", id);
  if (error) throw error;
}

export async function createTaxWork(values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("tax").insert(toTaxRow(values));
  if (error) throw error;
  await logActivity("Membuat Pekerjaan Pajak", `Layanan: ${values.service || values.category} - Klien: ${values.client}`);
}

export async function updateTaxWork(id, values, previousStatus) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("tax")
    .update({ ...toTaxRow(values), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
  if (previousStatus !== values.status) {
    await logActivity(
      "Update Status Pajak",
      `${values.service || values.category} (${values.client}) -> ${values.status}`,
      values.pic
    );
  }
}

export async function deleteTaxWork(id) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("tax").delete().eq("id", id);
  if (error) throw error;
}

export async function createAttendance(values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("attendance")
    .insert(toAttendanceRow(values));
  if (error) throw error;
}

export async function updateAttendance(id, values, previousStatus) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("attendance")
    .update({
      ...toAttendanceRow(values),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteAttendance(id) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("attendance").delete().eq("id", id);
  if (error) throw error;
}

export async function bulkSaveAttendance(records) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const results = [];
  for (const item of records) {
    if (!item.staff || !item.date) continue;
    // Cek apakah sudah ada presensi staff ini di tanggal tersebut
    const { data: existing, error: fetchErr } = await supabase
      .from("attendance")
      .select("id")
      .eq("staff", item.staff)
      .eq("date", item.date)
      .limit(1);

    if (!fetchErr && existing && existing.length > 0) {
      const { error: updateErr } = await supabase
        .from("attendance")
        .update({
          ...toAttendanceRow(item),
          updated_at: new Date().toISOString(),
        })
        .eq("id", existing[0].id);
      if (updateErr) throw updateErr;
      results.push({ ...item, id: existing[0].id, type: "updated" });
    } else {
      const { data: inserted, error: insertErr } = await supabase
        .from("attendance")
        .insert(toAttendanceRow(item))
        .select();
      if (insertErr) throw insertErr;
      results.push({ ...item, id: inserted?.[0]?.id, type: "created" });
    }
  }
  return results;
}

export async function createTaxService(values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("tax_services_catalog").insert({
    category: values.category,
    service_name: values.service_name,
    base_points: Number(values.base_points ?? 0.25),
  });
  if (error) throw error;
  await logActivity("Menambah Layanan", `Layanan: ${values.service_name}`);
}

export async function updateTaxService(id, values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("tax_services_catalog")
    .update({
      category: values.category,
      service_name: values.service_name,
      base_points: Number(values.base_points ?? 0.25),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
  await logActivity("Mengubah Layanan", `Layanan: ${values.service_name}`);
}

export async function deleteTaxService(id, serviceName) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("tax_services_catalog").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Menghapus Layanan", `Layanan: ${serviceName}`);
}

// ==========================================
// Calendar Events
// ==========================================
export async function createCalendarEvent(values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("calendar_events").insert({
    title: values.title,
    event_date: values.eventDate,
    start_time: values.startTime || null,
    end_time: values.endTime || null,
    is_all_day: Boolean(values.isAllDay),
    location: values.location || null,
    pic: values.pic || null,
    notes: values.notes || null,
    created_by: values.createdBy || null,
  });
  if (error) throw error;
  await logActivity("Menambah Agenda", `Agenda: ${values.title} (${values.eventDate})`);
}

export async function updateCalendarEvent(id, values) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase
    .from("calendar_events")
    .update({
      title: values.title,
      event_date: values.eventDate,
      start_time: values.startTime || null,
      end_time: values.endTime || null,
      is_all_day: Boolean(values.isAllDay),
      location: values.location || null,
      pic: values.pic || null,
      notes: values.notes || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
  await logActivity("Mengubah Agenda", `Agenda: ${values.title}`);
}

export async function deleteCalendarEvent(id, title = "Agenda") {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const { error } = await supabase.from("calendar_events").delete().eq("id", id);
  if (error) throw error;
  await logActivity("Menghapus Agenda", `Agenda: ${title}`);
}

// ==========================================
// Daily Reports (Laporan Harian Staff)
// ==========================================
export async function syncLocalDailyReportsToSupabase() {
  if (!supabase) return { synced: 0, failed: 0 };
  const localList = getLocalDailyReports();
  if (localList.length === 0) return { synced: 0, failed: 0 };

  const remaining = [];
  let synced = 0;

  for (const item of localList) {
    const payload = {
      staff: item.staff,
      user_id: item.userId || null,
      report_date: item.reportDate || item.report_date || new Date().toISOString().slice(0, 10),
      report_time: item.reportTime || item.report_time || null,
      tasks_summary: item.tasksSummary || item.tasks_summary || "-",
      client_name: item.clientName || item.client_name || null,
      status: item.status || "Selesai",
      obstacles: item.obstacles || null,
      tomorrow_plan: item.tomorrowPlan || null,
      attachment_url: item.attachmentUrl || null,
      notes: item.notes || null,
    };

    let { error } = await supabase.from("daily_reports").insert(payload);
    // If daily_reports table not found, try fallback table laporan_harian
    if (error && (error.code === "PGRST205" || error.code === "42P01")) {
      const fb = await supabase.from("laporan_harian").insert(payload);
      error = fb.error;
    }

    if (!error) {
      synced++;
    } else {
      remaining.push(item);
    }
  }

  saveLocalDailyReports(remaining);
  return { synced, failed: remaining.length };
}

export async function createDailyReport(values) {
  const payload = {
    staff: values.staff,
    user_id: values.userId || null,
    report_date: values.reportDate || new Date().toISOString().slice(0, 10),
    report_time: values.reportTime || new Date().toTimeString().slice(0, 5),
    tasks_summary: values.tasksSummary,
    client_name: values.clientName || null,
    status: values.status || "Selesai",
    obstacles: values.obstacles || null,
    tomorrow_plan: values.tomorrowPlan || null,
    attachment_url: values.attachmentUrl || null,
    notes: values.notes || null,
  };

  if (supabase) {
    let result = await supabase
      .from("daily_reports")
      .insert(payload)
      .select()
      .single();

    // If daily_reports table not found, try fallback table laporan_harian
    if (result.error && (result.error.code === "PGRST205" || result.error.code === "42P01")) {
      const fallbackResult = await supabase
        .from("laporan_harian")
        .insert(payload)
        .select()
        .single();
      if (!fallbackResult.error && fallbackResult.data) {
        result = fallbackResult;
      }
    }

    if (!result.error && result.data) {
      await logActivity("Mengisi Laporan Harian", `Staff: ${values.staff} (${payload.report_date})`);
      return toDailyReport(result.data);
    }

    console.error("Supabase insert daily_reports failed:", result.error);

    // Save to local storage as safety backup so staff work is not lost
    const localList = getLocalDailyReports();
    const newReport = {
      ...payload,
      id: "local-" + Date.now(),
      reportDate: payload.report_date,
      reportTime: payload.report_time,
      tasksSummary: payload.tasks_summary,
      clientName: payload.client_name,
      status: payload.status,
      obstacles: payload.obstacles,
      tomorrowPlan: payload.tomorrow_plan,
      attachmentUrl: payload.attachment_url,
      notes: payload.notes,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    saveLocalDailyReports([newReport, ...localList]);

    let friendlyMsg = result.error?.message || "Akses ditolak";
    if (result.error?.code === "42501") {
      friendlyMsg = "Izin database Supabase belum diberikan (Permission Denied). Silakan jalankan script SQL fix_permissions di Supabase SQL Editor.";
    }
    throw new Error(`Gagal menyimpan ke database Supabase: ${friendlyMsg}`);
  }

  // Fallback to local storage if supabase not configured
  const localList = getLocalDailyReports();
  const newReport = {
    ...payload,
    id: "local-" + Date.now(),
    reportDate: payload.report_date,
    reportTime: payload.report_time,
    tasksSummary: payload.tasks_summary,
    clientName: payload.client_name,
    status: payload.status,
    obstacles: payload.obstacles,
    tomorrowPlan: payload.tomorrow_plan,
    attachmentUrl: payload.attachment_url,
    notes: payload.notes,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  saveLocalDailyReports([newReport, ...localList]);
  await logActivity("Mengisi Laporan Harian", `Staff: ${values.staff} (${payload.report_date})`);
  return newReport;
}

export async function updateDailyReport(id, values) {
  const updates = {
    staff: values.staff,
    report_date: values.reportDate,
    report_time: values.reportTime,
    tasks_summary: values.tasksSummary,
    client_name: values.clientName || null,
    status: values.status || "Selesai",
    obstacles: values.obstacles || null,
    tomorrow_plan: values.tomorrowPlan || null,
    attachment_url: values.attachmentUrl || null,
    notes: values.notes || null,
    updated_at: new Date().toISOString(),
  };

  if (supabase && !id.startsWith("local-")) {
    let { error } = await supabase.from("daily_reports").update(updates).eq("id", id);
    if (error && (error.code === "PGRST205" || error.code === "42P01")) {
      const fb = await supabase.from("laporan_harian").update(updates).eq("id", id);
      error = fb.error;
    }
    if (!error) {
      await logActivity("Mengubah Laporan Harian", `Staff: ${values.staff} (${values.reportDate})`);
      return;
    }
    console.error("Supabase update daily_reports failed:", error.message);
    throw new Error(`Gagal memperbarui di database Supabase: ${error.message}`);
  }

  // Fallback local
  const localList = getLocalDailyReports();
  const nextList = localList.map((r) =>
    r.id === id ? { ...r, ...values, updatedAt: new Date().toISOString() } : r,
  );
  saveLocalDailyReports(nextList);
  await logActivity("Mengubah Laporan Harian", `Staff: ${values.staff} (${values.reportDate})`);
}

export async function deleteDailyReport(id, staff = "Staff") {
  if (supabase && !id.startsWith("local-")) {
    let { error } = await supabase.from("daily_reports").delete().eq("id", id);
    if (error && (error.code === "PGRST205" || error.code === "42P01")) {
      const fb = await supabase.from("laporan_harian").delete().eq("id", id);
      error = fb.error;
    }
    if (!error) {
      await logActivity("Menghapus Laporan Harian", `Laporan oleh: ${staff}`);
      return;
    }
    console.error("Supabase delete daily_reports failed:", error.message);
    throw new Error(`Gagal menghapus di database Supabase: ${error.message}`);
  }

  const localList = getLocalDailyReports();
  saveLocalDailyReports(localList.filter((r) => r.id !== id));
  await logActivity("Menghapus Laporan Harian", `Laporan oleh: ${staff}`);
}

export async function updateUserPoints(id, points) {
  if (!supabase) throw new Error("Supabase belum dikonfigurasi.");
  const numericPoints = Math.round(Number(points || 0) * 100) / 100;
  const { error } = await supabase
    .from("users")
    .update({ points: numericPoints, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

async function awardPointsToPic(pic, points) {
  if (!supabase || !pic || points <= 0) return;

  const picNames = pic
    .split(/[,/&\-–—]|\bdan\b/i)
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);

  if (picNames.length === 0) return;

  const { data, error } = await supabase
    .from("users")
    .select("id,name,points");

  if (error) throw error;
  if (!data || data.length === 0) return;

  // Cocokkan secara case-insensitive
  const matchedUsers = data.filter((u) => {
    const uName = (u.name || "").toLowerCase().trim();
    return picNames.some(
      (name) => name === uName || name.includes(uName) || uName.includes(name)
    );
  });

  for (const user of matchedUsers) {
    const currentPts = Number(user.points ?? 0);
    const newPts = Math.round((currentPts + points) * 100) / 100;
    const { error: updateError } = await supabase
      .from("users")
      .update({
        points: newPts,
        updated_at: new Date().toISOString(),
      })
      .eq("id", user.id);

    if (updateError) throw updateError;
  }
}

function toTaskRow(values) {
  let title = values.title || "";
  if (values.is_overtime && !title.toLowerCase().includes("[lembur]")) {
    title = `[Lembur] ${title}`;
  } else if (values.is_overtime === false && title.toLowerCase().startsWith("[lembur] ")) {
    title = title.replace(/^\[lembur\]\s*/i, "");
  }

  return {
    title: title.trim(),
    client: values.client,
    pic: values.pic,
    deadline: values.deadline || null,
    status: values.status,
    points: values.points !== undefined ? Number(values.points) : 1,
    notes: values.notes,
    invoice_url: values.invoice_url,
  };
}

function toInternTaskRow(values) {
  return {
    assigner: values.assigner,
    intern: values.intern,
    date: values.date || null,
    title: values.title,
    attachment: values.attachment,
    status: values.status,
  };
}

function toTaxRow(values) {
  return {
    category: values.category,
    service: values.service,
    client: values.client,
    pic: values.pic,
    deadline: values.deadline || null,
    status: values.status,
    attachment: values.attachment,
    notes: values.notes,
  };
}

function toAttendanceRow(values) {
  return {
    staff: values.staff,
    date: values.date || null,
    check_in: values.checkIn || null,
    check_out: values.checkOut || null,
    status: values.status,
  };
}

function toUser(row) {
  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    email: String(row.email ?? ""),
    role: String(row.role ?? "staff"),
    phone: String(row.phone ?? ""),
    personalEmail: String(row.personal_email ?? row.email_pribadi ?? ""),
    avatar: String(
      row.avatar ?? initials(String(row.name ?? row.email ?? "U")),
    ),
    address: String(row.address ?? row.alamat ?? ""),
    emergencyContactName: String(row.emergency_contact_name ?? row.saudara_nama ?? ""),
    emergencyContactPhone: String(row.emergency_contact_phone ?? row.saudara_nomor ?? ""),
    status: String(row.status ?? "active"),
    is_first_login: Boolean(row.is_first_login),
    password_changed_at: row.password_changed_at
      ? String(row.password_changed_at)
      : null,
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
    points: Number(row.points ?? 0),
    attendanceRate: Number(row.attendance_rate ?? row.attendanceRate ?? 0),
    joinDate: (() => {
      if (row.join_date) return String(row.join_date).slice(0, 10);
      if (row.tanggal_bergabung) return String(row.tanggal_bergabung).slice(0, 10);
      try {
        const localJoinDates = JSON.parse(localStorage.getItem("umara_user_join_dates") || "{}");
        const val = localJoinDates[String(row.id)] || localJoinDates[String(row.name).toLowerCase().trim()];
        if (val) return String(val).slice(0, 10);
      } catch {}
      return "";
    })(),
  };
}

function toClient(row) {
  let meta = {};
  if (row.keterangan && typeof row.keterangan === "string" && row.keterangan.trim().startsWith("{")) {
    try {
      meta = JSON.parse(row.keterangan);
    } catch {}
  }

  return {
    id: String(row.id),
    name: String(row.name ?? ""),
    npwp: String(row.npwp ?? ""),
    type: String(row.type ?? "Badan"),
    status: String(row.status ?? "Aktif"),
    pic: String(row.pic ?? ""),
    email: String(row.email ?? ""),
    link_gdrive: String(row.link_gdrive ?? ""),
    keterangan_aktivasi: String(row.keterangan_aktivasi ?? ""),
    keterangan_konfirmasi: String(row.keterangan_konfirmasi ?? ""),
    password_djp: String(row.password_djp ?? ""),
    nik_op: String(row.nik_op ?? ""),
    password_coretax: String(row.password_coretax ?? ""),
    passphrase: String(row.passphrase ?? ""),
    kode_aktivasi: String(row.kode_aktivasi ?? ""),
    efin: String(row.efin ?? ""),
    alamat: String(row.alamat ?? ""),
    password_email: String(row.password_email ?? ""),
    no_telepon: String(row.no_telepon ?? ""),
    nik_pj: String(row.nik_pj ?? ""),
    npwp_pj: String(row.npwp_pj ?? ""),
    alamat_pj: String(row.alamat_pj ?? ""),
    konfirmasi: String(row.konfirmasi ?? ""),
    tanggal_mulai_kontrak: String(row.tanggal_mulai_kontrak ?? ""),
    tanggal_akhir_kontrak: String(row.tanggal_akhir_kontrak ?? ""),
    kontrak: String(row.kontrak ?? ""),
    keterangan: meta.notes !== undefined ? String(meta.notes) : String(row.keterangan ?? ""),
    spt_tahunan_2024: String(row.spt_tahunan_2024 ?? ""),
    pph_25: Boolean(row.pph_25 ?? meta.pph_25 ?? false),
    pph_final: Boolean(row.pph_final ?? meta.pph_final ?? false),
    ppn: Boolean(row.ppn ?? meta.ppn ?? false),
    pph_21: Boolean(row.pph_21 ?? meta.pph_21 ?? false),
  };
}

function toTask(row) {
  const isOvertime = Boolean(
    (row.title && row.title.toLowerCase().includes("[lembur]")) ||
    (row.notes && row.notes.toLowerCase().includes("[lembur]"))
  );

  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    client: String(row.client ?? ""),
    pic: String(row.pic ?? ""),
    deadline: String(row.deadline ?? ""),
    status: String(row.status ?? "todo"),
    points: Number(row.points ?? 1),
    notes: String(row.notes ?? ""),
    invoice_url: row.invoice_url ? String(row.invoice_url) : null,
    is_overtime: isOvertime,
  };
}

function toInternTask(row) {
  return {
    id: String(row.id),
    assigner: String(row.assigner ?? ""),
    intern: String(row.intern ?? ""),
    date: String(row.date ?? ""),
    title: String(row.title ?? ""),
    attachment: String(row.attachment ?? ""),
    status: String(row.status ?? "todo"),
  };
}

function toAttendance(row) {
  return {
    id: String(row.id),
    staff: String(row.staff ?? ""),
    date: String(row.date ?? ""),
    checkIn: String(row.check_in ?? row.checkIn ?? ""),
    checkOut: String(row.check_out ?? row.checkOut ?? ""),
    status: String(row.status ?? "Hadir"),
  };
}

function toTaxWork(row) {
  return {
    id: String(row.id),
    category: String(row.category ?? "SPT Masa"),
    service: String(row.service ?? ""),
    client: String(row.client ?? ""),
    pic: String(row.pic ?? ""),
    deadline: String(row.deadline ?? ""),
    status: String(row.status ?? "Draft"),
    attachment: String(row.attachment ?? ""),
    notes: String(row.notes ?? ""),
  };
}

function toTaxService(row) {
  return {
    id: String(row.id),
    category: String(row.category ?? ""),
    name: String(row.service_name ?? ""),
    basePoints: Number(row.base_points ?? 0),
  };
}

function toCalendarEvent(row) {
  return {
    id: String(row.id),
    title: String(row.title ?? ""),
    eventDate: String(row.event_date ?? ""),
    startTime: String(row.start_time ?? ""),
    endTime: String(row.end_time ?? ""),
    isAllDay: Boolean(row.is_all_day),
    location: String(row.location ?? ""),
    pic: String(row.pic ?? ""),
    notes: String(row.notes ?? ""),
    createdBy: String(row.created_by ?? ""),
    createdAt: String(row.created_at ?? ""),
  };
}

function toDailyReport(row) {
  return {
    id: String(row.id),
    staff: String(row.staff ?? ""),
    userId: row.user_id ? String(row.user_id) : null,
    reportDate: String(row.report_date ?? ""),
    reportTime: String(row.report_time ?? ""),
    tasksSummary: String(row.tasks_summary ?? ""),
    clientName: String(row.client_name ?? ""),
    status: String(row.status ?? "Selesai"),
    obstacles: String(row.obstacles ?? ""),
    tomorrowPlan: String(row.tomorrow_plan ?? ""),
    attachmentUrl: String(row.attachment_url ?? ""),
    notes: String(row.notes ?? ""),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

function buildAnalytics(clients, tasks, users, taxWorks, attendance) {
  // Generate data for last 6 months using actual creation dates if available, or just empty arrays mapped.
  // We don't have created_at on tasks/taxWorks objects after map (toTask, toTaxWork).
  // Let's use `deadline` for grouping since it exists.
  // If no deadline, fallback to current month.

  const months = [];
  const now = new Date();

  for (let i = 5; i >= 0; i--) {
    const targetMonth = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthStr = targetMonth.toLocaleString("id-ID", { month: "short" });
    const yearMonthStr = `${targetMonth.getFullYear()}-${String(targetMonth.getMonth() + 1).padStart(2, "0")}`;

    // Hitung pekerjaan yang memiliki deadline di bulan ini (atau selesai di bulan ini)
    const monthlyTasks = tasks.filter(
      (t) => t.deadline && t.deadline.startsWith(yearMonthStr),
    );
    const monthlyTaxWorks = taxWorks.filter(
      (t) => t.deadline && t.deadline.startsWith(yearMonthStr),
    );

    // We will aggregate done tasks and running tasks for that month
    const doneTasks = monthlyTasks.filter((t) => t.status === "done").length;
    const runningTasks = monthlyTasks.filter((t) => t.status !== "done").length;

    // Untuk klien dan points, kita ambil nilai akumulatif/global, karena kita belum menyimpan riwayat per bulan.
    months.push({
      month: monthStr,
      clients: clients.length, // kumulatif
      done:
        doneTasks +
        monthlyTaxWorks.filter((w) => w.status === "Selesai").length, // total task + tax selesai
      running:
        runningTasks +
        monthlyTaxWorks.filter((w) => w.status !== "Selesai").length,
      points: users.reduce((sum, u) => sum + (u.points || 0), 0), // kumulatif saat ini
    });
  }

  return months;
}

function initials(value) {
  return value
    .split(/\s|@/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}
