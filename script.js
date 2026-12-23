// FREYR DIGITALS — public site + Supabase integration
const menuButton = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');
menuButton?.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
});
navLinks?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
  navLinks.classList.remove('open'); menuButton?.setAttribute('aria-expanded', 'false');
}));

const revealItems = document.querySelectorAll('.reveal');
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries, obs) => entries.forEach(entry => {
    if (entry.isIntersecting) { entry.target.classList.add('visible'); obs.unobserve(entry.target); }
  }), { threshold: .12 });
  revealItems.forEach(item => observer.observe(item));
} else revealItems.forEach(item => item.classList.add('visible'));
document.querySelector('#year').textContent = new Date().getFullYear();

const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
const notice = (message, type='info') => {
  const box = $('#site-notice'); if (!box) return;
  box.textContent = message; box.dataset.type = type; box.hidden = false;
  clearTimeout(notice.timer); notice.timer = setTimeout(() => box.hidden = true, 5500);
};
const client = window.supabase?.createClient(window.FREYR_SUPABASE_URL, window.FREYR_SUPABASE_KEY);
if (!client) { notice('Supabase could not load. Check your internet connection and configuration.', 'error'); }

// Authentication dialog
const authDialog = $('#auth-dialog');
const authForm = $('#auth-form');
let authMode = 'login';
function showAuth(mode='login') {
  authMode = mode;
  $('#auth-title').textContent = mode === 'signup' ? 'Create your account' : 'Welcome back';
  $('#auth-submit').textContent = mode === 'signup' ? 'Create account' : 'Log in';
  $('#auth-name-wrap').hidden = mode !== 'signup';
  $('#auth-switch').textContent = mode === 'signup' ? 'Already have an account? Log in' : 'New here? Create an account';
  authDialog.showModal();
}
$$('[data-auth="login"]').forEach(b => b.addEventListener('click', () => showAuth('login')));
$$('[data-auth="signup"]').forEach(b => b.addEventListener('click', () => showAuth('signup')));
$('#auth-close')?.addEventListener('click', () => authDialog.close());
$('#auth-switch')?.addEventListener('click', () => showAuth(authMode === 'signup' ? 'login' : 'signup'));
$('#logout-button')?.addEventListener('click', async () => {
  const { error } = await client.auth.signOut();
  if (error) notice(error.message, 'error'); else { notice('You are logged out.'); updateAccountUI(null); }
});

authForm?.addEventListener('submit', async e => {
  e.preventDefault(); if (!client) return notice('Supabase is not configured.', 'error');
  const email = $('#auth-email').value.trim();
  const password = $('#auth-password').value;
  const fullName = $('#auth-name').value.trim();
  $('#auth-submit').disabled = true;
  let result;
  if (authMode === 'signup') result = await client.auth.signUp({ email, password, options: { data: { full_name: fullName } } });
  else result = await client.auth.signInWithPassword({ email, password });
  $('#auth-submit').disabled = false;
  if (result.error) return notice(result.error.message, 'error');
  authDialog.close();
  if (authMode === 'signup' && !result.data.session) notice('Account created! Check your email to confirm it, then log in.');
  else notice(authMode === 'signup' ? 'Account created. Welcome to Freyr!' : 'Logged in successfully.');
  await refreshAuth();
});

function updateAccountUI(user, role='client') {
  const guest = $('#guest-actions'), signed = $('#signed-actions'), accountLabel = $('#account-label');
  if (user) {
    guest.hidden = true; signed.hidden = false;
    accountLabel.textContent = user.email || 'My account';
    $('#admin-nav-link').hidden = role !== 'admin';
  } else {
    guest.hidden = false; signed.hidden = true; $('#admin-nav-link').hidden = true;
  }
}
let currentUser = null, currentRole = 'client';
async function refreshAuth() {
  if (!client) return;
  const { data: { session } } = await client.auth.getSession();
  currentUser = session?.user || null; currentRole = 'client';
  if (currentUser) {
    const { data } = await client.from('profiles').select('role').eq('id', currentUser.id).maybeSingle();
    currentRole = data?.role || 'client';
  }
  updateAccountUI(currentUser, currentRole);
}
client?.auth.onAuthStateChange(() => setTimeout(refreshAuth, 0));

// Portfolio filters (also used after dynamic content is loaded)
function attachFilters() {
  $$('.filter').forEach(button => button.addEventListener('click', () => {
    const filter = button.dataset.filter;
    $$('.filter').forEach(item => item.classList.toggle('active', item === button));
    $$('.project').forEach(project => project.hidden = filter !== 'all' && project.dataset.category !== filter);
  }));
}
attachFilters();

// Load editable public content from Supabase. The original HTML remains a graceful fallback.
async function loadPublicContent() {
  if (!client) return;
  const [services, portfolio, team, reviews] = await Promise.all([
    client.from('services').select('*').eq('active', true).order('sort_order'),
    client.from('portfolio').select('*').eq('published', true).order('created_at', { ascending: false }),
    client.from('team').select('*').eq('active', true).order('sort_order'),
    client.from('reviews').select('*').eq('approved', true).order('created_at', { ascending: false })
  ]);
  if (services.data?.length) {
    const grid = $('.services-grid');
    grid.innerHTML = services.data.map((s,i) => `<article class="service-card ${i===1?'service-highlight':''}"><div class="service-top"><span>${String(i+1).padStart(2,'0')} — ${(s.title||'SERVICE').toUpperCase()}</span><span class="service-icon">✳</span></div><h3>${escapeHTML(s.title)}</h3><p>${escapeHTML(s.description||'')}</p><ul>${(Array.isArray(s.details)?s.details:[]).map(d=>`<li>${escapeHTML(d)}</li>`).join('')}</ul><a href="#contact">LET'S TALK <b>↗</b></a></article>`).join('');
  }
  if (portfolio.data?.length) {
    const grid = $('.project-grid');
    grid.innerHTML = portfolio.data.map((p,i) => {
      const cat = ['design','social','web'].includes((p.category||'').toLowerCase()) ? p.category.toLowerCase() : 'design';
      const image = p.image_url ? `<img src="${escapeAttr(p.image_url)}" alt="${escapeAttr(p.title)}" loading="lazy">` : `<div class="project-art art-bites"><strong>${escapeHTML(p.title)}</strong></div>`;
      return `<article class="project ${i%3===0?'project-large':''}" data-category="${cat}"><div class="project-art project-image">${image}</div><div class="project-info"><div><h3>${escapeHTML(p.title)}</h3><p>${escapeHTML(p.description||p.category||'Selected work')}</p></div><span>PROJECT ${String(i+1).padStart(2,'0')}</span></div>${p.project_url?`<a class="project-open" href="${escapeAttr(p.project_url)}" target="_blank" rel="noopener">VIEW PROJECT ↗</a>`:''}</article>`;
    }).join('');
    const filters = $('.filters'); if (filters) filters.hidden = false;
    attachFilters();
  }
  if (team.data?.length) {
    $('.team-grid').innerHTML = team.data.map((t,i)=>`<article class="team-card"><div class="team-avatar">${t.photo_url?`<img src="${escapeAttr(t.photo_url)}" alt="${escapeAttr(t.name)}">`:`<span>${escapeHTML((t.name||'F').split(/\s+/).map(x=>x[0]).join('').slice(0,2))}</span>`}</div><div class="team-meta"><div><h3>${escapeHTML(t.name)}</h3><p>${escapeHTML(t.role_title||'')}</p></div><span>${String(i+1).padStart(2,'0')}</span></div></article>`).join('');
  }
  if (reviews.data?.length) {
    $('.testimonial-placeholder').outerHTML = `<div class="review-grid">${reviews.data.map(r=>`<article class="review-card"><div class="review-stars">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</div><p>“${escapeHTML(r.message)}”</p><strong>${escapeHTML(r.client_name)}</strong></article>`).join('')}</div>`;
  }
}
function escapeHTML(value='') { return String(value).replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function escapeAttr(value='') { return escapeHTML(value); }

// Enquiry form: requires login and saves directly to the database.
$('#contact-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!currentUser) { notice('Please log in or create an account before sending a project request.'); showAuth('login'); return; }
  const f = new FormData(e.currentTarget);
  const payload = {
    user_id: currentUser.id,
    client_name: String(f.get('name')||'').trim(),
    business_name: String(f.get('business')||'').trim() || null,
    email: currentUser.email,
    service: String(f.get('service')||'').trim(),
    budget: String(f.get('budget')||'').trim() || null,
    message: String(f.get('message')||'').trim()
  };
  const button = e.currentTarget.querySelector('[type="submit"]'); button.disabled = true;
  const { error } = await client.from('project_requests').insert(payload);
  button.disabled = false;
  if (error) return notice(error.message, 'error');
  e.currentTarget.reset(); notice('Your project request has been sent. We will get back to you!');
});

// Client review form
$('#review-form')?.addEventListener('submit', async e => {
  e.preventDefault();
  if (!currentUser) { notice('Please log in to leave a review.'); showAuth('login'); return; }
  const f = new FormData(e.currentTarget);
  const { error } = await client.from('reviews').insert({ user_id: currentUser.id, client_name: currentUser.user_metadata?.full_name || currentUser.email, rating: Number(f.get('rating')), message: String(f.get('message')||'').trim(), approved: false });
  if (error) return notice(error.message, 'error');
  e.currentTarget.reset(); notice('Thank you! Your review has been submitted for approval.');
});

$('#review-login')?.addEventListener('click', () => showAuth('login'));
$('#contact-login')?.addEventListener('click', () => showAuth('login'));
refreshAuth();
loadPublicContent();
