"use client";
import { Input } from "@/components/ui";
import { DEFAULT_ICON } from "@/lib/menu/main-categories.mjs";

export const FILE = "file"; // follow the file's own Main Category column
export const NEW = "new";

/** The form fields the server expects for a choice, or null while the choice is incomplete. */
export function targetFields(choice, newName) {
  if (!choice) return null;
  if (choice === FILE) return {};
  if (choice === NEW)
    return newName.trim().length >= 2 ? { newMainCategory: newName.trim() } : null;
  return { mainCategoryId: choice };
}

function Option({ value, choice, onChoose, disabled, icon, title, hint }) {
  const on = choice === value;
  return (
    <label className={`flex cursor-pointer items-start gap-2.5 rounded-xl border-2 p-3 ${on ? "border-night bg-blush" : "border-peach hover:border-taupe"}`}>
      <input type="radio" name="import-target" className="mt-1 accent-night" checked={on} disabled={disabled} onChange={() => onChoose(value)} />
      <span aria-hidden className="text-xl leading-6">{icon}</span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="block text-[12.5px] text-graphite">{hint}</span>
      </span>
    </label>
  );
}

/** Step 1 of the import: which side of THIS client's menu is this file for? Nothing is pre-selected on purpose. */
export default function ImportMainCategory({ mains, choice, newName, disabled, onChoose, onNewName, onNewNameDone }) {
  const props = { choice, onChoose, disabled };
  return (
    <fieldset className="m-0 mb-4 border-0 p-0">
      <legend className="mb-2 font-semibold">1. Which main category is this menu for?</legend>
      <div className="grid gap-2 [grid-template-columns:repeat(auto-fill,minmax(230px,1fr))]">
        {mains.map((m) => (
          <Option key={m.id} {...props} value={m.id} icon={m.icon || DEFAULT_ICON}
            title={m.isActive ? m.name : `${m.name} (hidden)`}
            hint={m.categories.length ? m.categories.join(", ") : "No categories yet"} />
        ))}
        <Option {...props} value={NEW} icon="➕" title="New main category" hint="Create it for this client" />
        <Option {...props} value={FILE} icon="📄" title="As written in the file" hint="Uses the Main Category column. Without one, nothing is placed." />
      </div>
      {choice === NEW && (
        <div className="mt-2 max-w-sm">
          <Input autoFocus aria-label="New main category name" placeholder="Type the name" maxLength={80} value={newName} disabled={disabled}
            onChange={(e) => onNewName(e.target.value)} onBlur={onNewNameDone}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onNewNameDone(); } }} />
        </div>
      )}
    </fieldset>
  );
}
