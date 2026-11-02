REVOKE ALL ON public.script_request_log FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.script_request_log TO authenticated;
GRANT ALL ON public.script_request_log TO service_role;
REVOKE ALL ON FUNCTION public.consume_script_quota() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.consume_script_quota() TO authenticated;