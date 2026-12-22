/** Rétrospective ouverte par défaut : un dossier de public/retros/. Surchargée par ?retro=… */
export const DEFAULT_RETRO = 'demo';

/**
 * Le projet Supabase des comptes et des projets en ligne. Vide, le site permet seulement de regarder.
 * La clé « publishable » est faite pour être publique : ce sont les règles de la base (supabase/migrations) qui
 * protègent les données. Ne jamais mettre ici une clé « secret » ou « service_role ».
 * Un fichier .env.local (VITE_SUPABASE_URL, VITE_SUPABASE_CLE) passe avant, pour essayer en local.
 */
export const SUPABASE = {
  url: import.meta.env.VITE_SUPABASE_URL ?? 'https://wwexpxnncwrlgdlemivy.supabase.co',
  cle: import.meta.env.VITE_SUPABASE_CLE ?? 'sb_publishable_M-vufiOfboU_nSVyAU6H2A_AZb0xcnJ',
};
