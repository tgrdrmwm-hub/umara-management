import { supabase } from "./supabase";

const STORAGE_KEY = "umara_media_contents_v1";

function readLocal() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function writeLocal(list) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore storage errors
  }
}

function normalizeRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id || row.userId || null,
    staffName: row.staff_name || row.staffName || "",
    contentDate: row.content_date || row.contentDate || "",
    platform: row.platform || "Instagram",
    contentType: row.content_type || row.contentType || "Reels / Video",
    title: row.title || "",
    postUrl: row.post_url || row.postUrl || "",
    status: row.status || "Tayang",
    notes: row.notes || "",
    createdAt: row.created_at || row.createdAt || new Date().toISOString(),
  };
}

export function isIntanProfile(user) {
  if (!user) return false;
  const name = String(user.name || "").toLowerCase().trim();
  const email = String(user.email || "").toLowerCase().trim();
  const prefix = email.includes("@") ? email.split("@")[0] : email;
  return name.includes("intan") || prefix.includes("intan");
}

export async function fetchMediaContents(targetUser) {
  const targetId = targetUser?.id || null;
  const localList = readLocal()
    .map(normalizeRow)
    .filter((item) =>
      targetId ? item.userId === targetId || item.staffName.toLowerCase().includes("intan") : true,
    )
    .sort((a, b) => (b.contentDate || "").localeCompare(a.contentDate || ""));

  if (!supabase) return { items: localList, source: "local" };

  try {
    let query = supabase
      .from("media_contents")
      .select("*")
      .order("content_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (targetId) {
      query = query.or(`user_id.eq.${targetId},staff_name.ilike.%intan%`);
    }

    const { data, error } = await query;
    if (error) {
      return { items: localList, source: "local" };
    }
    return { items: (data || []).map(normalizeRow), source: "supabase" };
  } catch {
    return { items: localList, source: "local" };
  }
}

export async function createMediaContent(payload) {
  const nowIso = new Date().toISOString();
  const row = {
    user_id: payload.userId || null,
    staff_name: String(payload.staffName || "Intan").trim(),
    content_date: payload.contentDate || nowIso.slice(0, 10),
    platform: payload.platform || "Instagram",
    content_type: payload.contentType || "Reels / Video",
    title: String(payload.title || "").trim(),
    post_url: String(payload.postUrl || "").trim() || null,
    status: payload.status || "Tayang",
    notes: String(payload.notes || "").trim() || null,
    updated_at: nowIso,
  };

  if (supabase) {
    try {
      const { data, error } = await supabase
        .from("media_contents")
        .insert(row)
        .select()
        .single();
      if (!error && data) {
        return normalizeRow(data);
      }
    } catch {
      // Fallback to local
    }
  }

  const localItem = normalizeRow({
    id: `local_${Date.now()}`,
    ...row,
    created_at: nowIso,
  });
  const next = [localItem, ...readLocal()];
  writeLocal(next);
  return localItem;
}

export async function updateMediaContent(id, payload) {
  const nowIso = new Date().toISOString();
  const updates = {
    content_date: payload.contentDate,
    platform: payload.platform,
    content_type: payload.contentType,
    title: String(payload.title || "").trim(),
    post_url: String(payload.postUrl || "").trim() || null,
    status: payload.status,
    notes: String(payload.notes || "").trim() || null,
    updated_at: nowIso,
  };

  if (supabase && !String(id).startsWith("local_")) {
    try {
      const { data, error } = await supabase
        .from("media_contents")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (!error && data) {
        return normalizeRow(data);
      }
    } catch {
      // Fallback to local
    }
  }

  const next = readLocal().map((item) =>
    item.id === id ? normalizeRow({ ...item, ...updates }) : normalizeRow(item),
  );
  writeLocal(next);
  return next.find((item) => item.id === id) || null;
}

export async function deleteMediaContent(id) {
  if (supabase && !String(id).startsWith("local_")) {
    try {
      const { error } = await supabase.from("media_contents").delete().eq("id", id);
      if (!error) return true;
    } catch {
      // Fallback to local
    }
  }

  const next = readLocal().filter((item) => item.id !== id);
  writeLocal(next);
  return true;
}
