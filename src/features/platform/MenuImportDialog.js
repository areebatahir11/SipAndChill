"use client";
import { useEffect, useRef, useState } from "react";
import { Alert, Button, Modal, Pill } from "@/components/ui";
import { api } from "@/lib/api-client";
import { money } from "@/lib/format";
import ImportTarget from "./ImportTarget";
import ImportMainCategory, { NEW, targetFields } from "./ImportMainCategory";

const send = (clientId, clientSlug, file, apply, target) => {
  const form = new FormData();
  form.append("file", file);
  form.append("client", clientSlug);
  form.append("apply", String(apply));
  for (const [k, v] of Object.entries(target)) form.append(k, v);
  return api(`/api/platform/clients/${clientId}/menu-import`, {
    method: "POST",
    body: form,
  });
};

function change(r) {
  if (r.status === "new") return <Pill tone="ok">New</Pill>;
  if (r.status === "same") return <Pill tone="off">No change</Pill>;
  const parts = [];
  if (r.oldPrice !== r.price)
    parts.push(`Price ${money(r.oldPrice)} → ${money(r.price)}`);
  if (r.category && r.oldCategory !== r.category)
    parts.push(`Section ${r.oldCategory ?? "none"} → ${r.category}`);
  if (r.newDescription) parts.push(`Description: ${r.description}`);
  return <span className="text-[13px]">{parts.join(" · ")}</span>;
}

/** Step 1: choose the client's Excel/CSV. Step 2: see exactly what will happen (nothing is saved yet). Step 3: confirm. */
export default function MenuImportDialog({
  clientId,
  clientName,
  clientSlug,
  onImported,
  onClose,
}) {
  const input = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [mains, setMains] = useState(null); // this client's main categories
  const [choice, setChoice] = useState("");
  const [newName, setNewName] = useState("");
  const [previewed, setPreviewed] = useState(null); // the target the preview on screen was made for
  const latest = useRef(0); // only the answer to the newest preview request may be shown

  useEffect(() => {
    let live = true;
    api(`/api/platform/clients/${clientId}/main-categories`)
      .then((rows) => live && setMains(rows))
      .catch((err) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [clientId]);

  const target = targetFields(choice, newName);
  // Apply is allowed only while the screen shows the preview of exactly the current choice.
  const stale = JSON.stringify(target) !== JSON.stringify(previewed);

  async function runPreview(f, t) {
    const ticket = ++latest.current;
    setPreview(null);
    setPreviewed(null);
    setError("");
    if (!f || !t) {
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const p = await send(clientId, clientSlug, f, false, t);
      if (ticket !== latest.current) return;
      setPreview(p);
      setPreviewed(t);
    } catch (err) {
      if (ticket !== latest.current) return;
      setError(err.message);
    }
    setBusy(false);
  }
  function chooseTarget(value) {
    setChoice(value);
    runPreview(file, targetFields(value, newName));
  }
  function choose(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setFile(f);
    runPreview(f, target);
  }
  async function apply() {
    setBusy(true);
    setError("");
    try {
      const r = await send(clientId, clientSlug, file, true, previewed);
      setResult(r);
      onImported(
        `Menu imported into ${clientName}: ${r.created} new item${r.created === 1 ? "" : "s"}, ${r.updated} updated, ${r.categoriesCreated} new section${r.categoriesCreated === 1 ? "" : "s"}, ${r.mainCategoriesCreated} new main categor${r.mainCategoriesCreated === 1 ? "y" : "ies"}, ${r.categoriesMoved} section${r.categoriesMoved === 1 ? "" : "s"} moved.`,
      );
    } catch (err) {
      setError(err.message);
    }
    setBusy(false);
  }

  const c = preview?.counts;
  // Placing existing categories under a main category is a change too, even when no item changes.
  const nothing = c && c.newItems + c.updates + c.categoryMoves + c.newMainCategories === 0;
  const itemChanges = c ? c.newItems + c.updates : 0;
  return (
    <Modal wide title="Import menu from Excel" onClose={onClose}>
      {result ? (
        <>
          <Alert tone="success">
            Done. {result.created} new item{result.created === 1 ? "" : "s"}{" "}
            added, {result.updated} updated, {result.categoriesCreated} new
            section{result.categoriesCreated === 1 ? "" : "s"},{" "}
            {result.mainCategoriesCreated} new main categor
            {result.mainCategoriesCreated === 1 ? "y" : "ies"},{" "}
            {result.categoriesMoved} section
            {result.categoriesMoved === 1 ? "" : "s"} moved. Next, upload
            their pictures.
          </Alert>
          <div className="mt-4 flex justify-end">
            <Button variant="primary" onClick={onClose}>
              Done
            </Button>
          </div>
        </>
      ) : (
        <>
          <ImportTarget clientName={clientName} clientSlug={clientSlug} />
          {mains ? (
            <ImportMainCategory
              mains={mains}
              choice={choice}
              newName={newName}
              disabled={busy && Boolean(preview)} // locked only while the import itself is saving
              onChoose={chooseTarget}
              onNewName={(v) => {
                setNewName(v);
                latest.current += 1; // any preview still loading is for an old name
                setBusy(false);
                setError("");
                setPreview(null);
                setPreviewed(null);
              }}
              onNewNameDone={() => {
                if (choice === NEW && stale) runPreview(file, target);
              }}
            />
          ) : (
            !error && <p className="text-graphite">Loading this client&apos;s main categories…</p>
          )}
          <p className="mb-2 mt-0 font-semibold">2. Choose the menu file</p>
          <p className="mt-0 text-graphite">
            Choose the client&apos;s menu file (.xlsx or .csv) with Category,
            Item and Price columns. A Main Category column
            is optional.{" "}
            <a
              className="font-medium underline"
              href="/templates/menu-import-template.xlsx"
              download
            >
              Download the template
            </a>
            . Nothing is saved until you confirm.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant={preview ? "secondary" : "primary"}
              disabled={busy || !target}
              onClick={() => input.current?.click()}
            >
              {busy && !preview
                ? "Reading…"
                : file
                  ? "Choose another file"
                  : "Choose file"}
            </Button>
            {file && <span className="text-graphite">{file.name}</span>}
          </div>
          <input
            ref={input}
            type="file"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="hidden"
            onChange={choose}
          />
          {!target && (
            <p className="mb-0 mt-2 text-[13px] text-graphite">
              Choose a main category in step 1 first.
            </p>
          )}
          {error && <Alert className="mt-3">{error}</Alert>}

          {preview && (
            <>
              <p className="mb-0 mt-4 font-semibold">
                {preview.target
                  ? `Everything in this file goes into: ${preview.target}`
                  : "Main categories are taken from the file"}
              </p>
              {preview.categoryMoves.some((m) => m.from) && (
                <Alert className="mt-2">
                  Some sections will leave the main category they are in now.
                  Check the list below before importing.
                </Alert>
              )}
              <div className="mt-4 flex flex-wrap gap-2 text-sm">
                <Pill tone="ok">
                  {c.newItems} new item{c.newItems === 1 ? "" : "s"}
                </Pill>
                <Pill tone="neutral">{c.updates} to update</Pill>
                <Pill tone="off">{c.unchanged} unchanged</Pill>
                <Pill tone="ok">
                  {c.newCategories} new section
                  {c.newCategories === 1 ? "" : "s"}
                </Pill>
                {c.newMainCategories > 0 && (
                  <Pill tone="ok">
                    {c.newMainCategories} new main categor
                    {c.newMainCategories === 1 ? "y" : "ies"}
                  </Pill>
                )}
                {c.categoryMoves > 0 && (
                  <Pill tone="neutral">
                    {c.categoryMoves} section{c.categoryMoves === 1 ? "" : "s"}{" "}
                    to move
                  </Pill>
                )}
                {c.problems > 0 && (
                  <Pill tone="alert">
                    {c.problems} problem{c.problems === 1 ? "" : "s"}
                  </Pill>
                )}
              </div>
              {preview.errors.length > 0 && (
                <Alert className="mt-3">
                  <b>Fix these rows in the file, then choose it again:</b>
                  <ul className="mb-0 mt-1.5 list-disc pl-5">
                    {preview.errors.map((e) => (
                      <li key={e.row}>
                        Row {e.row}: {e.message}
                      </li>
                    ))}
                  </ul>
                </Alert>
              )}
              {preview.categoryMoves.length > 0 && (
                <ul className="mb-0 mt-3 list-disc pl-5 text-[13px]">
                  {preview.categoryMoves.map((m) => (
                    <li key={m.categoryId}>
                      Section <b>{m.name}</b>: {m.from ?? "no main category"} →{" "}
                      {m.to}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-3 max-h-[40vh] overflow-auto rounded-xl border border-peach">
                <table className="w-full border-collapse text-sm">
                  <thead className="sticky top-0 bg-blush text-left">
                    <tr>
                      <th className="px-3 py-2">Row</th>
                      <th className="px-3 py-2">Main category</th>
                      <th className="px-3 py-2">Section</th>
                      <th className="px-3 py-2">Item</th>
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">What happens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {preview.rows.map((r) => (
                      <tr key={r.row} className="border-t border-blush">
                        <td className="px-3 py-1.5 text-graphite">{r.row}</td>
                        <td className="px-3 py-1.5">{r.mainCategory ?? "—"}</td>
                        <td className="px-3 py-1.5">{r.category ?? "—"}</td>
                        <td className="px-3 py-1.5 font-medium">{r.name}</td>
                        <td className="whitespace-nowrap px-3 py-1.5">
                          {money(r.price)}
                        </td>
                        <td className="px-3 py-1.5">{change(r)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mb-0 mt-2 text-[13px] text-graphite">
                Importing only adds items, updates items with the same name and
                places sections under main categories. It never deletes or hides
                anything.
              </p>
              <div className="mt-4 flex justify-end gap-2">
                <Button variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  variant="accent"
                  disabled={busy || stale || preview.errors.length > 0 || nothing}
                  onClick={apply}
                >
                  {busy
                    ? "Importing…"
                    : nothing
                      ? "Nothing to import"
                      : itemChanges === 0
                        ? `Apply changes to ${clientName}`
                        : `Import ${itemChanges} item${itemChanges === 1 ? "" : "s"} into ${clientName}`}
                </Button>
              </div>
            </>
          )}
        </>
      )}
    </Modal>
  );
}
