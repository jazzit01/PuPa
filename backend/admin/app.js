'use strict';
// Bearer token lives only in memory. Never use localStorage or inject user text as HTML.
let token = null;
let role = null;
let userOffset = 0;
let reportOffset = 0;
let auditOffset = 0;
let catalogOffset = 0;
const mediaUrls = new Set();
function releaseMedia() { mediaUrls.forEach((url) => URL.revokeObjectURL(url)); mediaUrls.clear(); }
const el = (id) => document.getElementById(id);
const notice = (text) => { el('notice').textContent = text; };
function signout() {
  releaseMedia();
  token = null; role = null; el('password').value = '';
  el('workspace').hidden = true; el('login').hidden = false; el('logout').hidden = true;
  ['users', 'reports', 'audit', 'analytics', 'identity', 'catalog', 'plans', 'student-queue', 'business-queue', 'launch-cities', 'commerce'].forEach((id) => el(id).replaceChildren());
}
let waking = null;
let readyAt = 0;
async function wakeServer() {
  if (Date.now() - readyAt < 60000) return;
  if (!waking) waking = (async () => {
    const deadline = Date.now() + 180000;
    notice('Connecting to the testing server. Free hosting may take a few minutes to wake.');
    while (Date.now() < deadline) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      let terminal = false;
      try {
        const response = await fetch('/health/ready', { credentials: 'omit', signal: controller.signal });
        if (response.ok) { const status = await response.json(); if (status.status === 'ready') { readyAt = Date.now(); return; } }
        else if (![408,429,502,503,504].includes(response.status)) terminal = true;
      } catch { /* Bounded GET retry; never replay a moderation/login mutation. */ }
      finally { clearTimeout(timer); }
      if (terminal) break;
      await new Promise(resolve => setTimeout(resolve, 4000));
    }
    throw new Error('Testing server unavailable. Retry shortly or check the free-hosting quota.');
  })().finally(() => { waking = null; });
  return waking;
}
async function api(path, options = {}) {
  await wakeServer();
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
    card.append(node('strong', count === null ? 'Not enough data' : String(count)), node('span', key.replaceAll('_', ' '))); el('analytics').append(card);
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
  const data = await api(`/admin/api/reports?offset=${reportOffset}`); releaseMedia(); el('reports').replaceChildren();
  el('next-reports').disabled = reportOffset + 25 >= data.total;
  if (!data.items.length) el('reports').append(node('p', 'No open reports on this page.'));
  data.items.forEach((report) => {
    const row = node('div', ''); row.className = 'row'; row.append(node('strong', `Report #${report.id} · ${report.target_type} #${report.target_id}`), node('p', report.reason));
    if (report.target_type === 'post' || report.target_type === 'entry') row.append(action('Review text', async () => {
      const post = await api(`/admin/api/${report.target_type === 'entry' ? 'entries' : 'posts'}/${report.target_id}`); row.append(node('p', post.content || '(Media or Shoutout post)'));
    }), action('Hide post', async () => { await mutate(`/admin/api/${report.target_type === 'entry' ? 'entries' : 'posts'}/${report.target_id}/visibility`, { hidden: true }); await analytics(); }),
    action('Restore post', async () => { await mutate(`/admin/api/${report.target_type === 'entry' ? 'entries' : 'posts'}/${report.target_id}/visibility`, { hidden: false }); await analytics(); }));
    if (report.target_type === 'post') row.append(action('Review media', async () => {
      if (row.querySelector('.moderation-media')) return;
      const response = await fetch(`/admin/api/posts/${report.target_id}/media`, { headers: { Authorization: `Bearer ${token}` }, credentials: 'omit' });
      if (!response.ok) throw new Error('Media is unavailable or access was denied.');
      const blob = await response.blob(); const url = URL.createObjectURL(blob); mediaUrls.add(url);
      const media = document.createElement(blob.type.startsWith('video/') ? 'video' : 'img'); media.src = url;
      if (media.tagName === 'VIDEO') media.controls = true; else media.alt = 'Reported post media';
      media.className = 'moderation-media'; row.append(media);
    }));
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
    el('audit-section').hidden = role !== 'admin'; el('settings-section').hidden = role !== 'admin';
    await Promise.all([analytics(), users(), reports(), audit(), settings(), loadCommerce()]);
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

async function writeWithReason(path, method, payload) {
  const reason = window.prompt('Audit reason (at least 3 characters):');
  if (!reason || reason.trim().length < 3) throw new Error('No change made: an audit reason is required.');
  return api(path, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...payload, reason }) });
}
async function loadCatalog() {
  const data = await api(`/admin/api/catalog?offset=${catalogOffset}`); el('catalog').replaceChildren();
  el('previous-catalog').disabled = catalogOffset === 0; el('next-catalog').disabled = catalogOffset + 50 >= data.total;
  data.items.forEach((item) => {
    const row = node('div', `${item.kind} · ${item.name} · ${item.is_active ? 'Active' : 'Archived'}\n${item.description}`); row.className = 'row';
    row.append(action('Edit catalog item', async () => {
      el('catalog-id').value = item.id; el('catalog-kind').value = item.kind; el('catalog-kind').disabled = true;
      el('catalog-student-domain').value = item.student_email_domain || ''; el('catalog-name').value = item.name; el('catalog-description').value = item.description; el('catalog-active').checked = item.is_active;
      el('catalog-form').scrollIntoView({ behavior: 'smooth' });
    })); el('catalog').append(row);
  });
}
async function loadPlans() {
  const data = await api('/admin/api/plans'); el('plans').replaceChildren();
  data.items.forEach((plan) => {
    const row = node('div', `${plan.name} · INR ${(plan.amount_minor / 100).toFixed(2)} / ${plan.interval} · ${plan.status}`); row.className = 'row';
    row.append(action('Edit plan', async () => {
      el('plan-id').value = plan.id; el('plan-name').value = plan.name; el('plan-description').value = plan.description;
      el('plan-price').value = (plan.amount_minor / 100).toFixed(2); el('plan-interval').value = plan.interval; el('plan-status').value = plan.status;
      el('plan-form').scrollIntoView({ behavior: 'smooth' });
    })); el('plans').append(row);
  });
}
async function settings() {
  if (role !== 'admin') return;
  const config = await api('/admin/api/config'); el('config-banner').value = config.banner_message; el('config-publishing').checked = config.community_posting_enabled;
  await Promise.all([loadCatalog(), loadPlans(), loadStudentQueue(), loadBusinessQueue(), loadLaunchCities()]);
}
el('catalog-form').addEventListener('submit', run(async () => {
  const id = el('catalog-id').value;
  await writeWithReason('/admin/api/catalog' + (id ? `/${id}` : ''), id ? 'PUT' : 'POST', { kind: el('catalog-kind').value, name: el('catalog-name').value, description: el('catalog-description').value, student_email_domain: el('catalog-student-domain').value || null, is_active: el('catalog-active').checked });
  el('catalog-form').reset(); el('catalog-id').value = ''; el('catalog-kind').disabled = false; await loadCatalog(); notice('Catalog saved.');
}));
el('catalog-reset').addEventListener('click', () => { el('catalog-form').reset(); el('catalog-id').value = ''; el('catalog-kind').disabled = false; });
el('previous-catalog').addEventListener('click', run(async () => { catalogOffset = Math.max(0, catalogOffset - 50); await loadCatalog(); }));
el('next-catalog').addEventListener('click', run(async () => { catalogOffset += 50; await loadCatalog(); }));
el('config-form').addEventListener('submit', run(async () => {
  await writeWithReason('/admin/api/config', 'PUT', { banner_message: el('config-banner').value, community_posting_enabled: el('config-publishing').checked }); notice('Configuration saved. Registration remains free.');
}));
el('plan-form').addEventListener('submit', run(async () => {
  const id = el('plan-id').value;
  await writeWithReason('/admin/api/plans' + (id ? `/${id}` : ''), id ? 'PUT' : 'POST', { name: el('plan-name').value, description: el('plan-description').value, amount_minor: Math.round(Number(el('plan-price').value) * 100), interval: el('plan-interval').value, status: el('plan-status').value });
  el('plan-form').reset(); el('plan-id').value = ''; await loadPlans(); notice('Draft plan saved. Billing remains inactive.');
}));
el('plan-reset').addEventListener('click', () => { el('plan-form').reset(); el('plan-id').value = ''; });

async function loadStudentQueue() {
  const root = el('student-queue');
  root.replaceChildren();
  const entries = await api('/admin/api/student-verifications');
  for (const entry of entries) {
    const row = node('article', '');
    row.append(node('p', `@${entry.username} · ${entry.campus}`));
    const path = `/admin/api/student-verifications/${entry.user_id}`;
    row.append(action('View ID', async () => {
      const response = await fetch(`${path}/proof`, { headers: { Authorization: `Bearer ${token}` }, credentials: 'omit' });
      if (!response.ok) throw new Error('ID unavailable');
      const url = URL.createObjectURL(await response.blob());
      const image = node('img', '');
      image.alt = 'Submitted student ID';
      image.onload = image.onerror = () => URL.revokeObjectURL(url);
      image.src = url;
      row.querySelector('img')?.remove();
      row.append(image);
    }));
    for (const approve of [true, false]) row.append(action(approve ? 'Approve ID' : 'Reject ID', async () => {
      await api(`${path}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approve }) });
      await loadStudentQueue();
    }));
    root.append(row);
  }
}
el('refresh-student-queue').addEventListener('click', run(loadStudentQueue));

async function loadCommerce() {
  const totals = await api('/admin/api/commerce');
  el('commerce').replaceChildren(
    node('p', `PayU live revenue: ₹${totals.payu_revenue_inr}`),
    node('p', `Active Flash Deals: ${totals.active_flash_deals}`),
    node('p', `QR redemptions: ${totals.qr_redemptions}`),
  );
}

async function loadBusinessQueue() {
  const entries = await api('/admin/api/business-reviews');
  const root = el('business-queue');
  root.replaceChildren();
  for (const item of entries) {
    const row = node('article', '');
    row.append(node('p', `${item.name} · @${item.username}`), node('p', [item.details, item.contact].filter(Boolean).join(' · ')));
    for (const approve of [true, false]) row.append(action(approve ? 'Approve business' : 'Reject business', async () => {
      await api(`/admin/api/business-reviews/${item.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ approve }) });
      await Promise.all([loadBusinessQueue(), users()]);
    }));
    root.append(row);
  }
}

async function loadLaunchCities() {
  const entries = await api('/admin/api/cities');
  const root = el('launch-cities');
  root.replaceChildren();
  for (const city of entries) {
    const row = node('article', '');
    row.append(node('p', `${city.name} · ${city.is_active ? 'active' : 'paused'}`),
      action(city.is_active ? 'Pause city' : 'Launch city', async () => {
        await api(`/admin/api/cities/${encodeURIComponent(city.id)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ is_active: !city.is_active }) });
        await Promise.all([loadLaunchCities(), loadCommerce()]);
      }));
    root.append(row);
  }
}

el('refresh-commerce').addEventListener('click', run(loadCommerce));
el('refresh-business-queue').addEventListener('click', run(loadBusinessQueue));

setInterval(() => {
  if (token && role && !document.hidden) loadCommerce().catch(() => {});
}, 15000);
