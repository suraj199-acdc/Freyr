
const db = window.supabase.createClient(
  window.FREYR_SUPABASE_URL,
  window.FREYR_SUPABASE_KEY
);

const $ = (s) => document.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

function toast(message) {
  const el = $('#site-toast');
  if (!el) return;
  el.textContent = message;
  el.hidden = false;
  setTimeout(() => el.hidden = true, 4500);
}

async function loadPublicContent() {
  const jobs = [
    ['services', '#services-list'],
    ['portfolio', '#portfolio-list'],
    ['team', '#team-list'],
    ['reviews', '#reviews-list']
  ];

  for (const [table, selector] of jobs) {
    const el = $(selector);
    if (!el) continue;

    let query = db.from(table).select('*');

    if (table === 'services') query = query.eq('active', true).order('sort_order');
    if (table === 'portfolio') query = query.eq('published', true).order('created_at', {ascending:false});
    if (table === 'team') query = query.eq('active', true).order('sort_order');
    if (table === 'reviews') query = query.eq('approved', true).order('created_at', {ascending:false});

    const {data, error} = await query;
    if (error) {
      console.error(table, error.message);
      continue;
    }
    if (!data?.length) {
      if (table === 'portfolio') el.innerHTML = '<p class="loading">New projects coming soon.</p>';
      else if (table === 'team') el.innerHTML = '<p class="loading">Team profiles coming soon.</p>';
      else if (table === 'reviews') el.innerHTML = '<p class="loading">Client feedback coming soon.</p>';
      continue;
    }

    if (table === 'services') {
      el.innerHTML = data.map((x,i) => `
        <article class="service-card">
          <span>${String(i+1).padStart(2,'0')} / FREYR SERVICE</span>
          <h3>${esc(x.title)}</h3>
          <p>${esc(x.description)}</p>
          ${(Array.isArray(x.details) && x.details.length) ? `<ul>${x.details.map(d=>`<li>${esc(d)}</li>`).join('')}</ul>` : ''}
        </article>`).join('');
    }

    if (table === 'portfolio') {
      el.innerHTML = data.map(x => `
        <article class="project-card">
          ${x.image_url ? `<img src="${esc(x.image_url)}" alt="${esc(x.title)}" loading="lazy">` : `<div class="project-placeholder">F.</div>`}
          <div class="project-info">
            <h3>${esc(x.title)}</h3>
            <p>${esc(x.category)} · ${esc(x.description)}</p>
            ${x.project_url ? `<a class="text-link" href="${esc(x.project_url)}" target="_blank" rel="noopener">View project ↗</a>` : ''}
          </div>
        </article>`).join('');
    }

    if (table === 'team') {
      el.innerHTML = data.map(x => `
        <article class="team-card">
          ${x.photo_url ? `<img src="${esc(x.photo_url)}" alt="${esc(x.name)}" loading="lazy">` : '<div class="project-placeholder">F.</div>'}
          <h3>${esc(x.name)}</h3><p>${esc(x.role_title)}</p><p>${esc(x.bio)}</p>
        </article>`).join('');
    }

    if (table === 'reviews') {
      el.innerHTML = data.map(x => `
        <article class="review-card">
          <div class="stars">${'★'.repeat(Math.max(0,Math.min(5,Number(x.rating)||0)))}</div>
          <p>“${esc(x.message)}”</p><strong>${esc(x.client_name)}</strong>
        </article>`).join('');
    }
  }
}

async function updateAccount() {
  const {data:{session}} = await db.auth.getSession();
  const guest = $('#guest-actions');
  const user = $('#user-actions');
  if (!guest || !user) return;

  guest.hidden = !!session;
  user.hidden = !session;

  if (!session) return;

  $('#user-email').textContent = session.user.email || 'Account';

  const {data:profile} = await db.from('profiles')
    .select('role').eq('id', session.user.id).maybeSingle();

  if (profile?.role === 'admin') $('#admin-link').hidden = false;
}

$('#logout-button')?.addEventListener('click', async () => {
  await db.auth.signOut();
  location.reload();
});

db.auth.onAuthStateChange(() => {
  setTimeout(updateAccount, 0);
});

$('#contact-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const message = $('#contact-message');
  const {data:{session}} = await db.auth.getSession();

  const payload = {
    client_name: values.client_name,
    business_name: values.business_name,
    email: values.email,
    service: values.service,
    budget: values.budget,
    message: values.message,
    status: 'new',
    user_id: session?.user?.id || null
  };

  const {error} = await db.from('project_requests').insert(payload);
  if (error) {
    message.textContent = 'Could not send your request: ' + error.message;
    return;
  }
  form.reset();
  message.textContent = 'Your project request has been sent. Thank you!';
});

$('#menu-toggle')?.addEventListener('click', () => {
  $('#nav-links')?.classList.toggle('open');
});

document.querySelectorAll('#nav-links a').forEach(a => {
  a.addEventListener('click', () => $('#nav-links')?.classList.remove('open'));
});

$('#year').textContent = new Date().getFullYear();

(async () => {
  await updateAccount();
  await loadPublicContent();
})();
