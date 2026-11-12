'use strict';
// Bearer token lives only in memory. Never use localStorage or inject user text as HTML.
let token = null;
let role = null;
let userOffset = 0;
let reportOffset = 0;
let auditOffset = 0;
const el = (id) => document.getElementById(id);
const notice = (text) => { el('notice').textContent = text; };
function signout() {
  token = null; role = null; el('password').value = '';
  el('workspace').hidden = true; el('login').hidden = false; el('logout').hidden = true;
  ['users', 'reports', 'audit', 'analytics', 'identity'].forEach((id) => el(id).replaceChildren());
}
async function api(path, options = {}) {
  const response = await fetch(path, { ...options, credentials: 'omit', headers: {
    ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers,
  }});
  const data = await response.json();
  if (!response.ok) {
    if (response.status === 401) signout();
    throw new Error(typeof data.detail === 'string' ? data.detail : 'Request failed. Check the submitted values.');
  }
  return data;
}
function node(tag, text) { const n = document.createElement(tag); n.textContent = text; return n; }
function action(label, handler) {
  const b = node('button', label);
  b.addEventListener('click', async () => { b.disabled = true; try { await handler(); notice('Saved.'); } catch (e) { notice(e.message); } finally { b.disabled = false; } });
  return b;
}
async function mutate(path, payload) {
  const reason = window.prompt('Audit reason (at least 3 characters):');
  if (!reason || reason.trim().length < 3) throw new Error('No change made: an audit reason is required.');
  await api(path, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, reason }) });
}
async function analytics() {
  const data = await api('/admin/api/analytics'); el('analytics').replaceChildren();
  Object.entries(data).forEach(([key, count]) => {
    const card = node('div', ''); card.className = 'metric';
    card.append(node('strong', String(count)), node('span', key.replaceAll('_', ' '))); el('analytics').append(card);
  });
}
async function users() {
  const data = await api(`/admin/api/users?q=${encodeURIComponent(el('search').value)}&offset=${userOffset}`);
  el('users').replaceChildren(node('p', `${data.total} accounts · Showing ${userOffset + 1}–${userOffset + data.items.length}`));
  el('previous-users').disabled = userOffset === 0; el('next-users').disabled = userOffset + 25 >= data.total;
  data.items.forEach((user) => {
    const row = node('div', ''); row.className = 'row';
    row.append(node('strong', `@${user.username} · ${user.full_name}`), node('p', `${user.role} · ${user.user_type} · ${user.is_active ? 'Active' : 'Suspended'} · ${user.is_verified_partner ? 'Verified' : 'Unverified'}`));
    if (role === 'admin') {
      if (user.role !== 'admin') row.append(action(user.is_active ? 'Suspend' : 'Restore', async () => {
        await mutate(`/admin/api/users/${user.id}/status`, { is_active: !user.is_active }); await users(); await analytics();
      }));
      if (user.user_type === 'partner') row.append(action(user.is_verified_partner ? 'Revoke verification' : 'Verify business / college', async () => {
        await mutate(`/admin/api/users/${user.id}/verification`, { verified: !user.is_verified_partner }); await users(); await analytics();
      }));
    }
    el('users').append(row);
  });
}
async function reports() {
  const data = await api(`/admin/api/reports?offset=${reportOffset}`); el('reports').replaceChildren();
  el('next-reports').disabled = reportOffset + 25 >= data.total;
  if (!data.items.length) el('reports').append(node('p', 'No open reports on this page.'));
  data.items.forEach((report) => {
    const row = node('div', ''); row.className = 'row'; row.append(node('strong', `Report #${report.id} · ${report.target_type} #${report.target_id}`), node('p', report.reason));
    if (report.target_type === 'post') row.append(action('Review text', async () => {
      const post = await api(`/admin/api/posts/${report.target_id}`); row.append(node('p', post.content || '(Media or Shoutout post)'));
    }), action('Hide post', async () => { await mutate(`/admin/api/posts/${report.target_id}/visibility`, { hidden: true }); await analytics(); }),
    action('Restore post', async () => { await mutate(`/admin/api/posts/${report.target_id}/visibility`, { hidden: false }); await analytics(); }));
    ['resolved', 'dismissed'].forEach((status) => row.append(action(status === 'resolved' ? 'Resolve' : 'Dismiss', async () => {
      await mutate(`/admin/api/reports/${report.id}`, { status }); reportOffset = 0; await reports(); await analytics();
    })));
    el('reports').append(row);
  });
}
async function audit() {
  if (role !== 'admin') return;
  const data = await api(`/admin/api/audit?offset=${auditOffset}`); el('audit').replaceChildren();
  el('next-audit').disabled = data.items.length < 25;
  data.items.forEach((entry) => { const row = node('div', `#${entry.id} · ${entry.created_at} · actor #${entry.actor_id} · ${entry.action} · ${entry.target_type} #${entry.target_id}\n${JSON.stringify(entry.details)}`); row.className = 'row'; el('audit').append(row); });
}
function run(fn) { return async (event) => { event?.preventDefault(); notice(''); try { await fn(); } catch (e) { notice(e.message); } }; }
el('login-form').addEventListener('submit', run(async () => {
  const button = el('login-form').querySelector('button'); button.disabled = true;
  try {
    const data = await api('/auth/token', { method: 'POST', body: new URLSearchParams({ username: el('username').value, password: el('password').value }) });
    token = data.access_token; const me = await api('/admin/api/me'); role = me.role;
    el('password').value = ''; userOffset = reportOffset = auditOffset = 0;
    el('identity').textContent = `Signed in as @${me.username} (${role})`;
    el('login').hidden = true; el('workspace').hidden = false; el('logout').hidden = false;
    el('audit-section').hidden = role !== 'admin';
    await Promise.all([analytics(), users(), reports(), audit()]);
  } catch (e) { signout(); throw e; } finally { button.disabled = false; }
}));
el('logout').addEventListener('click', async () => { try { await api('/auth/logout', { method: 'POST' }); } catch {} finally { signout(); notice('Signed out.'); } });
el('search-form').addEventListener('submit', run(async () => { userOffset = 0; await users(); }));
el('previous-users').addEventListener('click', run(async () => { userOffset = Math.max(0, userOffset - 25); await users(); }));
el('next-users').addEventListener('click', run(async () => { userOffset += 25; await users(); }));
el('refresh-reports').addEventListener('click', run(async () => { reportOffset = 0; await reports(); }));
el('next-reports').addEventListener('click', run(async () => { reportOffset += 25; await reports(); }));
el('refresh-audit').addEventListener('click', run(async () => { auditOffset = 0; await audit(); }));
el('next-audit').addEventListener('click', run(async () => { auditOffset += 25; await audit(); }));
