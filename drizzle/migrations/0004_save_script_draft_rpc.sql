CREATE OR REPLACE FUNCTION public.save_script_draft(p_draft_id uuid, p_title text, p_account text, p_category text, p_duration integer, p_input jsonb, p_basic_info text, p_narration text, p_quality_check text, p_template_id text)
RETURNS public.script_drafts
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE uid uuid := auth.uid(); d public.script_drafts;
BEGIN
  IF uid IS NULL THEN RAISE EXCEPTION 'not_authenticated' USING ERRCODE = '42501'; END IF;
  IF p_draft_id IS NULL THEN
    INSERT INTO public.script_drafts(owner_id,title,account,category,duration,input,basic_info,narration,quality_check,template_id,updated_at)
    VALUES (uid,p_title,p_account,p_category,p_duration,coalesce(p_input,'{}'::jsonb),p_basic_info,p_narration,p_quality_check,coalesce(p_template_id,''),now()) RETURNING * INTO d;
  ELSE
    UPDATE public.script_drafts SET title=p_title,account=p_account,category=p_category,duration=p_duration,input=coalesce(p_input,'{}'::jsonb),basic_info=p_basic_info,narration=p_narration,quality_check=p_quality_check,template_id=coalesce(p_template_id,''),updated_at=now()
    WHERE id=p_draft_id AND owner_id=uid RETURNING * INTO d;
    IF d.id IS NULL THEN RAISE EXCEPTION 'draft_not_found' USING ERRCODE = 'P0002'; END IF;
  END IF;
  INSERT INTO public.script_versions(draft_id,owner_id,basic_info,narration,quality_check) VALUES (d.id,uid,d.basic_info,d.narration,d.quality_check);
  RETURN d;
END $$;
REVOKE ALL ON FUNCTION public.save_script_draft(uuid,text,text,text,integer,jsonb,text,text,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_script_draft(uuid,text,text,text,integer,jsonb,text,text,text,text) TO authenticated;