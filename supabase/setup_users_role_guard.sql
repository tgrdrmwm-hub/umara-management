-- ==============================================================
-- Non-Destructive Security Guard: Proteksi Kolom Hak Akses User
-- UMARA TAX CONSULTANT
--
-- Aman dijalankan berulang kali:
-- - TIDAK menghapus tabel, kolom, maupun baris data
-- - Mencegah user login biasa mengubah role, status, email, atau points
--   milik dirinya sendiri maupun user lain melalui API Supabase langsung.
-- - Owner, Developer, dan service_role tetap bebas mengelola data user.
-- ==============================================================

CREATE OR REPLACE FUNCTION public.prevent_user_privilege_escalation()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_role text;
BEGIN
  -- Izinkan operasi dari service_role / SQL Editor (auth.uid() IS NULL)
  IF auth.uid() IS NULL OR current_setting('request.jwt.claim.role', true) = 'service_role' THEN
    RETURN NEW;
  END IF;

  SELECT role INTO v_caller_role
    FROM public.users
   WHERE id = auth.uid()
   LIMIT 1;

  -- Owner & Developer tetap memiliki izin penuh
  IF v_caller_role IN ('owner', 'developer') THEN
    RETURN NEW;
  END IF;

  -- Tolak perubahan kolom hak akses / sensitif oleh role non-admin
  IF NEW.role IS DISTINCT FROM OLD.role
     OR NEW.status IS DISTINCT FROM OLD.status
     OR NEW.email IS DISTINCT FROM OLD.email
     OR NEW.points IS DISTINCT FROM OLD.points THEN
    RAISE EXCEPTION 'Akses ditolak: hanya Owner atau Developer yang dapat mengubah role, status, email akun, atau poin.';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_user_privilege_escalation ON public.users;
CREATE TRIGGER trg_prevent_user_privilege_escalation
  BEFORE UPDATE ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_user_privilege_escalation();
