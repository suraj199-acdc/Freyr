
const db = window.supabase.createClient(
  window.FREYR_SUPABASE_URL,
  window.FREYR_SUPABASE_KEY
);

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

const bucket = 'freyr-media';
let adminUser = null;

function notify(message, error = false) {
  const el = $('#notice');
  el.textContent = message;
  el.classList.toggle('error', error);
  el.hidden = false;
  el.scrollIntoView({behavior:'smooth',block:'nearest'});
}

function showTab(name) {
  document.querySelectorAll('.panel').forEach(x => x.classList.remove('active'));
  document.querySelectorAll('.tab').forEach(x => x.classList.remove('active'));
  $('#panel-' + name)?.classList.add('active');
  document.querySelector(`[data-tab="${name}"]`)?.classList.add('active');
  $('#page-title').textContent = name.charAt(0).toUpperCase() + name.slice(1);
}

document.querySelectorAll('[data-tab]').forEach(b => {
  b.addEventListener('click', () => showTab(b.dataset.tab));
});

document.querySelectorAll('[data-go]').forEach(b => {
  b.addEventListener('click', () => showTab(b.dataset.go));
});

async function uploadImage(file, folder) {
  if (!file) return null;
  const ext = file.name.split('.').pop().toLowerCase();
  const safeExt = /^[a-z0-9]+$/.test(ext) ? ext : 'jpg';
  const path = `${folder}/${crypto.randomUUID()}.${safeExt}`;

  const {error} = await db.storage.from(bucket).upload(path, file, {
    cacheControl:'3600',
    upsert:false
  });

  if (error) throw error;

  const {data} = db.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

function addRow(type) {
  const body = $(`#${type}-rows`);
  const tr = document.createElement('tr');

  if (type === 'services') {
    tr.innerHTML = `
      <td><input name="title" required placeholder="Service title"></td>
      <td><textarea name="description" placeholder="Description"></textarea></td>
      <td><textarea name="details" placeholder="One detail per line"></textarea></td>
      <td><input name="sort_order" type="number" value="0"></td>
      <td><input name="active" type="checkbox" checked></td>
      <td><button type="button" class="remove-row">Remove</button></td>`;
  }

  if (type === 'portfolio') {
    tr.innerHTML = `
      <td><input name="title" required placeholder="Project title"></td>
      <td><input name="category" placeholder="Category"></td>
      <td><textarea name="description" placeholder="Description"></textarea></td>
      <td><input name="project_url" type="url" placeholder="https://..."></td>
      <td><input name="image" type="file" accept="image/*"></td>
      <td><input name="featured" type="checkbox"></td>
      <td><input name="published" type="checkbox" checked></td>
      <td><button type="button" class="remove-row">Remove</button></td>`;
  }

  if (type === 'team') {
    tr.innerHTML = `
      <td><input name="name" required placeholder="Member name"></td>
      <td><input name="role_title" placeholder="Role"></td>
      <td><textarea name="bio" placeholder="Biography"></textarea></td>
      <td><input name="photo" type="file" accept="image/*"></td>
      <td><input name="sort_order" type="number" value="0"></td>
      <td><input name="active" type="checkbox" checked></td>
      <td><button type="button" class="remove-row">Remove</button></td>`;
  }

  body.appendChild(tr);
}

document.querySelectorAll('[data-add]').forEach(button => {
  button.addEventListener('click', () => addRow(button.dataset.add));
});

document.addEventListener('click', event => {
  if (event.target.matches('.remove-row')) {
    event.target.closest('tr').remove();
  }
});

async function saveRows(type) {
  const rows = [...$(`#${type}-rows`).querySelectorAll('tr')];

  if (!rows.length) {
    notify('Add at least one row first.', true);
    return;
  }

  const button = $(`[data-save="${type}"]`);
  button.disabled = true;
  button.textContent = 'Saving...';

  try {
    const payload = [];

    for (const row of rows) {
      const get = name => row.querySelector(`[name="${name}"]`);
      const value = name => get(name)?.value?.trim() || '';
      const checked = name => !!get(name)?.checked;
      const file = name => get(name)?.files?.[0];

      if (type === 'services') {
        if (!value('title')) throw new Error('Every service needs a title.');
        payload.push({
          title:value('title'),
          description:value('description'),
          details:value('details').split('\n').map(x=>x.trim()).filter(Boolean),
          sort_order:Number(value('sort_order')) || 0,
          active:checked('active')
        });
      }

      if (type === 'portfolio') {
        if (!value('title')) throw new Error('Every project needs a title.');
        const image_url = await uploadImage(file('image'), 'portfolio');
        payload.push({
          title:value('title'),
          category:value('category'),
          description:value('description'),
          project_url:value('project_url') || null,
          image_url,
          featured:checked('featured'),
          published:checked('published')
        });
      }

      if (type === 'team') {
        if (!value('name')) throw new Error('Every team member needs a name.');
        const photo_url = await uploadImage(file('photo'), 'team');
        payload.push({
          name:value('name'),
          role_title:value('role_title'),
          bio:value('bio'),
          photo_url,
          sort_order:Number(value('sort_order')) || 0,
          active:checked('active')
        });
      }
    }

    const {error} = await db.from(type).insert(payload);
    if (error) throw error;

    $(`#${type}-rows`).innerHTML = '';
    notify(`${payload.length} ${type} entr${payload.length === 1 ? 'y' : 'ies'} saved successfully.`);
    await loadAll();
  } catch (error) {
    notify(error.message || 'Something went wrong.', true);
  } finally {
    button.disabled = false;
    button.textContent = `Save all ${type}`;
  }
}

document.querySelectorAll('[data-save]').forEach(button => {
  button.addEventListener('click', () => saveRows(button.dataset.save));
});

function recordCard(title, description, actions) {
  return `<article class="record"><div><strong>${esc(title)}</strong><p>${esc(description)}</p></div><div class="record-actions">${actions}</div></article>`;
}

async function removeRecord(table, id) {
  if (!confirm('Delete this item permanently?')) return;
  const {error} = await db.from(table).delete().eq('id', id);
  if (error) notify(error.message, true);
  else {
    notify('Item deleted.');
    await loadAll();
  }
}

async function setReview(id, approved) {
  const {error} = await db.from('reviews').update({approved}).eq('id', id);
  if (error) notify(error.message, true);
  else {
    notify('Review updated.');
    await loadAll();
  }
}

async function setRequestStatus(id, status) {
  const {error} = await db.from('project_requests').update({status}).eq('id', id);
  if (error) notify(error.message, true);
  else {
    notify('Request status updated.');
    await loadAll();
  }
}

async function loadTable(table) {
  const {data, error} = await db.from(table).select('*').order('created_at', {ascending:false});
  if (error) throw error;
  return data || [];
}

async function loadAll() {
  try {
    const [services, portfolio, team, reviews, requests] = await Promise.all([
      loadTable('services'),
      loadTable('portfolio'),
      loadTable('team'),
      loadTable('reviews'),
      loadTable('project_requests')
    ]);

    $('#stat-services').textContent = services.length;
    $('#stat-portfolio').textContent = portfolio.length;
    $('#stat-team').textContent = team.length;
    $('#stat-reviews').textContent = reviews.filter(x => !x.approved).length;
    $('#stat-requests').textContent = requests.filter(x => x.status === 'new').length;

    $('#services-existing').innerHTML = services.map(x =>
      recordCard(x.title, x.description,
        `<button data-delete="services" data-id="${x.id}">Delete</button>`)
    ).join('') || '<p>No services added yet.</p>';

    $('#portfolio-existing').innerHTML = portfolio.map(x =>
      recordCard(x.title, `${x.category || ''} · ${x.published ? 'Published' : 'Hidden'}`,
        `<button data-delete="portfolio" data-id="${x.id}">Delete</button>`)
    ).join('') || '<p>No projects added yet.</p>';

    $('#team-existing').innerHTML = team.map(x =>
      recordCard(x.name, x.role_title,
        `<button data-delete="team" data-id="${x.id}">Delete</button>`)
    ).join('') || '<p>No team members added yet.</p>';

    $('#reviews-existing').innerHTML = reviews.map(x =>
      recordCard(`${x.client_name} · ${x.rating}/5`, x.message,
        `${x.approved ? `<button data-review="hide" data-id="${x.id}">Hide</button>` : `<button data-review="approve" data-id="${x.id}">Approve</button>`}
         <button data-delete="reviews" data-id="${x.id}">Delete</button>`)
    ).join('') || '<p>No reviews yet.</p>';

    $('#requests-existing').innerHTML = requests.map(x =>
      recordCard(`${x.client_name} · ${x.business_name || 'No business name'}`,
        `${x.email} · ${x.service} · ${x.budget || 'No budget'}<br>${x.message}`,
        `<select data-status="${x.id}">
          ${['new','reviewing','accepted','completed','rejected'].map(s=>`<option value="${s}" ${x.status===s?'selected':''}>${s}</option>`).join('')}
        </select><button data-delete="project_requests" data-id="${x.id}">Delete</button>`)
    ).join('') || '<p>No project requests yet.</p>';

  } catch (error) {
    notify('Could not load dashboard data: ' + error.message, true);
  }
}

document.addEventListener('click', event => {
  const button = event.target.closest('[data-delete]');
  if (button) removeRecord(button.dataset.delete, button.dataset.id);

  const review = event.target.closest('[data-review]');
  if (review) setReview(review.dataset.id, review.dataset.review === 'approve');
});

document.addEventListener('change', event => {
  if (event.target.matches('[data-status]')) {
    setRequestStatus(event.target.dataset.status, event.target.value);
  }
});

$('#logout').addEventListener('click', async () => {
  await db.auth.signOut();
  location.href = '../auth.html';
});

async function start() {
  const {data:{session}, error} = await db.auth.getSession();

  if (error || !session) {
    $('#access-message').textContent = 'Please log in with your administrator account.';
    $('#access-denied').hidden = false;
    return;
  }

  adminUser = session.user;
  $('#admin-email').textContent = adminUser.email || 'Administrator';

  const {data:profile, error:profileError} = await db.from('profiles')
    .select('role').eq('id', adminUser.id).maybeSingle();

  if (profileError || profile?.role !== 'admin') {
    $('#access-message').textContent = 'This account does not have administrator access. Check its role in Supabase.';
    $('#access-denied').hidden = false;
    return;
  }

  $('#dashboard').hidden = false;

  addRow('services');
  addRow('portfolio');
  addRow('team');

  await loadAll();
}

start();
