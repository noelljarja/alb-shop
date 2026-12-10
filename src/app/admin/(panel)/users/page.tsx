import { desc } from "drizzle-orm";
import { db, schema } from "@/db";
import { addUser, deleteUser, resetUserPassword, setUserActive } from "../../actions";
import { button, buttonLight, Card, Flash, input, timeAgo } from "../../ui";
import { SubmitButton } from "@/app/admin/SubmitButton";

export default async function UsersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const users = await db.select().from(schema.users).orderBy(desc(schema.users.createdAt));
  return (
    <>
      <h1 className="text-xl font-bold">Stats users</h1>
      <p className="text-stone-500">
        People who can sign in at <a href="/stats/login" className="underline">/stats/login</a> to see visits, searches and clicks. They cannot change anything.
      </p>
      <Flash msg={sp.msg} />

      <Card title="Add a user">
        <form action={addUser} className="grid gap-3 md:grid-cols-4 md:items-end">
          <label className="block">
            <span className="mb-1 block font-medium">Name</span>
            <input name="name" required maxLength={120} className={input} />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium">Email</span>
            <input name="email" type="email" required className={input} />
          </label>
          <label className="block">
            <span className="mb-1 block font-medium">Password (min. 10 characters)</span>
            <input name="password" type="password" required minLength={10} autoComplete="new-password" className={input} />
          </label>
          <SubmitButton className={button}>Add user</SubmitButton>
        </form>
      </Card>

      <Card title={`Users (${users.length})`}>
        {users.length === 0 ? (
          <p className="text-stone-500">No users yet.</p>
        ) : (
          <table className="w-full text-left [&_td]:px-2 [&_th]:px-2">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1.5">Name</th>
                <th>Email</th>
                <th>Status</th>
                <th>Last sign-in</th>
                <th>New password</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id} className="border-t border-stone-100 align-middle">
                  <td className="py-2 font-medium">{u.name}</td>
                  <td>{u.email}</td>
                  <td>{u.active ? <span className="text-green-800">active</span> : <span className="text-stone-400">deactivated</span>}</td>
                  <td className="text-stone-500">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : "never"}</td>
                  <td>
                    <form action={resetUserPassword} className="flex gap-1.5">
                      <input type="hidden" name="id" value={u.id} />
                      <input name="password" type="password" minLength={10} required autoComplete="new-password" placeholder="min. 10" className={`${input} w-32`} />
                      <SubmitButton className={buttonLight}>Set</SubmitButton>
                    </form>
                  </td>
                  <td className="flex justify-end gap-1.5 py-2">
                    <form action={setUserActive}>
                      <input type="hidden" name="id" value={u.id} />
                      <input type="hidden" name="active" value={u.active ? "0" : "1"} />
                      <SubmitButton className={buttonLight}>{u.active ? "Deactivate" : "Reactivate"}</SubmitButton>
                    </form>
                    <form action={deleteUser}>
                      <input type="hidden" name="id" value={u.id} />
                      <SubmitButton className={`${buttonLight} text-red-700`} pendingLabel="Deleting…" confirm="Delete this user?">Delete</SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </>
  );
}
