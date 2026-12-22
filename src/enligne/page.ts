import '@fontsource-variable/inter/opsz.css';
import './style.css';
import { DEFAULT_RETRO } from '../config';
import { el } from '../modes/rpg/ui/dom';
import { lireFichier, pickFile } from '../retro/fichier';
import { RetroError } from '../retro/load';
import { effacerAncienne, lireAncienne, ouvrirSesPhotos } from './ancienne';
import * as api from './projets';

/** « Mes projets » : le compte, la liste des projets, les invitations et le partage. */
export async function mount(root: HTMLElement) {
  const params = new URLSearchParams(location.search), jeton = params.get('invitation');
  document.title = 'Mes projets';
  const alerte = el('p', { class: 'pr-alerte', role: 'alert', hidden: true }), info = el('p', { class: 'pr-info', role: 'status', hidden: true });
  const corps = el('main');
  root.append(el('div', { class: 'pr' }, el('header', {}, el('h1', { text: 'Mes projets' }), el('a', { href: './', text: 'Accueil' })), alerte, info, corps));

  const montrer = (box: HTMLElement, text: string) => { box.textContent = text; box.hidden = !text; };
  const dire = (text: string) => { montrer(alerte, ''); montrer(info, text); };
  const phrase = (e: unknown) => (e instanceof RetroError ? [e.message, ...e.details.slice(0, 3)].join(' ') : `Ça n'a pas marché : ${(e as Error).message}.`);
  /** Lance une action depuis un bouton : il est bloqué pendant ce temps, et une erreur s'affiche en haut. */
  const agir = async (b: HTMLButtonElement, action: () => Promise<void>) => {
    if (b.disabled) return;
    b.disabled = true;
    montrer(alerte, ''); montrer(info, '');
    try {
      await action();
    } catch (e) {
      montrer(info, '');
      montrer(alerte, phrase(e));
      alerte.scrollIntoView({ block: 'nearest' });
    } finally {
      b.disabled = false;
    }
  };
  const bouton = (text: string, action: () => Promise<void>, cls = '') => { const b = el('button', { type: 'button', class: cls || undefined, text, onclick: () => void agir(b, action) }); return b; };
  const copier = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch { prompt('Copie ce lien :', text); }
  };
  const adresse = (search: string) => new URL(search, location.href.split(/[?#]/)[0]).href;
  let serie = 0;
  const champ = (nom: string, input: HTMLInputElement, note?: string) => {
    input.id = `pr-f${++serie}`;
    return el('div', { class: 'pr-champ' }, el('label', { for: input.id, text: nom }), input, note ? el('small', { text: note }) : null);
  };

  // ——— Connexion ———
  const pageCompte = (invite: { titre: string; email: string } | null, nouveau: boolean) => {
    const email = el('input', { type: 'email', autocomplete: 'email', required: true, maxlength: 254 });
    const passe = el('input', { type: 'password', autocomplete: nouveau ? 'new-password' : 'current-password', required: true, minlength: nouveau ? 8 : undefined });
    if (invite) email.value = invite.email;
    const ok = el('button', { type: 'submit', class: 'pr-fort', text: nouveau ? 'Créer mon compte' : 'Se connecter' });
    const form = el('form', { class: 'pr-compte', onsubmit: (e) => {
      e.preventDefault();
      void agir(ok, async () => {
        await (nouveau ? api.inscription : api.connexion)(email.value.trim(), passe.value);
        await entrer();
      });
    } },
      el('h2', { text: nouveau ? 'Créer un compte' : 'Se connecter' }),
      invite ? el('p', { text: `Tu es invité à modifier « ${invite.titre} ». Utilise l'adresse ${invite.email}.` }) : null,
      champ('Adresse e-mail', email),
      champ('Mot de passe', passe, nouveau ? 'Au moins 8 caractères. Garde-le bien : le site ne peut pas envoyer de nouveau mot de passe.' : undefined),
      ok,
      el('button', { type: 'button', class: 'pr-lien', text: nouveau ? "J'ai déjà un compte" : 'Créer un compte', onclick: () => { montrer(alerte, ''); pageCompte(invite, !nouveau); } }));
    corps.replaceChildren(form);
    (email.value ? passe : email).focus();
  };

  // ——— Projets ———
  const ouvrirNeuf = (r: { id: string; absentes: string[] }) => {
    if (r.absentes.length) alert(`Le projet est en ligne, mais sans ${r.absentes.length > 1 ? 'ces photos introuvables' : 'cette photo introuvable'} : ${r.absentes.join(', ')}`);
    location.href = `?mode=editeur&retro=${r.id}`;
  };
  const creation = () => {
    const titre = el('input', { type: 'text', required: true, maxlength: 200, autocomplete: 'off' }), annee = el('input', { type: 'number', required: true, min: 1900, max: 2200, step: 1 });
    annee.value = String(new Date().getFullYear());
    const ok = el('button', { type: 'submit', class: 'pr-fort', text: 'Créer' });
    const form = el('form', { class: 'pr-neuf', hidden: true, onsubmit: (e) => {
      e.preventDefault();
      void agir(ok, async () => ouvrirNeuf(await api.creer({ titre: titre.value.trim(), annee: Number(annee.value), evenements: [] }, DEFAULT_RETRO)));
    } }, champ('Titre', titre), champ('Année', annee), ok);
    const fichier = bouton('Importer un fichier', async () => {
      const f = await pickFile();
      if (!f) return;
      const raw = await lireFichier(f);
      dire('Mise en ligne…');
      ouvrirNeuf(await api.creer(raw, DEFAULT_RETRO));
    });
    /** Un bouton qui montre ou cache ce qui le suit. */
    const deplier = (text: string, box: HTMLElement, cls?: string, ouvert?: () => void) => {
      const b = el('button', { type: 'button', class: cls, text, 'aria-expanded': 'false', onclick: () => { box.hidden = !box.hidden; b.setAttribute('aria-expanded', String(!box.hidden)); if (!box.hidden) ouvert?.(); } });
      return b;
    };
    const zero = deplier('Partir de zéro', form, undefined, () => titre.focus());
    const choix = el('div', { class: 'pr-choix', hidden: true }, el('div', { class: 'pr-actions' }, zero, fichier), form);
    return el('section', { class: 'pr-creer' }, deplier('Nouveau projet', choix, 'pr-fort', () => zero.focus()), choix);
  };
  /** Ce qui reste du temps où l'éditeur gardait une rétrospective dans le navigateur. Disparaît une fois en ligne. */
  const restee = (moi: api.Compte) => {
    const a = lireAncienne();
    if (!a) return null;
    const titre = `${String(a.raw.titre ?? 'Sans titre')} ${String(a.raw.annee ?? '')}`.trim();
    return el('section', { class: 'pr-projet pr-restee' }, el('div', { class: 'pr-tete' },
      el('div', {}, el('h2', { text: `« ${titre} » n'est pas en ligne` }), el('p', { text: "Cette copie est seulement dans ce navigateur. Mets-la en ligne pour continuer à la modifier, ou supprime-la si tu n'en as plus besoin." })),
      el('div', { class: 'pr-actions' },
        bouton('Mettre en ligne', async () => {
          dire('Mise en ligne…');
          await ouvrirSesPhotos();
          const r = await api.creer(a.raw, a.base);
          // S'il manque une photo, on garde la copie : elle est peut-être encore récupérable.
          if (!r.absentes.length) await effacerAncienne();
          ouvrirNeuf(r);
        }, 'pr-fort'),
        bouton('Supprimer', async () => {
          if (!confirm(`Supprimer la copie de « ${titre} » gardée dans ce navigateur ? On ne peut pas revenir en arrière. Tes projets en ligne ne changent pas.`)) return;
          await effacerAncienne();
          await pageProjets(moi);
        }, 'pr-danger'))));
  };

  const reglages = async (p: api.Projet, moi: api.Compte, box: HTMLElement) => {
    const chef = p.role === 'proprietaire', [gens, attente] = await Promise.all([api.membres(p.id), chef ? api.invitations(p.id) : []]);
    const refaire = () => reglages(p, moi, box);
    const lien = (i: api.Invitation) => adresse(`?invitation=${i.jeton}`);
    const personnes = el('ul', {}, ...gens.map((m) => el('li', {},
      el('span', { text: `${m.email}${m.personne === moi.id ? ' (toi)' : ''}` }), el('small', { text: m.role === 'proprietaire' ? 'Propriétaire' : 'Peut modifier' }),
      chef && m.role === 'editeur' ? bouton('Retirer', async () => { if (!confirm(`${m.email} ne pourra plus voir ni modifier « ${p.titre} ». Continuer ?`)) return; await api.retirer(p.id, m.personne); await refaire(); }) : null)),
    ...attente.map((i) => el('li', {}, el('span', { text: i.email }), el('small', { text: 'Invitation en attente' }),
      bouton('Copier le lien', async () => { await copier(lien(i)); dire(`Lien copié. Envoie-le à ${i.email} : il ne marche qu'avec cette adresse.`); }),
      bouton('Annuler', async () => { await api.annulerInvitation(i.jeton); await refaire(); }))));

    const email = el('input', { type: 'email', required: true, autocomplete: 'off', maxlength: 254 }), ok = el('button', { type: 'submit', text: 'Inviter' });
    const inviter = el('form', { class: 'pr-inviter', onsubmit: (e) => {
      e.preventDefault();
      void agir(ok, async () => {
        const v = email.value.trim().toLowerCase();
        if (gens.some((m) => m.email.toLowerCase() === v)) throw new Error('cette personne fait déjà partie du projet');
        const i = await api.inviter(p.id, v);
        await copier(lien(i));
        await refaire();
        dire(`Lien d'invitation copié. Envoie-le à ${i.email} : il ne marche qu'avec cette adresse.`);
      });
    } }, champ('Inviter quelqu\'un à modifier', email, "Le site n'envoie pas d'e-mail : il te donne un lien à transmettre."), ok);

    const lecture = (j: string) => adresse(`?retro=partage-${j}`);
    const partage = el('div', { class: 'pr-partage' }, el('h3', { text: 'Lien de lecture' }),
      el('p', { text: p.partage ? 'Toute personne qui a le lien peut regarder, sans compte et sans rien pouvoir changer.' : 'Privé : seules les personnes ci-dessus peuvent regarder.' }),
      el('div', { class: 'pr-actions' },
        p.partage ? bouton('Copier le lien', async () => { await copier(lecture(p.partage!)); dire('Lien de lecture copié.'); }) : null,
        !chef ? null : p.partage
          ? bouton('Couper le lien', async () => { if (!confirm('Le lien ne marchera plus, même si tu en crées un autre plus tard. Continuer ?')) return; p.partage = await api.partager(p.id, false); await refaire(); })
          : bouton('Créer un lien', async () => { p.partage = await api.partager(p.id, true); await copier(lecture(p.partage!)); await refaire(); dire('Lien de lecture créé et copié.'); })));

    const fin = chef
      ? bouton('Supprimer le projet', async () => { if (!confirm(`Supprimer « ${p.titre} » et ses photos pour tout le monde ? On ne peut pas revenir en arrière.`)) return; await api.supprimer(p.id); await pageProjets(moi); dire('Projet supprimé.'); }, 'pr-danger')
      : bouton('Quitter le projet', async () => { if (!confirm(`Tu ne pourras plus voir ni modifier « ${p.titre} ». Continuer ?`)) return; await api.retirer(p.id, moi.id); await pageProjets(moi); }, 'pr-danger');
    box.replaceChildren(el('h3', { text: 'Personnes' }), personnes, ...(chef ? [inviter] : []), partage, el('div', { class: 'pr-actions' }, fin));
  };

  const pageProjets = async (moi: api.Compte) => {
    const projets = await api.lister();
    const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'long', timeStyle: 'short' });
    const carte = (p: api.Projet) => {
      const box = el('div', { class: 'pr-reglages', hidden: true });
      const ouvrir = bouton('Partager et gérer', async () => {
        if (box.hidden) await reglages(p, moi, box);
        box.hidden = !box.hidden;
        ouvrir.setAttribute('aria-expanded', String(!box.hidden));
      });
      ouvrir.setAttribute('aria-expanded', 'false');
      const titre = el('input', { type: 'text', required: true, maxlength: 200, autocomplete: 'off' }), ok = el('button', { type: 'submit', class: 'pr-fort', text: 'Renommer' });
      const fermer = () => { nom.hidden = true; tete.hidden = false; renommer.focus(); };
      const nom = el('form', { class: 'pr-renommer', hidden: true, onkeydown: (e) => { if ((e as KeyboardEvent).key === 'Escape') fermer(); }, onsubmit: (e) => {
        e.preventDefault();
        const v = titre.value.trim();
        if (!v || v === p.titre) return fermer();
        void agir(ok, async () => { await api.renommer(p.id, v); await pageProjets(moi); dire(`Projet renommé en « ${v} ».`); });
      } }, champ('Titre du projet', titre), ok, el('button', { type: 'button', text: 'Annuler', onclick: fermer }));
      const renommer = el('button', { type: 'button', text: 'Renommer', onclick: () => { titre.value = p.titre; tete.hidden = true; nom.hidden = false; titre.focus(); titre.select(); } });
      const tete = el('div', { class: 'pr-tete' },
        el('div', {}, el('h2', {}, el('a', { href: `?retro=${p.id}`, text: `${p.titre} ${p.annee}` })), el('p', { text: `Enregistré le ${date.format(new Date(p.modifie_le))}${p.role === 'editeur' ? ' · partagé avec toi' : ''}` })),
        el('div', { class: 'pr-actions' }, el('a', { class: 'pr-fort', href: `?mode=editeur&retro=${p.id}`, text: 'Modifier' }), renommer, ouvrir));
      return el('li', { class: 'pr-projet' }, tete, nom, box);
    };
    corps.replaceChildren(
      el('div', { class: 'pr-moi' }, el('span', { text: moi.email }), bouton('Se déconnecter', async () => { await api.deconnexion(); pageCompte(null, false); }, 'pr-lien')),
      ...[restee(moi)].filter((n) => n !== null),
      creation(),
      projets.length ? el('ul', { class: 'pr-liste' }, ...projets.map(carte)) : el('p', { class: 'pr-vide', text: "Aucun projet pour l'instant. Crées-en un avec « Nouveau projet »." }));
  };

  // ——— Arrivée ———
  const entrer = async () => {
    const moi = await api.compte();
    if (!moi) {
      const invite = jeton ? await api.voirInvitation(jeton) : null;
      if (jeton && !invite) montrer(alerte, "Cette invitation n'existe plus. Elle a déjà servi, ou elle a été annulée.");
      return pageCompte(invite, !!invite);
    }
    if (jeton) {
      try {
        location.replace(`?retro=${await api.accepterInvitation(jeton)}`);
        return;
      } catch (e) {
        const invite = await api.voirInvitation(jeton).catch(() => null);
        history.replaceState(null, '', invite ? location.search : '?page=projets');
        await pageProjets(moi);
        montrer(alerte, !invite ? phrase(e) : invite.email === moi.email.toLowerCase() ? phrase(e)
          : `L'invitation à « ${invite.titre} » est pour ${invite.email}. Déconnecte-toi, puis connecte-toi avec cette adresse.`);
        return;
      }
    }
    // Retour à l'adresse demandée avant la connexion : seulement une adresse de ce site.
    const suite = params.get('suite');
    if (suite?.startsWith('?') && !new URLSearchParams(suite).has('page')) { location.replace(suite); return; }
    await pageProjets(moi);
  };
  try {
    await entrer();
  } catch (e) {
    montrer(alerte, phrase(e));
  }
}
