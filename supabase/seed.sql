-- Seed data for LOCAL development and CI only (docs/conventions/database.md §6).
-- Fictional data only — this repository is public. Must stay idempotent (`on conflict do nothing`).
-- Never run it on a hosted project: the password below is public.

-- Local sign-in: test@example.test / local-test-password
-- Envelopes, accounts and a sample budget are created by fn_initialize_user at the first sign-in.
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, recovery_token, email_change_token_new, email_change
) values (
  '00000000-0000-0000-0000-000000000000', 'e0000000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'test@example.test',
  extensions.crypt('local-test-password', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', ''
) on conflict do nothing;

insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
values (
  'e0000000-0000-4000-8000-000000000002', 'e0000000-0000-4000-8000-000000000001',
  'e0000000-0000-4000-8000-000000000001', 'email',
  '{"sub":"e0000000-0000-4000-8000-000000000001","email":"test@example.test","email_verified":true}',
  now(), now(), now()
) on conflict do nothing;
