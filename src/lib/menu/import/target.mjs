// Which main category an admin chose to import into. Pure and testable.
import { nameKey } from './parse-menu.mjs';

/**
 * choice: { id } an existing main category of this client | { newName } create (or reuse by name) | {} follow the file.
 * mainCategories: THIS client's rows only, so an id belonging to another client can never be selected.
 * Returns { name: string|null, mainCategories } with the chosen row last, so it wins if two names differ only in capitals.
 * Throws Error(plain message).
 */
export function resolveImportTarget({ id = '', newName = '' } = {}, mainCategories) {
  const typed = String(newName).replace(/\s+/g, ' ').trim();
  if (id && typed) throw new Error('Choose an existing main category or type a new one, not both.');
  let row = null;
  if (id) {
    row = mainCategories.find((m) => m.id === id);
    if (!row) throw new Error('That main category does not belong to this client any more. Close this window and open it again.');
  } else if (typed) {
    if (typed.length < 2 || typed.length > 80) throw new Error('The new main category name must be 2 to 80 characters.');
    row = mainCategories.find((m) => nameKey(m.name) === nameKey(typed)) ?? null;
    if (!row) return { name: typed, mainCategories };
  } else return { name: null, mainCategories };
  return { name: row.name, mainCategories: [...mainCategories.filter((m) => m !== row), row] };
}
