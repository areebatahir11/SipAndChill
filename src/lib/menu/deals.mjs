// A deal's contents are typed in the item's description, separated by commas, "+" or new lines.
import { norm } from './art-kind.mjs';

const DEAL = /\b(?:deals?|combos?)\b/;
export const isDeal = (name, category = '') => DEAL.test(norm(name)) || DEAL.test(norm(category));

export const dealContents = (description) => String(description ?? '').split(/[,+;\n]/).map((s) => s.trim()).filter(Boolean);
