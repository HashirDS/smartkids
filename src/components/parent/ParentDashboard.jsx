import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Navbar from '../Navbar';
import { apiFetch } from '../../api';
import { useT } from '../../i18n';
import { logout } from '../../auth';
import { Badge, Button, Card, EmptyState, Field, Input, LoginCard, Modal, Notice, Page } from '../ui/Kit';

const CARD_COLORS = ['#FFF1C7', '#E0F1FF', '#FFE3EC', '#DDF7E6'];

const send = async (url, method = 'GET', body) => {
  const res = await apiFetch(url, { method, body: body ? JSON.stringify(body) : undefined });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.message || 'Something went wrong.');
  return out;
};

const lastSeen = (value, t) => {
  if (!value) return t('parent.notStarted');
  const days = Math.floor((Date.now() - new Date(value).getTime()) / 86400000);
  if (Number.isNaN(days)) return '';
  if (days <= 0) return t('parent.activeToday');
  if (days === 1) return t('parent.activeYesterday');
  return t('parent.activeDaysAgo', { n: days });
};

const Stat = ({ value, label }) => (
  <div className="rounded-2xl bg-white/80 px-3 py-2">
    <p className="landing-display text-2xl font-bold text-[#1E2A55]">{value}</p>
    <p className="text-xs font-bold text-[#6B7390]">{label}</p>
  </div>
);

const ChildCard = ({ child, color, onNewPassword, onDownload, onDelete }) => {
  const { t, lang } = useT();
  const week = child.week || {};
  const learned = Object.entries(child.by_category || {}).filter(([, n]) => n > 0);
  const where = [child.class_name, child.level, child.school_name].filter(Boolean).join(' · ');

  return (
    <Card color={color}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="landing-display text-3xl font-bold text-[#1E2A55]">{child.first_name} {child.last_name}</h2>
          <p className="font-semibold text-[#4A5578]">{where}</p>
          {child.teachers?.length > 0 && (
            <p className="text-sm font-semibold text-[#6B7390]">{t('parent.teacher')}: {child.teachers.join(', ')}</p>
          )}
        </div>
        <Badge color="#fff">{lastSeen(child.last_activity, t)}</Badge>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat value={child.stars} label={t('parent.stars')} />
        <Stat value={child.items_learned} label={t('parent.thingsLearned')} />
        <Stat
          value={week.speaking_tries ?? 0}
          label={`${t('parent.speakingWeek')}${week.speaking_accuracy != null ? ` · ${t('parent.clear', { n: week.speaking_accuracy })}` : ''}`}
        />
        <Stat
          value={week.quizzes ?? 0}
          label={`${t('parent.quizzesWeek')}${week.quiz_average != null ? ` · ${t('parent.average', { n: week.quiz_average })}` : ''}`}
        />
      </div>

      {(child.streak > 0 || child.badges?.length > 0) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {child.streak > 0 && <Badge color="#FFE8D6" text="#C2410C">🔥 {t('parent.streakDays', { n: child.streak })}</Badge>}
          {child.badges?.length > 0 && (
            <span className="text-sm font-bold text-[#1E2A55]" title={child.badges.map((b) => b.title).join(', ')}>
              {t('parent.badges')}: <span dir="ltr">{child.badges.map((b) => b.emoji).join(' ')}</span>
            </span>
          )}
        </div>
      )}

      <div className="mt-4">
        <p className="text-sm font-bold text-[#1E2A55]">{t('parent.learnedSoFar')}</p>
        {learned.length ? (
          <div className="mt-1 flex flex-wrap gap-1.5">
            {learned.map(([key, n]) => <Badge key={key} color="#fff">{t(`lessons.${key}`)} · {n}</Badge>)}
          </div>
        ) : (
          <p className="text-sm font-semibold text-[#6B7390]">{t('parent.nothingYet')}</p>
        )}
      </div>

      {child.recent_quizzes?.length > 0 && (
        <div className="mt-4">
          <p className="text-sm font-bold text-[#1E2A55]">{t('parent.recentQuizzes')}</p>
          <ul className="mt-1 space-y-1">
            {child.recent_quizzes.map((q) => (
              <li key={q.when + q.category} className="flex justify-between rounded-xl bg-white/70 px-3 py-1.5 text-sm font-semibold text-[#1E2A55]">
                <span>{t(`lessons.${q.category}`)}</span>
                <span dir="ltr">{q.score}/{q.total} · {new Date(q.when).toLocaleDateString(lang === 'en' ? undefined : `${lang}-PK`)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#1E2A55]/10 pt-3">
        <p className="text-sm font-semibold text-[#4A5578]">
          {t('parent.login')}: <span dir="ltr" className="select-all font-mono text-[#1E2A55]">{child.username}</span>
        </p>
        <Button variant="light" onClick={() => onNewPassword(child)}>{t('parent.newPassword')}</Button>
      </div>
      <div className="mt-2 flex flex-wrap justify-end gap-2">
        <Button variant="light" onClick={() => onDownload(child)}>{t('parent.download')}</Button>
        <Button variant="danger" onClick={() => onDelete(child)}>{t('parent.deleteData')}</Button>
      </div>
    </Card>
  );
};

const AddChildModal = ({ onClose, onAdded, onLinked }) => {
  const { t, dir } = useT();
  const [mode, setMode] = useState('new');           // 'new' child, or link one who has a login
  const [values, setValues] = useState({ code: '', child_first_name: '', child_last_name: '', username: '', password: '' });
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (key) => (e) => setValues((v) => ({ ...v, [key]: key === 'code' ? e.target.value.toUpperCase() : e.target.value }));
  const needsConsent = mode === 'new' && !values.code.trim();

  const submit = async (e) => {
    e.preventDefault();
    if (needsConsent && !consent) {
      setError(t('parent.consentNeeded'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (mode === 'link') {
        await send('/api/parent/children/link', 'POST', { username: values.username.trim(), password: values.password });
        onLinked();
      } else {
        const { code, child_first_name, child_last_name } = values;
        onAdded(await send('/api/parent/children', 'POST', { code: code.trim(), child_first_name, child_last_name, consent }), child_first_name);
      }
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  const choose = (next) => () => {
    setMode(next);
    setError('');
  };

  return (
    <Modal title={t('parent.addChild')} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3" dir={dir}>
        <div className="flex flex-wrap gap-2">
          <Button variant={mode === 'new' ? 'blue' : 'light'} aria-pressed={mode === 'new'} onClick={choose('new')}>{t('parent.newChild')}</Button>
          <Button variant={mode === 'link' ? 'blue' : 'light'} aria-pressed={mode === 'link'} onClick={choose('link')}>{t('parent.hasLogin')}</Button>
        </div>
        <Notice tone="error">{error}</Notice>
        {mode === 'new' ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('parent.childFirst')}><Input value={values.child_first_name} onChange={set('child_first_name')} maxLength={60} required /></Field>
              <Field label={t('parent.lastName')}><Input value={values.child_last_name} onChange={set('child_last_name')} maxLength={60} /></Field>
            </div>
            <Field label={t('parent.classCodeOptional')} hint={t('parent.classCodeOptionalHint')}>
              <Input value={values.code} onChange={set('code')} placeholder="KG1-A7F3" maxLength={12} dir="ltr" />
            </Field>
            {needsConsent && (
              <label className="flex items-start gap-2 text-sm font-semibold text-[#4A5578]">
                <input type="checkbox" className="mt-1 h-4 w-4" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>{t('parent.consent')}</span>
              </label>
            )}
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-[#4A5578]">{t('parent.linkHint')}</p>
            <Field label={t('parent.childLogin')}><Input type="email" value={values.username} onChange={set('username')} dir="ltr" autoComplete="off" required /></Field>
            <Field label={t('join.password')}><Input type="password" value={values.password} onChange={set('password')} dir="ltr" autoComplete="off" required /></Field>
          </>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="light" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" disabled={busy}>{busy ? t('parent.adding') : t('parent.addChild')}</Button>
        </div>
      </form>
    </Modal>
  );
};

// Asks the parent to type a word (the child's name, or DELETE) before deleting anything.
const ConfirmDelete = ({ title, text, word, onClose, onConfirm }) => {
  const { t, dir } = useT();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const matches = typed.trim().toLowerCase() === word.toLowerCase();
  return (
    <Modal title={title} onClose={onClose}>
      <div dir={dir} className="space-y-3">
        <Notice tone="error">{error}</Notice>
        <p className="font-semibold text-[#4A5578]">{text}</p>
        <Field label={word === 'DELETE' ? t('parent.typeDelete') : t('parent.typeName', { name: word })}>
          <Input value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="light" onClick={onClose}>{t('common.cancel')}</Button>
          <Button
            variant="danger"
            disabled={!matches || busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onConfirm(typed.trim());
              } catch (e) {
                setError(e.message);
                setBusy(false);
              }
            }}
          >
            {t('parent.deleteNow')}
          </Button>
        </div>
      </div>
    </Modal>
  );
};

// /parent: a parent's children, their progress, and email settings.
const ParentDashboard = () => {
  const { t, dir } = useT();
  const [data, setData] = useState(null);
  const [notice, setNotice] = useState(null);
  const [adding, setAdding] = useState(false);
  const [login, setLogin] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const navigate = useNavigate();

  const download = async (child) => {
    try {
      const res = await apiFetch(`/api/parent/children/${child._id}/export`);
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message || 'Download failed.');
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement('a');
      a.href = url;
      a.download = `ai-tutor-${child.first_name || 'child'}-data.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
    }
  };

  const load = useCallback(async () => {
    try {
      setData(await send('/api/parent/children'));
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
      setData({ parent: {}, children: [] });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const newPassword = async (child) => {
    if (!window.confirm(t('parent.newPasswordConfirm', { name: child.first_name }))) return;
    try {
      const out = await send(`/api/parent/children/${child._id}/reset-password`, 'POST');
      setLogin({ title: t('parent.newLoginTitle', { name: child.first_name }), login: out.login });
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
    }
  };

  const toggleEmail = async () => {
    const weekly = !data.parent.weekly_email;
    try {
      await send('/api/parent/settings', 'PUT', { weekly_email: weekly });
      setData((d) => ({ ...d, parent: { ...d.parent, weekly_email: weekly } }));
      setNotice({ tone: 'success', text: weekly ? t('parent.emailOn') : t('parent.emailOff') });
    } catch (e) {
      setNotice({ tone: 'error', text: e.message });
    }
  };

  const firstName = data?.parent?.first_name || localStorage.getItem('first_name') || '';

  return (
    <>
      <Navbar />
      <div dir={dir}>
        <Page
          title={firstName ? t('parent.hello', { name: firstName }) : t('nav.myChildren')}
          subtitle={t('parent.subtitle')}
          actions={data && <Button variant="blue" onClick={() => setAdding(true)}>{t('parent.addChild')}</Button>}
        >
          <Notice tone={notice?.tone} onClose={() => setNotice(null)}>{notice?.text}</Notice>

          {login && (
            <div className="mb-6">
              <LoginCard
                title={login.title}
                login={login.login}
                labels={{ login: t('parent.login'), password: t('join.password'), copy: t('common.copy'), copied: t('common.copied'), print: t('common.print') }}
                note={t('join.childLoginNote')}
              />
              <Button variant="light" className="mt-2" onClick={() => setLogin(null)}>{t('common.done')}</Button>
            </div>
          )}

          {!data ? (
            <p className="font-bold text-[#4A5578]">{t('common.loading')}</p>
          ) : data.children.length === 0 ? (
            <EmptyState
              title={t('parent.noChildren')}
              text={t('parent.noChildrenText')}
              action={<Button onClick={() => setAdding(true)}>{t('parent.addChild')}</Button>}
            />
          ) : (
            <div className="grid gap-5 lg:grid-cols-2">
              {data.children.map((child, i) => (
                <ChildCard
                key={child._id}
                child={child}
                color={CARD_COLORS[i % CARD_COLORS.length]}
                onNewPassword={newPassword}
                onDownload={download}
                onDelete={(c) => setDeleting({ type: 'child', child: c })}
              />
              ))}
            </div>
          )}

          {data && (
            <Card className="mt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="landing-display text-xl font-bold text-[#1E2A55]">{t('parent.weeklyEmail')}</p>
                  <p className="text-sm font-semibold text-[#4A5578]">{t('parent.weeklyEmailText', { email: data.parent.email })}</p>
                </div>
                <Button variant={data.parent.weekly_email ? 'light' : 'primary'} onClick={toggleEmail}>
                  {data.parent.weekly_email ? t('parent.turnOff') : t('parent.turnOn')}
                </Button>
              </div>
            </Card>
          )}

          {data && (
            <Card className="mt-6">
              <p className="landing-display text-xl font-bold text-[#1E2A55]">{t('parent.privacy')}</p>
              <p className="text-sm font-semibold text-[#4A5578]">
                {t('parent.privacyText')}{' '}
                <Link to="/child-safety" className="font-bold text-[#1E88FF] underline">{t('parent.childSafety')}</Link>
              </p>
              <div className="mt-3">
                <Button variant="danger" onClick={() => setDeleting({ type: 'account' })}>{t('parent.deleteAccount')}</Button>
              </div>
            </Card>
          )}
        </Page>
      </div>

      {deleting?.type === 'child' && (
        <ConfirmDelete
          title={t('parent.deleteTitle', { name: deleting.child.first_name })}
          text={t('parent.deleteText', { name: deleting.child.first_name })}
          word={deleting.child.first_name}
          onClose={() => setDeleting(null)}
          onConfirm={async (typed) => {
            await send(`/api/parent/children/${deleting.child._id}`, 'DELETE', { confirm: typed });
            setNotice({ tone: 'success', text: t('parent.deleted', { name: deleting.child.first_name }) });
            setDeleting(null);
            load();
          }}
        />
      )}
      {deleting?.type === 'account' && (
        <ConfirmDelete
          title={t('parent.deleteAccount')}
          text={t('parent.deleteAccountText')}
          word="DELETE"
          onClose={() => setDeleting(null)}
          onConfirm={async (typed) => {
            await send('/api/parent/account', 'DELETE', { confirm: typed });
            await logout(navigate, '/');
          }}
        />
      )}

      {adding && (
        <AddChildModal
          onClose={() => setAdding(false)}
          onAdded={(out, name) => {
            setAdding(false);
            const title = out.class_name ? t('parent.loginTitle', { name, cls: out.class_name }) : t('parent.homeLoginTitle', { name });
            setLogin({ title, login: out.child_login });
            load();
          }}
          onLinked={() => {
            setAdding(false);
            setNotice({ tone: 'success', text: t('parent.linked') });
            load();
          }}
        />
      )}
    </>
  );
};

export default ParentDashboard;
