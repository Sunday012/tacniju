CREATE OR REPLACE FUNCTION public.save_dream_scenes(
    p_dream_id uuid,
    p_dream_date date,
    p_profile_id uuid,
    p_title text,
    p_scenes jsonb
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM public.profiles WHERE id = auth.uid() AND is_admin = true
    ) THEN
        RAISE EXCEPTION 'Admins only.' USING ERRCODE = '42501';
    END IF;

    IF jsonb_array_length(p_scenes) IS NULL OR jsonb_array_length(p_scenes) = 0
       OR EXISTS (
           SELECT 1 FROM jsonb_array_elements(p_scenes) AS scene(value)
           WHERE nullif(btrim(scene.value->>'body'), '') IS NULL
       ) THEN
        RAISE EXCEPTION 'Enter text for each dream scene.' USING ERRCODE = '22023';
    END IF;

    UPDATE public.dreams
    SET dream_date = p_dream_date,
        profile_id = p_profile_id,
        title = p_title,
        category_id = (p_scenes->0->>'category_id')::uuid,
        body = p_scenes->0->>'body'
    WHERE id = p_dream_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Dream record not found.' USING ERRCODE = 'P0002';
    END IF;

    DELETE FROM public.dream_scenes WHERE dream_id = p_dream_id;

    INSERT INTO public.dream_scenes (dream_id, category_id, scene_order, body)
    SELECT p_dream_id, (scene.value->>'category_id')::uuid, scene.position::integer, scene.value->>'body'
    FROM jsonb_array_elements(p_scenes) WITH ORDINALITY AS scene(value, position);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.save_dream_scenes(uuid, date, uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_dream_scenes(uuid, date, uuid, text, jsonb) TO authenticated;
