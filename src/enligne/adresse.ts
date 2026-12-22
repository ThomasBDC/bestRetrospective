import { SUPABASE } from '../config';

/** Ce que les pages ont besoin de savoir des projets en ligne sans charger Supabase. */
export const EN_LIGNE = !!(SUPABASE.url && SUPABASE.cle);
export const PAGE_PROJETS = '?page=projets';

const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
/** ?retro=<uuid> : un projet dont on est membre. */
export const estProjet = (id: string) => new RegExp(`^${UUID}$`).test(id);
/** ?retro=partage-<uuid> : un projet ouvert par son lien de lecture. */
export const estPartage = (id: string) => new RegExp(`^partage-${UUID}$`).test(id);
/** On ne modifie que ce qui est en ligne. Exception : avec `npm run dev`, les fichiers de public/retros/. */
export const modifiable = (id: string) => (EN_LIGNE && estProjet(id)) || (import.meta.env.DEV && !estPartage(id));
