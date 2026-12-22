-- Projets en ligne : comptes, travail à plusieurs, invitations et lien de lecture.
--
-- Les adresses e-mail ne sont pas vérifiées à l'inscription. Une adresse ne donne donc jamais de droit à elle seule :
-- pour rejoindre un projet, il faut l'adresse invitée ET le jeton du lien d'invitation.

create schema if not exists prive;
grant usage on schema prive to anon, authenticated;

create table public.projets (
  id uuid primary key default gen_random_uuid(),
  -- retro.json complet, tel quel, avec la carte sous la clé « carte ».
  source text not null check (octet_length(source) <= 2000000),
  -- Recopiés de `source` par le déclencheur, pour la liste des projets.
  titre text not null,
  annee int not null,
  -- Augmente à chaque enregistrement : on n'écrase que la version qu'on avait sous les yeux.
  version int not null default 1,
  -- Jeton du lien de lecture, ou rien si le projet est privé.
  partage uuid unique,
  modifie_le timestamptz not null default now(),
  modifie_par uuid references auth.users (id) on delete set null
);

create table public.membres (
  projet uuid not null references public.projets (id) on delete cascade,
  personne uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('proprietaire', 'editeur')),
  primary key (projet, personne)
);
create index membres_personne on public.membres (personne);

create table public.invitations (
  jeton uuid primary key default gen_random_uuid(),
  projet uuid not null references public.projets (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%' and length(email) <= 254),
  cree_le timestamptz not null default now(),
  unique (projet, email)
);

-- ——— Qui est qui ———
-- « security definer » : ces fonctions lisent `membres` sans repasser par ses propres règles.
create function prive.role_dans(p uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.membres where projet = p and personne = (select auth.uid());
$$;

-- Le dossier d'une photo est l'id de son projet. Comparé en texte : un dossier mal nommé ne provoque pas d'erreur.
create function prive.membre_du_dossier(dossier text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.membres where personne = (select auth.uid()) and projet::text = dossier);
$$;

create function prive.dossier_partage(dossier text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.projets where partage is not null and id::text = dossier);
$$;

-- ——— Enregistrement ———
create function prive.preparer_projet() returns trigger
language plpgsql set search_path = '' as $$
declare
  contenu jsonb;
begin
  begin
    contenu := new.source::jsonb;
    new.annee := (contenu ->> 'annee')::int;
  exception when others then
    raise exception 'contenu illisible' using errcode = '22023';
  end;
  new.titre := left(trim(contenu ->> 'titre'), 200);
  if coalesce(new.titre, '') = '' or new.annee is null then
    raise exception 'titre et annee sont obligatoires' using errcode = '22023';
  end if;
  if tg_op = 'UPDATE' then
    new.version := old.version + 1;
  end if;
  new.modifie_le := now();
  new.modifie_par := auth.uid();
  return new;
end;
$$;
create trigger preparer_projet before insert or update of source on public.projets
for each row execute function prive.preparer_projet();

-- ——— Règles d'accès ———
alter table public.projets enable row level security;
alter table public.membres enable row level security;
alter table public.invitations enable row level security;

revoke all on public.projets, public.membres, public.invitations from anon, authenticated;
grant select, delete on public.projets to authenticated;
grant update (source) on public.projets to authenticated;
grant select, delete on public.membres to authenticated;
grant select, delete on public.invitations to authenticated;
grant insert (projet, email) on public.invitations to authenticated;

create policy "Les membres lisent" on public.projets for select to authenticated
  using (prive.role_dans(id) is not null);
create policy "Les membres modifient" on public.projets for update to authenticated
  using (prive.role_dans(id) is not null) with check (prive.role_dans(id) is not null);
create policy "Le propriétaire supprime" on public.projets for delete to authenticated
  using (prive.role_dans(id) = 'proprietaire');

create policy "Les membres se voient" on public.membres for select to authenticated
  using (prive.role_dans(projet) is not null);
-- Le propriétaire retire quelqu'un, ou un éditeur s'en va. Le propriétaire reste : il peut supprimer le projet.
create policy "Retirer un éditeur" on public.membres for delete to authenticated
  using (role = 'editeur' and (personne = (select auth.uid()) or prive.role_dans(projet) = 'proprietaire'));

create policy "Le propriétaire gère les invitations" on public.invitations for all to authenticated
  using (prive.role_dans(projet) = 'proprietaire') with check (prive.role_dans(projet) = 'proprietaire');

-- ——— Fonctions appelées par le site ———
create function public.creer_projet(source text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  moi uuid := auth.uid();
  nouveau uuid;
begin
  if moi is null then
    raise exception 'connexion requise' using errcode = '42501';
  end if;
  -- Les inscriptions sont libres : une limite évite qu'un seul compte remplisse la base.
  if (select count(*) from public.membres m where m.personne = moi and m.role = 'proprietaire') >= 30 then
    raise exception 'limite de projets atteinte' using errcode = 'P0001', hint = 'limite';
  end if;
  insert into public.projets (source) values (creer_projet.source) returning id into nouveau;
  insert into public.membres (projet, personne, role) values (nouveau, moi, 'proprietaire');
  return nouveau;
end;
$$;

create function public.membres_du_projet(p uuid) returns table (personne uuid, email text, role text)
language sql stable security definer set search_path = '' as $$
  select m.personne, u.email::text, m.role
  from public.membres m join auth.users u on u.id = m.personne
  where m.projet = p and prive.role_dans(p) is not null
  order by m.role desc, u.email;
$$;

-- Active ou coupe le lien de lecture. Un lien coupé ne remarche jamais : le suivant est différent.
create function public.partager_projet(p uuid, actif boolean) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  jeton uuid := case when actif then gen_random_uuid() end;
begin
  if prive.role_dans(p) is distinct from 'proprietaire' then
    raise exception 'réservé au propriétaire' using errcode = '42501';
  end if;
  update public.projets set partage = jeton where id = p;
  return jeton;
end;
$$;

create function public.projet_partage(jeton uuid) returns table (id uuid, source text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.source from public.projets p where p.partage = jeton;
$$;

-- Ce que montre le lien d'invitation avant la connexion.
create function public.voir_invitation(jeton uuid) returns table (titre text, email text)
language sql stable security definer set search_path = '' as $$
  select p.titre, i.email from public.invitations i join public.projets p on p.id = i.projet
  where i.jeton = voir_invitation.jeton;
$$;

create function public.accepter_invitation(jeton uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  invitation public.invitations;
begin
  select i.* into invitation from public.invitations i
  join auth.users u on u.id = auth.uid() and lower(u.email) = i.email
  where i.jeton = accepter_invitation.jeton
  for update of i;
  if not found then
    raise exception 'invitation introuvable' using errcode = 'P0001', hint = 'invitation';
  end if;
  insert into public.membres (projet, personne, role) values (invitation.projet, auth.uid(), 'editeur')
  on conflict do nothing;
  delete from public.invitations i where i.jeton = invitation.jeton;
  return invitation.projet;
end;
$$;

revoke all on all functions in schema public from public, anon, authenticated;
grant execute on function public.creer_projet, public.membres_du_projet, public.partager_projet, public.accepter_invitation to authenticated;
grant execute on function public.projet_partage, public.voir_invitation to anon, authenticated;
revoke all on all functions in schema prive from public, anon, authenticated;
grant execute on function prive.role_dans, prive.membre_du_dossier to authenticated;
grant execute on function prive.dossier_partage to anon, authenticated;

-- ——— Photos : <id du projet>/photos/<nom> ———
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/svg+xml']);

create policy "Les membres lisent les photos" on storage.objects for select to authenticated
  using (bucket_id = 'photos' and prive.membre_du_dossier((storage.foldername(name))[1]));
create policy "Les membres ajoutent des photos" on storage.objects for insert to authenticated
  with check (bucket_id = 'photos' and prive.membre_du_dossier((storage.foldername(name))[1]));
create policy "Les membres retirent des photos" on storage.objects for delete to authenticated
  using (bucket_id = 'photos' and prive.membre_du_dossier((storage.foldername(name))[1]));
-- Lien de lecture : on peut ouvrir une photo dont on connaît le chemin, mais pas lister celles des projets partagés.
create policy "Les photos d'un projet partagé s'ouvrent" on storage.objects for select to anon, authenticated
  using (bucket_id = 'photos' and storage.operation() in ('storage.object.sign', 'storage.object.sign_many', 'storage.object.get_authenticated')
    and prive.dossier_partage((storage.foldername(name))[1]));
