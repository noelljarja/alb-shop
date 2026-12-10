import { asc } from "drizzle-orm";
import { db, schema } from "@/db";
import { updateCategory } from "../../../actions";
import { buttonLight, input } from "../../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

export default async function CategoryTree() {
  const cats = await db.select().from(schema.categories).orderBy(asc(schema.categories.sort));
  const tops = cats.filter((c) => !c.parentId);
  const Row = ({ c, child }: { c: (typeof cats)[number]; child?: boolean }) => (
    <form action={updateCategory.bind(null, c.id)} className={`grid grid-cols-12 items-start gap-2 border-t border-stone-100 py-2 ${child ? "pl-6" : ""}`}>
      <input name="icon" defaultValue={c.icon ?? ""} className={`${input} col-span-1`} placeholder="icon" />
      <input name="nameSq" defaultValue={c.nameSq} className={`${input} col-span-2`} />
      <input name="nameEn" defaultValue={c.nameEn} className={`${input} col-span-2`} />
      <textarea name="keywords" defaultValue={c.keywords.join(", ")} rows={2} className={`${input} col-span-6 font-mono text-xs`} />
      <div className="col-span-1 flex flex-col gap-1">
        <SubmitButton className={buttonLight} pendingLabel="Saving…">Save</SubmitButton>
        <span className="text-xs text-stone-400">/{c.slug}</span>
      </div>
    </form>
  );
  return (
    <>
      <h1 className="text-xl font-bold">Category tree</h1>
      <p className="text-stone-500">
        Keywords decide automatic mapping (lowercase, no ë/ç needed). Words of 5+ letters also match as prefixes (“kepuc” matches “këpucët”). A keyword starting with @ only counts when the parent category also appears in the shop's category path. After editing, use “Re-run automatic mapping” on the mapping page.
      </p>
      <div className="rounded-xl border border-stone-200 bg-white p-4">
        <div className="grid grid-cols-12 gap-2 pb-1 text-xs uppercase text-stone-500">
          <span className="col-span-1">Icon</span>
          <span className="col-span-2">Albanian</span>
          <span className="col-span-2">English</span>
          <span className="col-span-6">Keywords</span>
        </div>
        {tops.map((t) => (
          <div key={t.id}>
            <Row c={t} />
            {cats.filter((c) => c.parentId === t.id).map((c) => (
              <Row key={c.id} c={c} child />
            ))}
          </div>
        ))}
      </div>
    </>
  );
}
