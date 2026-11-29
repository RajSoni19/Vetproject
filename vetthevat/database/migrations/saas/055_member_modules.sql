-- 055: Which parts of the app a team member may use: VAT, ORS or both (product owner, 2026-11-29).
-- Existing members and invitations keep both. Owner and Admin always have both.
ALTER TABLE web_auth.company_memberships ADD COLUMN IF NOT EXISTS modules text[] NOT NULL DEFAULT ARRAY['vat','ors']::text[];
ALTER TABLE web_auth.company_memberships DROP CONSTRAINT IF EXISTS membership_modules_valid;
ALTER TABLE web_auth.company_memberships ADD CONSTRAINT membership_modules_valid CHECK (cardinality(modules) BETWEEN 1 AND 2 AND modules <@ ARRAY['vat','ors']::text[]);
ALTER TABLE saas.team_invitations ADD COLUMN IF NOT EXISTS modules text[] NOT NULL DEFAULT ARRAY['vat','ors']::text[];
ALTER TABLE saas.team_invitations DROP CONSTRAINT IF EXISTS invitation_modules_valid;
ALTER TABLE saas.team_invitations ADD CONSTRAINT invitation_modules_valid CHECK (cardinality(modules) BETWEEN 1 AND 2 AND modules <@ ARRAY['vat','ors']::text[]);

-- Accepting an invitation gives the new member the access chosen on the invitation.
CREATE OR REPLACE FUNCTION saas.accept_team(p_hash text, p_token character)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 DECLARE actor uuid; candidate saas.team_invitations; account uuid; allowance integer; seats integer; existing_role text; BEGIN
 actor=saas.team_identity(p_hash);
 SELECT * INTO candidate FROM saas.team_invitations WHERE token_hash=p_token;
 IF NOT FOUND OR candidate.revoked_at IS NOT NULL OR candidate.expires_at<=now() OR candidate.email IS DISTINCT FROM (SELECT email FROM web_auth.users WHERE id=actor) THEN RAISE EXCEPTION 'Invitation unavailable for this identity' USING ERRCODE='42501'; END IF;
 SELECT a.id INTO account FROM saas.billing_accounts a JOIN saas.company_profiles cp ON cp.account_id=a.id WHERE cp.company_id=candidate.company_id AND cp.status='active' AND a.status='active' FOR UPDATE OF a;
 IF account IS NULL THEN RAISE EXCEPTION 'Active account required' USING ERRCODE='42501'; END IF;
 SELECT * INTO candidate FROM saas.team_invitations WHERE id=candidate.id FOR UPDATE;
 IF candidate.accepted_at IS NOT NULL THEN RETURN jsonb_build_object('companyId',candidate.company_id,'accepted',true); END IF;
 IF candidate.revoked_at IS NOT NULL OR candidate.expires_at<=now() THEN RAISE EXCEPTION 'Invitation expired or revoked' USING ERRCODE='42501'; END IF;
 SELECT seat_limit INTO allowance FROM saas.subscription_entitlements WHERE account_id=account AND status='active' AND verified_at IS NOT NULL AND source_reference IS NOT NULL FOR SHARE;
 SELECT count(DISTINCT m.user_id) INTO seats FROM web_auth.company_memberships m JOIN saas.company_profiles cp ON cp.company_id=m.company_id WHERE cp.account_id=account AND cp.status<>'archived' AND m.status='active' AND m.user_id<>actor;
 IF allowance IS NULL OR seats>=allowance THEN RAISE EXCEPTION 'Shared seat allowance reached' USING ERRCODE='23505'; END IF;
 SELECT role INTO existing_role FROM web_auth.company_memberships WHERE user_id=actor AND company_id=candidate.company_id;
 IF FOUND THEN RAISE EXCEPTION 'Existing membership requires an owner review' USING ERRCODE='23505'; END IF;
 INSERT INTO web_auth.company_memberships(user_id,company_id,role,status,modules) VALUES(actor,candidate.company_id,candidate.role,'active',candidate.modules);
 UPDATE saas.team_invitations SET accepted_at=now() WHERE id=candidate.id;
 INSERT INTO web_auth.audit_logs(actor_user_id,company_id,action) VALUES(actor,candidate.company_id,'team.invitation-accepted');
 RETURN jsonb_build_object('companyId',candidate.company_id,'accepted',true);
 END $function$;

-- The team list shows each member's and invitation's access.
CREATE OR REPLACE FUNCTION saas.team_snapshot(p_hash text, p_company uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
 DECLARE actor uuid; account uuid; BEGIN
 actor=saas.team_identity(p_hash);account=saas.team_context(actor,p_company);
 RETURN jsonb_build_object('members',coalesce((SELECT jsonb_agg(jsonb_build_object('userId',u.id,'name',u.full_name,'email',u.email,'role',m.role,'status',m.status,'modules',m.modules) ORDER BY u.full_name,u.id) FROM web_auth.company_memberships m JOIN web_auth.users u ON u.id=m.user_id WHERE m.company_id=p_company),'[]'::jsonb),
 'invitations',coalesce((SELECT jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'role',i.role,'modules',i.modules,'expiresAt',i.expires_at,'acceptedAt',i.accepted_at,'revokedAt',i.revoked_at) ORDER BY i.created_at DESC) FROM (SELECT * FROM saas.team_invitations WHERE company_id=p_company ORDER BY created_at DESC LIMIT 100) i),'[]'::jsonb));
 END $function$;

-- Set the access of a pending invitation (called straight after saas.invite_team).
CREATE OR REPLACE FUNCTION saas.set_team_invitation_modules(p_hash text, p_company uuid, p_invitation uuid, p_modules text[])
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
 DECLARE actor uuid; account uuid; BEGIN
 actor=saas.team_identity(p_hash);account=saas.team_context(actor,p_company);
 IF p_modules IS NULL OR cardinality(p_modules) NOT BETWEEN 1 AND 2 OR NOT p_modules <@ ARRAY['vat','ors']::text[] THEN RAISE EXCEPTION 'Invalid access' USING ERRCODE='22023'; END IF;
 UPDATE saas.team_invitations SET modules=p_modules WHERE id=p_invitation AND company_id=p_company AND accepted_at IS NULL AND revoked_at IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Pending invitation required' USING ERRCODE='23505'; END IF;
 INSERT INTO web_auth.audit_logs(actor_user_id,company_id,action,metadata) VALUES(actor,p_company,'team.invitation-access',jsonb_build_object('invitationId',p_invitation,'modules',to_jsonb(p_modules)));
 RETURN true;
 END $function$;

-- The company owner changes which parts of the app another member may use.
CREATE OR REPLACE FUNCTION saas.change_team_member_modules(p_hash text, p_company uuid, p_user uuid, p_modules text[])
 RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
 DECLARE actor uuid; account uuid; previous text; BEGIN
 actor=saas.team_identity(p_hash);account=saas.team_context(actor,p_company);
 IF NOT EXISTS(SELECT 1 FROM web_auth.company_memberships WHERE company_id=p_company AND user_id=actor AND role='Owner' AND status='active') OR p_user=actor THEN RAISE EXCEPTION 'Another member and company owner required' USING ERRCODE='42501'; END IF;
 IF p_modules IS NULL OR cardinality(p_modules) NOT BETWEEN 1 AND 2 OR NOT p_modules <@ ARRAY['vat','ors']::text[] THEN RAISE EXCEPTION 'Invalid access' USING ERRCODE='22023'; END IF;
 SELECT role INTO previous FROM web_auth.company_memberships WHERE company_id=p_company AND user_id=p_user FOR UPDATE;
 IF previous IS NULL OR previous='Owner' THEN RAISE EXCEPTION 'Owner membership cannot be changed here' USING ERRCODE='42501'; END IF;
 UPDATE web_auth.company_memberships SET modules=p_modules WHERE company_id=p_company AND user_id=p_user;
 INSERT INTO web_auth.audit_logs(actor_user_id,company_id,action,metadata) VALUES(actor,p_company,'team.member-access',jsonb_build_object('memberId',p_user,'modules',to_jsonb(p_modules)));
 RETURN true;
 END $function$;

-- The parts of the app the signed-in user may use in a company (the server checks this on every
-- VAT-only or ORS-only request). Owner and Admin always have both; no membership means none.
CREATE OR REPLACE FUNCTION saas.member_modules(p_company uuid)
 RETURNS text[] LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'pg_catalog'
AS $function$
 SELECT CASE WHEN m.role IN ('Owner','Admin') THEN ARRAY['vat','ors']::text[] ELSE m.modules END
   FROM web_auth.company_memberships m WHERE m.company_id=p_company AND m.user_id=saas.current_actor() AND m.status='active';
$function$;

REVOKE ALL ON FUNCTION saas.set_team_invitation_modules(text,uuid,uuid,text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION saas.change_team_member_modules(text,uuid,uuid,text[]) FROM PUBLIC;
REVOKE ALL ON FUNCTION saas.member_modules(uuid) FROM PUBLIC;
