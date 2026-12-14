DROP POLICY IF EXISTS "Guests submit pending resources" ON public.resources;
DROP POLICY IF EXISTS "Signed-in submit pending, moderators publish" ON public.resources;
CREATE POLICY "Moderators add resources" ON public.resources FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin'::public.app_role)));
REVOKE INSERT, UPDATE, DELETE ON public.resources FROM anon;
ALTER TABLE public.resources ALTER COLUMN status SET DEFAULT 'approved'::public.resource_status;