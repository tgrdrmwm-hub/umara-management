  -- ==============================================================
  -- Non-Destructive Setup: Tabel Tracker Konten Media (Mbak Intan)
  -- UMARA TAX CONSULTANT
  --
  -- Aman dijalankan berulang kali:
  -- - Tidak menghapus tabel, kolom, maupun data eksisting
  -- - Hanya membuat tabel baru public.media_contents
  -- ==============================================================

  CREATE TABLE IF NOT EXISTS public.media_contents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
    staff_name text NOT NULL,
    content_date date NOT NULL DEFAULT current_date,
    platform text NOT NULL DEFAULT 'Instagram',
    content_type text NOT NULL DEFAULT 'Reels / Video',
    title text NOT NULL,
    post_url text,
    status text NOT NULL DEFAULT 'Tayang',
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
  );

  CREATE INDEX IF NOT EXISTS idx_media_contents_date ON public.media_contents(content_date DESC);
  CREATE INDEX IF NOT EXISTS idx_media_contents_staff ON public.media_contents(staff_name);

  ALTER TABLE public.media_contents ENABLE ROW LEVEL SECURITY;

  DO $$
  BEGIN
    DROP POLICY IF EXISTS "media contents access for owner dev and owner-user" ON public.media_contents;
    CREATE POLICY "media contents access for owner dev and owner-user"
      ON public.media_contents
      FOR ALL
      TO authenticated
      USING (
        auth.uid() = user_id
        OR EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = auth.uid()
            AND u.role IN ('owner', 'developer')
        )
      )
      WITH CHECK (
        auth.uid() = user_id
        OR EXISTS (
          SELECT 1 FROM public.users u
          WHERE u.id = auth.uid()
            AND u.role IN ('owner', 'developer')
        )
      );
  EXCEPTION WHEN duplicate_object THEN NULL;
  END $$;

  GRANT ALL ON TABLE public.media_contents TO authenticated;
  GRANT ALL ON TABLE public.media_contents TO service_role;
