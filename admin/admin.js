const supabaseClient = window.supabase.createClient(
  window.FREYR_SUPABASE_URL,
  window.FREYR_SUPABASE_KEY
);

const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];

const tables = ["services", "portfolio", "team", "reviews", "project_requests"];

const data = {
  services: [],
  portfolio: [],
  team: [],
  reviews: [],
  project_requests: []
};

const esc = value =>
  String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));

let toastTimer;

function toast(message, error = false) {
  const el = $("#toast");
  el.textContent = message;
  el.style.borderColor = error ? "#78404a" : "#28577b";
  el.classList.add("show");

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 3600);
}

function showGate(message) {
  $("#gate-message").textContent = message;
  $("#login-state").hidden = false;
  $("#app").hidden = true;
}

function rowMarkup(type) {
  const remove = `
    <td>
      <button type="button" class="row-remove"
        title="Remove row" aria-label="Remove row">×</button>
    </td>
  `;

  if (type === "service") {
    return `
      <tr>
        <td><input name="title" placeholder="e.g. Brand identity" required></td>
        <td><textarea name="description" placeholder="Short service description"></textarea></td>
        <td><textarea name="details" placeholder="Logo design&#10;Brand guidelines"></textarea></td>
        <td><input name="sort_order" type="number" value="0"></td>
        <td><input name="active" type="checkbox" checked aria-label="Visible"></td>
        ${remove}
      </tr>
    `;
  }

  if (type === "portfolio") {
    return `
      <tr>
        <td><input name="title" placeholder="Project name" required></td>
        <td><input name="category" placeholder="e.g. Branding"></td>
        <td><textarea name="description" placeholder="About this project"></textarea></td>
        <td><input name="image" type="file" accept="image/*"></td>
        <td><input name="project_url" type="url" placeholder="https://…"></td>
        <td><input name="sort_order" type="number" value="0"></td>
        <td><input name="published" type="checkbox" checked aria-label="Publish"></td>
        ${remove}
      </tr>
    `;
  }

  return `
    <tr>
      <td><input name="name" placeholder="Full name" required></td>
      <td><input name="role_title" placeholder="e.g. Creative Director"></td>
      <td><textarea name="bio" placeholder="Short introduction"></textarea></td>
      <td><input name="photo" type="file" accept="image/*"></td>
      <td><input name="sort_order" type="number" value="0"></td>
      <td><input name="active" type="checkbox" checked aria-label="Active"></td>
      ${remove}
    </tr>
  `;
}

function addRow(type) {
  const body = $(`#${type}-rows`);
  body.insertAdjacentHTML("beforeend", rowMarkup(type));
}

function readRows(type) {
  return $$("tr", $(`#${type}-rows`))
    .map(tr => {
      const val = name => tr.querySelector(`[name="${name}"]`);
      const text = name => val(name)?.value.trim() || "";
      const number = name => Number(text(name) || 0);
      const checked = name => !!val(name)?.checked;

      if (type === "service") {
        return {
          title: text("title"),
          description: text("description"),
          details: text("details")
            .split(/\n|,/)
            .map(x => x.trim())
            .filter(Boolean),
          sort_order: number("sort_order"),
          active: checked("active"),
          _valid: !!text("title")
        };
      }

      if (type === "portfolio") {
        return {
          title: text("title"),
          category: text("category"),
          description: text("description"),
          project_url: text("project_url"),
          sort_order: number("sort_order"),
          published: checked("published"),
          _file: val("image")?.files?.[0] || null,
          _valid: !!text("title")
        };
      }

      return {
        name: text("name"),
        role_title: text("role_title"),
        bio: text("bio"),
        sort_order: number("sort_order"),
        active: checked("active"),
        _file: val("photo")?.files?.[0] || null,
        _valid: !!text("name")
      };
    })
    .filter(x => x._valid);
}

async function uploadFile(file, folder) {
  if (!file) return null;

  const ext = (file.name.split(".").pop() || "jpg")
    .replace(/[^a-z0-9]/gi, "")
    .toLowerCase();

  const path = `${folder}/${crypto.randomUUID()}.${ext}`;

  const { error } = await supabaseClient
    .storage
    .from("freyr-media")
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false
    });

  if (error) throw error;

  const { data: publicData } = supabaseClient
    .storage
    .from("freyr-media")
    .getPublicUrl(path);

  return publicData.publicUrl;
}

async function saveBulk(type) {
  const rows = readRows(type);

  if (!rows.length) {
    toast("Add at least one completed row first.", true);
    return;
  }

  const tableName = type === "service" ? "services" : type;

  const button = $(
    `#save-${type === "service" ? "services" : type}`
  );

  button.disabled = true;
  button.textContent = "Saving…";

  try {
    const payload = [];

    for (const row of rows) {
      const item = { ...row };

      delete item._valid;

      const file = item._file;
      delete item._file;

      if (type === "portfolio" && file) {
        item.image_url = await uploadFile(file, "portfolio");
      }

      if (type === "team" && file) {
        item.photo_url = await uploadFile(file, "team");
      }

      payload.push(item);
    }

    const { error } = await supabaseClient
      .from(tableName)
      .insert(payload);

    if (error) throw error;

    $(`#${type}-rows`).innerHTML = "";
    addRow(type);

    await loadAll();

    toast(
      `${payload.length} ${
        type === "team" ? "team member" : type
      } ${payload.length === 1 ? "entry" : "entries"} saved successfully.`
    );

  } catch (error) {
    console.error(error);
    toast(error.message || "Could not save entries.", true);

  } finally {
    button.disabled = false;
    button.innerHTML = `
      Save all ${
        type === "team" ? "members" :
        type === "portfolio" ? "projects" : "services"
      } <span>→</span>
    `;
  }
}

function page(name) {
  $$(".page").forEach(p => {
    p.classList.toggle("active", p.id === `page-${name}`);
  });

  $$(".nav-item").forEach(b => {
    b.classList.toggle("active", b.dataset.page === name);
  });

  $("#current-page-label").textContent = ({
    overview: "Overview",
    services: "Services",
    portfolio: "Portfolio",
    team: "Team",
    reviews: "Reviews",
    requests: "Project requests"
  })[name] || name;

  window.scrollTo({ top: 0, behavior: "smooth" });
}

function count(id, n) {
  $(id).textContent = n;
}

function formatDate(value) {
  if (!value) return "";

  return new Date(value).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric"
  });
}

function renderManage(type, filter = "") {
  const listId = type === "project_requests"
    ? "requests-list"
    : `${type}-list`;

  const list = $(`#${listId}`);
  const q = filter.toLowerCase();

  let rows = [...data[type]];

  if (q) {
    rows = rows.filter(x =>
      JSON.stringify(x).toLowerCase().includes(q)
    );
  }

  if (type === "services") {
    list.innerHTML = rows.length
      ? rows.map(x => `
        <div class="manage-item">
          <div class="item-thumb">✳</div>

          <div class="item-main">
            <b>${esc(x.title)}</b>
            <p>${esc(x.description || "No description added.")}</p>

            <div class="item-meta">
              <span class="status ${x.active ? "approved" : "pending"}">
                ${x.active ? "Visible" : "Hidden"}
              </span>
              <span class="status">Order ${Number(x.sort_order) || 0}</span>
            </div>
          </div>

          <div class="item-actions">
            <button class="mini-button"
              data-toggle="${x.id}"
              data-type="services"
              data-value="${!x.active}">
              ${x.active ? "Hide" : "Show"}
            </button>

            <button class="mini-button danger"
              data-delete="${x.id}"
              data-type="services">Delete</button>
          </div>
        </div>
      `).join("")
      : '<div class="empty-state">No services found. Add one or more above.</div>';
  }

  if (type === "portfolio") {
    list.innerHTML = rows.length
      ? rows.map(x => `
        <div class="manage-item">
          ${
            x.image_url
              ? `<img class="item-thumb" src="${esc(x.image_url)}" alt="">`
              : '<div class="item-thumb">▧</div>'
          }

          <div class="item-main">
            <b>${esc(x.title)}</b>
            <p>
              ${esc(x.category || "Uncategorised")} ·
              ${esc(x.description || "No description added.")}
            </p>

            <div class="item-meta">
              <span class="status ${x.published ? "approved" : "pending"}">
                ${x.published ? "Published" : "Draft"}
              </span>

              ${
                x.project_url
                  ? `<a class="text-button" href="${esc(x.project_url)}"
                      target="_blank" rel="noopener">Open project ↗</a>`
                  : ""
              }
            </div>
          </div>

          <div class="item-actions">
            <button class="mini-button"
              data-toggle="${x.id}"
              data-type="portfolio"
              data-value="${!x.published}">
              ${x.published ? "Unpublish" : "Publish"}
            </button>

            <button class="mini-button danger"
              data-delete="${x.id}"
              data-type="portfolio">Delete</button>
          </div>
        </div>
      `).join("")
      : '<div class="empty-state">No projects found. Add your first project above.</div>';
  }

  if (type === "team") {
    list.innerHTML = rows.length
      ? rows.map(x => `
        <div class="manage-item">
          ${
            x.photo_url
              ? `<img class="item-thumb" src="${esc(x.photo_url)}" alt="">`
              : '<div class="item-thumb">♙</div>'
          }

          <div class="item-main">
            <b>${esc(x.name)}</b>
            <p>
              ${esc(x.role_title || "Team member")} ·
              ${esc(x.bio || "No bio added.")}
            </p>

            <div class="item-meta">
              <span class="status ${x.active ? "approved" : "pending"}">
                ${x.active ? "Active" : "Hidden"}
              </span>
            </div>
          </div>

          <div class="item-actions">
            <button class="mini-button"
              data-toggle="${x.id}"
              data-type="team"
              data-value="${!x.active}">
              ${x.active ? "Hide" : "Activate"}
            </button>

            <button class="mini-button danger"
              data-delete="${x.id}"
              data-type="team">Delete</button>
          </div>
        </div>
      `).join("")
      : '<div class="empty-state">No team members found. Add your team above.</div>';
  }

  if (type === "reviews") renderReviews(rows);
  if (type === "project_requests") renderRequests(rows);
}

function renderReviews(rows) {
  const filter = $("#review-filter").value;

  if (filter === "pending") {
    rows = rows.filter(x => !x.approved);
  }

  if (filter === "approved") {
    rows = rows.filter(x => x.approved);
  }

  $("#reviews-list").innerHTML = rows.length
    ? rows.map(x => `
      <div class="manage-item">
        <div class="item-thumb">☆</div>

        <div class="item-main">
          <b>
            ${esc(x.client_name || "Client")}
            <span class="status">
              ${"★".repeat(Math.max(0, Math.min(5, Number(x.rating) || 0)))}
            </span>
          </b>

          <p class="review-message">${esc(x.message)}</p>

          <div class="item-meta">
            <span class="status ${x.approved ? "approved" : "pending"}">
              ${x.approved ? "Approved" : "Pending"}
            </span>
            <span class="muted small">${formatDate(x.created_at)}</span>
          </div>
        </div>

        <div class="item-actions">
          <button class="mini-button"
            data-review="${x.id}"
            data-approved="${!x.approved}">
            ${x.approved ? "Hide" : "Approve"}
          </button>

          <button class="mini-button danger"
            data-delete="${x.id}"
            data-type="reviews">Delete</button>
        </div>
      </div>
    `).join("")
    : '<div class="empty-state">No reviews match this filter.</div>';
}

function renderRequests(rows) {
  const filter = $("#request-filter").value;

  if (filter !== "all") {
    rows = rows.filter(x => x.status === filter);
  }

  $("#requests-list").innerHTML = rows.length
    ? rows.map(x => `
      <div class="manage-item">
        <div class="item-thumb">↗</div>

        <div class="item-main">
          <b>
            ${esc(x.client_name || "New client enquiry")} ·
            ${esc(x.business_name || "")}
          </b>

          <p>
            ${esc(x.service || "Service not specified")} ·
            ${esc(x.email || "No email")} ·
            ${formatDate(x.created_at)}
          </p>

          <div class="request-details">
            ${esc(x.message || "No message provided.")}
            ${x.budget ? `\nBudget: ${esc(x.budget)}` : ""}
          </div>
        </div>

        <div class="item-actions">
          <select class="inline-select" data-request-status="${x.id}">
            <option value="new" ${x.status === "new" ? "selected" : ""}>New</option>
            <option value="reviewing" ${x.status === "reviewing" ? "selected" : ""}>Reviewing</option>
            <option value="accepted" ${x.status === "accepted" ? "selected" : ""}>Accepted</option>
            <option value="completed" ${x.status === "completed" ? "selected" : ""}>Completed</option>
            <option value="rejected" ${x.status === "rejected" ? "selected" : ""}>Rejected</option>
          </select>

          <button class="mini-button danger"
            data-delete="${x.id}"
            data-type="project_requests">Delete</button>
        </div>
      </div>
    `).join("")
    : '<div class="empty-state">No project requests match this filter.</div>';
}

async function loadAll() {
  try {
    const results = await Promise.all(
      tables.map(table =>
        supabaseClient
          .from(table)
          .select("*")
          .order("created_at", { ascending: false })
      )
    );

    for (let i = 0; i < tables.length; i++) {
      if (results[i].error) throw results[i].error;
      data[tables[i]] = results[i].data || [];
    }

    count("#stat-services", data.services.filter(x => x.active).length);
    count("#stat-portfolio", data.portfolio.filter(x => x.published).length);
    count("#stat-team", data.team.filter(x => x.active).length);
    count("#stat-requests", data.project_requests.filter(x => x.status === "new").length);

    count("#services-total", `${data.services.length} entries`);
    count("#portfolio-total", `${data.portfolio.length} entries`);
    count("#team-total", `${data.team.length} entries`);
    count("#reviews-total", `${data.reviews.length} entries`);
    count("#requests-total", `${data.project_requests.length} entries`);

    const pending = data.reviews.filter(x => !x.approved).length;
    const newReq = data.project_requests.filter(x => x.status === "new").length;

    $("#review-nav-count").textContent = pending || "";
    $("#request-nav-count").textContent = newReq || "";

    renderManage("services", $('[data-search="services"]')?.value || "");
    renderManage("portfolio", $('[data-search="portfolio"]')?.value || "");
    renderManage("team", $('[data-search="team"]')?.value || "");
    renderManage("reviews");
    renderManage("project_requests");

    const latest = data.project_requests.slice(0, 5);

    $("#overview-requests").innerHTML = latest.length
      ? latest.map(x => `
        <div class="compact-item">
          <div>
            <b>${esc(x.client_name || "Client enquiry")}</b>
            <small>
              ${esc(x.service || "Service not specified")} ·
              ${formatDate(x.created_at)}
            </small>
          </div>
          <span class="status ${esc(x.status || "new")}">
            ${esc(x.status || "new")}
          </span>
        </div>
      `).join("")
      : '<div class="empty-state">No project requests yet.</div>';

  } catch (error) {
    console.error(error);
    toast(`Could not load data: ${error.message}`, true);
  }
}

async function updateRow(table, id, changes) {
  const { error } = await supabaseClient
    .from(table)
    .update(changes)
    .eq("id", id);

  if (error) throw error;

  await loadAll();
}

async function deleteRow(table, id) {
  if (!confirm("Delete this entry permanently? This cannot be undone.")) {
    return;
  }

  const { error } = await supabaseClient
    .from(table)
    .delete()
    .eq("id", id);

  if (error) {
    toast(error.message, true);
    return;
  }

  await loadAll();
  toast("Entry deleted.");
}

async function start() {
  if (
    !window.supabase ||
    !window.FREYR_SUPABASE_URL ||
    !window.FREYR_SUPABASE_KEY
  ) {
    showGate(
      "Supabase configuration could not be loaded. Check the root supabase-config.js file."
    );
    return;
  }

  try {
    const {
      data: { session },
      error
    } = await supabaseClient.auth.getSession();

    if (error) throw error;

    if (!session) {
      showGate(
        "Please sign in using your FREYR account, then open the admin dashboard again."
      );
      return;
    }

    const {
      data: profile,
      error: profileError
    } = await supabaseClient
      .from("profiles")
      .select("role")
      .eq("id", session.user.id)
      .single();

    if (profileError || profile?.role !== "admin") {
      showGate("This account does not have administrator access.");
      return;
    }

    $("#admin-email").textContent =
      session.user.email || "Administrator";

    $("#login-state").hidden = true;
    $("#app").hidden = false;

    await loadAll();

    addRow("service");
    addRow("portfolio");
    addRow("team");

  } catch (error) {
    console.error(error);
    showGate(error.message || "Unable to verify administrator access.");
  }
}

$$("[data-page]").forEach(button => {
  button.addEventListener("click", () => page(button.dataset.page));
});

$$("[data-go]").forEach(button => {
  button.addEventListener("click", () => page(button.dataset.go));
});

$$("[data-add]").forEach(button => {
  button.addEventListener("click", () => addRow(button.dataset.add));
});

document.addEventListener("click", async event => {
  const remove = event.target.closest(".row-remove");

  if (remove) {
    remove.closest("tr").remove();
    return;
  }

  const del = event.target.closest("[data-delete]");

  if (del) {
    await deleteRow(del.dataset.type, del.dataset.delete);
    return;
  }

  const toggle = event.target.closest("[data-toggle]");

  if (toggle) {
    try {
      const field =
        toggle.dataset.type === "portfolio"
          ? "published"
          : "active";

      await updateRow(
        toggle.dataset.type,
        toggle.dataset.toggle,
        { [field]: toggle.dataset.value === "true" }
      );

      toast("Website content updated.");

    } catch (e) {
      toast(e.message, true);
    }

    return;
  }

  const review = event.target.closest("[data-review]");

  if (review) {
    try {
      await updateRow(
        "reviews",
        review.dataset.review,
        { approved: review.dataset.approved === "true" }
      );

      toast("Review updated.");

    } catch (e) {
      toast(e.message, true);
    }
  }
});

$("#save-services").addEventListener("click", () => saveBulk("service"));
$("#save-portfolio").addEventListener("click", () => saveBulk("portfolio"));
$("#save-team").addEventListener("click", () => saveBulk("team"));

$("#refresh-all").addEventListener("click", async () => {
  await loadAll();
  toast("Dashboard refreshed.");
});

$("#review-filter").addEventListener("change", () => {
  renderManage("reviews");
});

$("#request-filter").addEventListener("change", () => {
  renderManage("project_requests");
});

$$("[data-search]").forEach(input => {
  input.addEventListener("input", () => {
    renderManage(input.dataset.search, input.value);
  });
});

document.addEventListener("change", async event => {
  const select = event.target.closest("[data-request-status]");

  if (!select) return;

  try {
    await updateRow(
      "project_requests",
      select.dataset.requestStatus,
      { status: select.value }
    );

    toast("Request status updated.");

  } catch (e) {
    toast(e.message, true);
  }
});

$("#logout").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();

  if (error) {
    toast(error.message, true);
    return;
  }

  showGate("You have signed out. Sign in again to access the admin workspace.");
});

start();
