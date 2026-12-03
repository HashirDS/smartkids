import React, { useCallback, useEffect, useState } from 'react';
import Navbar from '../Navbar';
import { apiFetch } from '../../api';
import { Badge, Button, Card, Field, Input, Notice, Page } from '../ui/Kit';

const send = async (url, method = 'GET', body) => {
  const res = await apiFetch(url, { method, body: body ? JSON.stringify(body) : undefined });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.message || 'Something went wrong.');
  return out;
};

// /admin/families: every parent with their children, and linking after the admin has checked who they are.
const AdminFamilies = () => {
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState(null);
  const [link, setLink] = useState({ parent_email: '', child_username: '' });

  const load = useCallback(async () => {
    try {
      setData(await send('/api/admin/families'));
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
      setData({ parents: [], children_without_parent: [] });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const change = async (action, body) => {
    try {
      const out = await send(`/api/admin/families/${action}`, 'POST', body);
      setNotice({ tone: 'success', text: out.message });
      load();
      return true;
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
      return false;
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!window.confirm(`Have you checked that ${link.parent_email} is really this child's parent? They will be able to see and delete the child's data.`)) return;
    if (await change('link', link)) setLink({ parent_email: '', child_username: '' });
  };

  const set = (key) => (e) => setLink((v) => ({ ...v, [key]: e.target.value }));

  return (
    <>
      <Navbar />
      <Page title="Families" subtitle="Parents, their children, and children with no parent linked.">
        <Notice tone={notice?.tone} onClose={() => setNotice(null)}>{notice?.text}</Notice>

        <Card className="mb-6">
          <form onSubmit={submit} className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
            <Field label="Parent's email"><Input type="email" value={link.parent_email} onChange={set('parent_email')} required /></Field>
            <Field label="Child's login"><Input type="email" value={link.child_username} onChange={set('child_username')} required /></Field>
            <Button type="submit" variant="blue">Link</Button>
          </form>
        </Card>

        {!data ? (
          <p className="font-bold text-[#4A5578]">Loading…</p>
        ) : (
          <>
            <h2 className="landing-display mb-2 text-2xl font-bold text-[#1E2A55]">Parents ({data.parents.length})</h2>
            <div className="grid gap-4 lg:grid-cols-2">
              {data.parents.map((p) => (
                <Card key={p._id}>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="landing-display text-xl font-bold text-[#1E2A55]">{p.name}</p>
                      <p className="break-all text-sm font-semibold text-[#4A5578]">{p.email}</p>
                    </div>
                    {p.self_signup && <Badge color="#FFF1C7">Signed up at home</Badge>}
                  </div>
                  <ul className="mt-3 space-y-2">
                    {p.children.length === 0 && <li className="text-sm font-semibold text-[#6B7390]">No children yet.</li>}
                    {p.children.map((c) => (
                      <li key={c._id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#EEF2FF] px-3 py-2">
                        <span className="text-sm font-bold text-[#1E2A55]">
                          {c.name} <span className="font-mono text-xs text-[#6B7390]">{c.username}</span>
                          {c.school && <span className="block text-xs text-[#6B7390]">{c.school}</span>}
                        </span>
                        <Button
                          variant="light"
                          onClick={() => window.confirm(`Unlink ${c.name} from ${p.email}? Nothing is deleted.`)
                            && change('unlink', { parent_email: p.email, child_username: c.username })}
                        >
                          Unlink
                        </Button>
                      </li>
                    ))}
                  </ul>
                </Card>
              ))}
            </div>

            <h2 className="landing-display mb-2 mt-6 text-2xl font-bold text-[#1E2A55]">
              Children with no parent linked ({data.children_without_parent.length})
            </h2>
            <Card>
              <ul className="space-y-1">
                {data.children_without_parent.map((c) => (
                  <li key={c._id} className="flex flex-wrap justify-between gap-2 text-sm font-semibold text-[#1E2A55]">
                    <span>{c.name} <span className="text-[#6B7390]">{c.school}</span></span>
                    <button type="button" className="font-mono text-xs text-[#1E88FF] underline" onClick={() => setLink((v) => ({ ...v, child_username: c.username }))}>
                      {c.username}
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
      </Page>
    </>
  );
};

export default AdminFamilies;
