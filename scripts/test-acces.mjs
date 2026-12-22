// Vérifie les règles d'accès de la base sur le Supabase local (npx supabase start). Crée des comptes d'essai :
// ne pas le lancer sur le vrai projet.
//   npm run test:acces
import { createClient } from '@supabase/supabase-js';

const url = 'http://127.0.0.1:54321', cle = process.env.SUPABASE_CLE ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const n = Date.now(), sansCompte = createClient(url, cle, { auth: { persistSession: false } });
let echecs = 0;
const verifie = (nom, ok, vu) => { console.log(`${ok ? '✓' : '✗'} ${nom}`); if (!ok) { echecs++; console.log('   ', JSON.stringify(vu)); } };
const refuse = (nom, r) => verifie(`refusé : ${nom}`, !!r.error || !r.data || (Array.isArray(r.data) && !r.data.length), r);
const personne = async (nom) => {
  const c = createClient(url, cle, { auth: { persistSession: false } }), email = `${nom}-${n}@exemple.fr`;
  const { data, error } = await c.auth.signUp({ email, password: 'motdepasse1' });
  if (error) throw error;
  return Object.assign(c, { email, id: data.user.id });
};
const source = (titre) => JSON.stringify({ titre, annee: 2026, evenements: [] });
const image = new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'], { type: 'image/svg+xml' });

const [lea, max, eve] = await Promise.all(['lea', 'max', 'eve'].map(personne));
const { data: id, error } = await lea.rpc('creer_projet', { source: source('Projet') });
verifie('créer un projet', !!id, error);
refuse('créer sans compte', await sansCompte.rpc('creer_projet', { source: source('X') }));
refuse('créer avec un contenu illisible', await lea.rpc('creer_projet', { source: 'pas du json' }));
refuse('créer sans titre', await lea.rpc('creer_projet', { source: '{"annee":2026}' }));
const photo = `${id}/photos/a.svg`;
verifie('envoyer une photo', !(await lea.storage.from('photos').upload(photo, image)).error);

// Une étrangère, avec ou sans compte.
for (const [qui, c] of [['sans compte', sansCompte], ['avec un autre compte', eve]]) {
  refuse(`lire ${qui}`, await c.from('projets').select());
  refuse(`modifier ${qui}`, await c.from('projets').update({ source: source('Pris') }).eq('id', id).select('id'));
  refuse(`supprimer ${qui}`, await c.from('projets').delete().eq('id', id).select('id'));
  refuse(`voir les membres ${qui}`, await c.rpc('membres_du_projet', { p: id }));
  refuse(`s'ajouter comme membre ${qui}`, await c.from('membres').insert({ projet: id, personne: eve.id, role: 'editeur' }).select());
  refuse(`inviter ${qui}`, await c.from('invitations').insert({ projet: id, email: eve.email }).select());
  refuse(`partager ${qui}`, await c.rpc('partager_projet', { p: id, actif: true }));
  refuse(`lire une photo ${qui}`, await c.storage.from('photos').download(photo));
  refuse(`signer une photo ${qui}`, await c.storage.from('photos').createSignedUrl(photo, 60));
  refuse(`lister les photos ${qui}`, await c.storage.from('photos').list(`${id}/photos`));
  refuse(`envoyer une photo ${qui}`, await c.storage.from('photos').upload(`${id}/photos/${qui.length}.svg`, image));
  await c.storage.from('photos').remove([photo]);
}
verifie('la photo est toujours là', !!(await lea.storage.from('photos').download(photo)).data);

// Invitation : il faut le lien et la bonne adresse.
const { data: inv } = await lea.from('invitations').insert({ projet: id, email: max.email }).select().single();
refuse('voir les invitations avec un autre compte', await max.from('invitations').select());
refuse("accepter l'invitation d'un autre", await eve.rpc('accepter_invitation', { jeton: inv.jeton }));
refuse('accepter sans compte', await sansCompte.rpc('accepter_invitation', { jeton: inv.jeton }));
verifie("voir l'invitation avant de se connecter", (await sansCompte.rpc('voir_invitation', { jeton: inv.jeton })).data?.[0]?.email === max.email);
const accepte = await max.rpc('accepter_invitation', { jeton: inv.jeton });
verifie("accepter l'invitation", accepte.data === id, accepte);
refuse('la même invitation ne sert qu\'une fois', await max.rpc('accepter_invitation', { jeton: inv.jeton }));

// Un éditeur modifie le contenu, et rien d'autre.
const maj = (c, v, t) => c.from('projets').update({ source: source(t) }).eq('id', id).eq('version', v).select('version, titre, modifie_par');
const un = await maj(max, 1, 'Changé');
verifie('un éditeur enregistre', un.data?.[0]?.version === 2 && un.data[0].titre === 'Changé' && un.data[0].modifie_par === max.id, un);
refuse("on n'écrase pas une version plus récente", await maj(lea, 1, 'Vieux'));
verifie('deux enregistrements en même temps : un seul passe', (await Promise.all([maj(lea, 2, 'L'), maj(max, 2, 'M')])).filter((r) => r.data?.length).length === 1);
refuse('un éditeur force la version', await max.from('projets').update({ version: 99 }).eq('id', id).select());
refuse('un éditeur choisit le lien de lecture', await max.from('projets').update({ partage: inv.jeton }).eq('id', id).select());
refuse('un éditeur partage', await max.rpc('partager_projet', { p: id, actif: true }));
refuse('un éditeur invite', await max.from('invitations').insert({ projet: id, email: eve.email }).select());
refuse('un éditeur devient propriétaire', await max.from('membres').update({ role: 'proprietaire' }).eq('personne', max.id).select());
refuse('un éditeur retire la propriétaire', await max.from('membres').delete().eq('personne', lea.id).select());
refuse('un éditeur supprime le projet', await max.from('projets').delete().eq('id', id).select('id'));
verifie('un éditeur voit les membres', (await max.rpc('membres_du_projet', { p: id })).data?.length === 2);
verifie('un éditeur lit les photos', !!(await max.storage.from('photos').download(photo)).data);

// Lien de lecture.
const { data: jeton } = await lea.rpc('partager_projet', { p: id, actif: true });
const lu = await sansCompte.rpc('projet_partage', { jeton });
verifie('lire avec le lien', lu.data?.[0]?.id === id, lu);
const signe = await sansCompte.storage.from('photos').createSignedUrls([photo], 60);
verifie('voir une photo avec le lien', !!signe.data?.[0]?.signedUrl && (await fetch(signe.data[0].signedUrl)).ok, signe);
for (const [qui, c] of [['sans compte', sansCompte], ['avec un autre compte', eve]]) {
  refuse(`projet partagé : trouver la table ${qui}`, await c.from('projets').select());
  refuse(`projet partagé : lister les dossiers ${qui}`, await c.storage.from('photos').list());
  refuse(`projet partagé : lister les photos ${qui}`, await c.storage.from('photos').list(`${id}/photos`));
  refuse(`projet partagé : envoyer une photo ${qui}`, await c.storage.from('photos').upload(`${id}/photos/z${qui.length}.svg`, image));
  await c.storage.from('photos').remove([photo]);
}
verifie('la photo partagée est toujours là', !!(await lea.storage.from('photos').download(photo)).data);
await lea.rpc('partager_projet', { p: id, actif: false });
refuse('le lien coupé ne marche plus', await sansCompte.rpc('projet_partage', { jeton }));
refuse('ses photos non plus', { data: (await sansCompte.storage.from('photos').createSignedUrls([photo], 60)).data?.filter((d) => d.signedUrl) });

// Départ et suppression.
await lea.from('membres').delete().eq('personne', max.id).eq('projet', id);
refuse('une personne retirée ne lit plus', await max.from('projets').select());
refuse('ni ne modifie', await maj(max, 3, 'Encore'));
await lea.storage.from('photos').remove([photo]);
verifie('la propriétaire supprime', (await lea.from('projets').delete().eq('id', id).select('id')).data?.length === 1);

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est bon.');
process.exit(echecs ? 1 : 0);
