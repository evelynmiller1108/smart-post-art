CREATE TABLE public.script_request_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL DEFAULT auth.uid(),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
GRANT SELECT ON public.script_request_log TO authenticated;
GRANT ALL ON public.script_request_log TO service_role;
ALTER TABLE public.script_request_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY request_log_owner_read ON public.script_request_log FOR SELECT TO authenticated USING (owner_id = auth.uid());
CREATE INDEX script_request_log_owner_time ON public.script_request_log(owner_id, requested_at);
CREATE OR REPLACE FUNCTION public.consume_script_quota()
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE uid uuid := auth.uid(); n integer; oldest timestamptz; t timestamptz;
BEGIN
 IF uid IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('script-quota:' || uid::text, 0));
 t := pg_catalog.clock_timestamp();
 SELECT count(*), min(requested_at) INTO n, oldest FROM public.script_request_log WHERE owner_id = uid AND requested_at > t - interval '1 hour';
 IF n >= 20 THEN RETURN pg_catalog.jsonb_build_object('allowed', false, 'limit', 20, 'remaining', 0, 'retry_after', greatest(1, ceil(extract(epoch FROM oldest + interval '1 hour' - t))::integer)); END IF;
 INSERT INTO public.script_request_log(owner_id, requested_at) VALUES(uid, t);
 RETURN pg_catalog.jsonb_build_object('allowed', true, 'limit', 20, 'remaining', 19-n, 'retry_after', 0);
END;
$$;
REVOKE ALL ON FUNCTION public.consume_script_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_script_quota() TO authenticated;
CREATE OR REPLACE FUNCTION public.script_knowledge_deduplicate()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 IF auth.uid() IS NOT NULL AND NEW.owner_id IS DISTINCT FROM auth.uid() THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE = '42501'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('script-import:' || NEW.owner_id::text, 0));
 IF EXISTS (SELECT 1 FROM public.script_knowledge k WHERE k.owner_id = NEW.owner_id AND k.id <> NEW.id AND (lower(btrim(k.title)) = lower(btrim(NEW.title)) OR (btrim(NEW.sequence) <> '' AND lower(btrim(k.sequence)) = lower(btrim(NEW.sequence))))) THEN
 RAISE EXCEPTION 'Duplicate script sequence or title' USING ERRCODE = '23505';
 END IF;
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.script_knowledge_deduplicate() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER script_knowledge_deduplicate_before_write BEFORE INSERT OR UPDATE OF owner_id, sequence, title ON public.script_knowledge FOR EACH ROW EXECUTE FUNCTION public.script_knowledge_deduplicate();