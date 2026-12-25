-- Allow signed-in users to create their own initial workspace.
-- The function is SECURITY INVOKER, checks auth.uid(), and relies on RLS;
-- organization ownership and trial billing are created by guarded triggers.
revoke all on function public.bootstrap_workspace_v3(text,text,text,text,text,text,text,text,text) from public;
revoke all on function public.bootstrap_workspace_v3(text,text,text,text,text,text,text,text,text) from anon;
grant execute on function public.bootstrap_workspace_v3(text,text,text,text,text,text,text,text,text) to authenticated;
