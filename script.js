import {
  supabase,
  DEMO_ACCOUNTS,
  formatScaled8,
  normalizeDecimal8,
  sumFactors8to19,
  parseCsvText,
} from "./supabase-client.js";

const FACTOR_LABELS = Array.from({ length: 29 }, (_, idx) => {
  const num = idx + 1;
  return {
    index: num,
    key: `factor_${String(num).padStart(2, "0")}`,
    short: `F${num}`,
    title: `Factor ${String(num).padStart(2, "0")}`,
    inLimitRange: num >= 8 && num <= 19,
  };
});

const appState = {
  session: null,
  user: null,
  corredorCodigo: null,
  operadorLabel: null,
  records: [],
  selectedKey: null,
  editingRecord: null,
  isNewRecord: false,
  csvPreviewRows: [],
  pendingFile: null,
  auditLogs: [],
};

// ============================================================================
// UI Helpers: Toast, Escaping, Auth Header & Modal
// ============================================================================

function esc(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function showToast(message, type = "info") {
  let stack = document.querySelector("#toast-stack");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toast-stack";
    stack.className = "toast-stack";
    document.body.appendChild(stack);
  }
  const el = document.createElement("div");
  el.className = `toast-item toast-${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add("toast-hide");
    setTimeout(() => el.remove(), 260);
  }, 4200);
}

function recordCompositeKey(r) {
  return `${r.ejercicio}|${r.mercado}|${r.instrumento}|${r.secuencia_evento}`;
}

function createEmptyRecord() {
  const rec = {
    ejercicio: 2026,
    mercado: "ACCIONES",
    instrumento: "",
    secuencia_evento: 110,
    declaracion: "DJ 1948",
    descripcion: "Nueva calificación tributaria corredora",
    fecha_pago: new Date().toISOString().slice(0, 10),
    monto_actualizado: "0.00",
    origen_dato: "LOCAL_NUEVO",
    tiene_maestro: false,
  };
  for (const f of FACTOR_LABELS) {
    rec[f.key] = "0.00000000";
  }
  return rec;
}

function setupMobileNav() {
  const toggle = document.querySelector(".menu-toggle");
  const nav = document.querySelector(".main-nav");
  if (!toggle || !nav) return;
  toggle.addEventListener("click", () => {
    const open = nav.classList.toggle("open");
    toggle.setAttribute("aria-expanded", String(open));
  });
  nav.querySelectorAll("a").forEach((link) =>
    link.addEventListener("click", () => {
      nav.classList.remove("open");
      toggle.setAttribute("aria-expanded", "false");
    })
  );
}

function ensureAuthModal() {
  let modal = document.querySelector("#nuam-auth-modal");
  if (modal) return modal;

  modal = document.createElement("div");
  modal.id = "nuam-auth-modal";
  const isLoginPage = document.body.dataset.loginPage === "true";
  modal.className = isLoginPage ? "nuam-modal-backdrop auth-standalone" : "nuam-modal-backdrop";
  modal.hidden = true;
  modal.innerHTML = `
    <div class="nuam-modal" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div class="nuam-modal-head">
        <div>
          <p class="eyebrow auth-kicker">Acceso seguro · Multi-tenant</p>
          <h3 id="auth-modal-title">Bienvenido a Nuam</h3>
        </div>
        <button type="button" class="nuam-modal-close" aria-label="Cerrar">×</button>
      </div>
      <p class="nuam-modal-desc">
        Selecciona una cuenta para entrar con un toque o inicia sesión con tus credenciales.
      </p>
      <div class="demo-login-grid">
        ${DEMO_ACCOUNTS.map(
          (acc) => `
          <button type="button" class="demo-tenant-btn" data-demo-email="${esc(acc.email)}" aria-label="Entrar con ${esc(acc.codigo)}: ${esc(acc.nombre)}">
            <span class="tenant-badge">${esc(acc.codigo)}</span>
            <strong>${esc(acc.nombre)}</strong>
            <small>${esc(acc.operador)}</small>
            <span class="tenant-login-cta">Acceso rápido <span aria-hidden="true">↗</span></span>
          </button>`
        ).join("")}
      </div>
      <div class="auth-divider"><span>o usa tus credenciales</span></div>
      <form id="nuam-auth-form" class="nuam-auth-form">
        <label>Correo electrónico
          <input type="email" name="email" required placeholder="operador@corredora.cl" autocomplete="email">
        </label>
        <label>Contraseña
          <input type="password" name="password" required minlength="6" placeholder="••••••••" autocomplete="current-password">
        </label>
        <div class="auth-form-actions">
          <button type="submit" class="button primary" data-auth-mode="signin">Ingresar</button>
          <button type="button" class="button-outline-dark" id="btn-auth-signup">Crear cuenta (CL-00381)</button>
        </div>
        <p class="auth-feedback" id="auth-feedback" aria-live="polite"></p>
      </form>
    </div>
  `;
  const authMount = document.querySelector("#auth-mount");
  (authMount || document.body).appendChild(modal);

  const close = () => {
    modal.hidden = true;
  };
  const isStandaloneLogin = document.body.dataset.loginPage === "true";
  const closeButton = modal.querySelector(".nuam-modal-close");
  if (isStandaloneLogin) closeButton.hidden = true;
  closeButton.addEventListener("click", close);
  modal.addEventListener("click", (ev) => {
    if (!isStandaloneLogin && ev.target === modal) close();
  });

  const demoButtons = [...modal.querySelectorAll("[data-demo-email]")];
  demoButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const acc = DEMO_ACCOUNTS.find((a) => a.email === btn.dataset.demoEmail);
      if (!acc) return;
      const fb = modal.querySelector("#auth-feedback");
      demoButtons.forEach((button) => { button.disabled = true; });
      fb.textContent = `Conectando con ${acc.codigo}...`;
      const { error } = await supabase.auth.signInWithPassword({
        email: acc.email,
        password: acc.password,
      });
      if (error) {
        fb.textContent = `No se pudo iniciar sesión: ${error.message}`;
        demoButtons.forEach((button) => { button.disabled = false; });
        return;
      }
      fb.textContent = "";
      close();
      showToast(`Sesión iniciada en ${acc.nombre} (${acc.codigo})`, "success");
    });
  });

  const form = modal.querySelector("#nuam-auth-form");
  const fb = modal.querySelector("#auth-feedback");

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const email = form.email.value.trim();
    const password = form.password.value;
    fb.textContent = "Verificando credenciales JWT...";
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      fb.textContent = `Error al iniciar sesión: ${error.message}`;
      return;
    }
    fb.textContent = "";
    close();
    showToast("Sesión iniciada correctamente.", "success");
  });

  modal.querySelector("#btn-auth-signup").addEventListener("click", async () => {
    const email = form.email.value.trim();
    const password = form.password.value;
    if (!email || password.length < 6) {
      fb.textContent = "Ingresa un correo válido y contraseña de al menos 6 caracteres.";
      return;
    }
    fb.textContent = "Creando cuenta en Supabase Auth...";
    const { data, error } = await supabase.auth.signUp({ email, password });
    if (error) {
      fb.textContent = `Error de registro: ${error.message}`;
      return;
    }
    if (data.session) {
      fb.textContent = "";
      close();
      showToast("Cuenta creada e iniciada en corredora CL-00381.", "success");
    } else {
      fb.textContent =
        "Cuenta registrada. Si el proyecto requiere confirmación por correo, usa los accesos demo 1-clic.";
    }
  });

  return modal;
}

function openAuthModal() {
  const modal = ensureAuthModal();
  modal.hidden = false;
  return modal;
}

const APP_PAGE_NAMES = new Set([
  "index.html",
  "mantenedor.html",
  "carga-masiva.html",
  "auditoria.html",
  "equipo.html",
  "normativa.html",
  "contacto.html",
  "flujo.html",
]);

function getPostLoginPage() {
  const requested = new URLSearchParams(location.search).get("next") || "index.html";
  const page = requested.split(/[/?#]/)[0];
  return APP_PAGE_NAMES.has(page) ? page : "index.html";
}

function goToLoginPage() {
  const path = location.pathname.split("/").filter(Boolean).pop() || "index.html";
  const page = path.endsWith(".html") ? path : `${path}.html`;
  const next = APP_PAGE_NAMES.has(page) ? page : "index.html";
  location.replace(`login.html?next=${encodeURIComponent(next)}`);
}

function renderAuthSlot() {
  const slot = document.querySelector("#auth-slot");
  if (!slot) return;
  if (appState.user && appState.corredorCodigo) {
    slot.innerHTML = `
      <div class="auth-chip" title="${esc(appState.user.email)}">
        <span class="pulse"></span>
        <div>
          <strong>${esc(appState.corredorCodigo)}</strong>
          <small>${esc(appState.operadorLabel)}</small>
        </div>
        <button type="button" class="auth-chip-btn" id="btn-switch-tenant">Cambiar</button>
        <button type="button" class="auth-chip-btn danger" id="btn-signout">Salir</button>
      </div>
    `;
    slot.querySelector("#btn-switch-tenant").addEventListener("click", openAuthModal);
    slot.querySelector("#btn-signout").addEventListener("click", async () => {
      await supabase.auth.signOut();
      showToast("Sesión cerrada.", "info");
    });
  } else {
    slot.innerHTML = `
      <button type="button" class="header-auth-btn" id="btn-open-auth">
        <span>Acceso Corredoras</span>
      </button>
    `;
    slot.querySelector("#btn-open-auth").addEventListener("click", openAuthModal);
  }
}

async function syncSession(session) {
  appState.session = session;
  appState.user = session?.user ?? null;
  appState.corredorCodigo = session?.user?.app_metadata?.corredor_codigo ?? null;
  appState.operadorLabel =
    session?.user?.app_metadata?.operador_label ?? session?.user?.email ?? null;
  renderAuthSlot();
  await refreshCurrentPage();
}

// ============================================================================
// Page 1: index.html (Estado vivo Supabase)
// ============================================================================

async function refreshHomeStatus() {
  const statusCard = document.querySelector(".hero-status");
  if (!statusCard) return;
  const strong = statusCard.querySelector("strong");
  const small = statusCard.querySelector("small");

  try {
    const { count, error } = await supabase
      .from("vw_nuam_priority_merge")
      .select("*", { count: "exact", head: true });
    if (error) throw error;
    strong.textContent = "Backend Supabase activo";
    small.textContent = appState.corredorCodigo
      ? `${count ?? 0} calificaciones · Sesión ${appState.corredorCodigo}`
      : `${count ?? 0} calificaciones maestras · RLS multi-tenant`;
  } catch (err) {
    strong.textContent = "Supabase conectado";
    small.textContent = err.message || "Listo para consultar";
  }
}

// ============================================================================
// Page 2: mantenedor.html (Priority-Merge + 29 Factores BigDecimal + UPSERT + Reversión)
// ============================================================================

function renderFactorInputs() {
  const grid = document.querySelector("#factor-grid");
  if (!grid || !appState.editingRecord) return;
  const rec = appState.editingRecord;
  grid.innerHTML = "";

  for (const f of FACTOR_LABELS) {
    const val = rec[f.key] ?? "0.00000000";
    const card = document.createElement("div");
    card.className = `factor${f.inLimitRange ? " factor-in-limit" : ""}`;
    card.innerHTML = `
      <span>${f.short}</span>
      <label for="input-${f.key}">
        <strong>${f.title}${f.inLimitRange ? ' <em class="limit-chip">F8-F19</em>' : ""}</strong>
      </label>
      <input
        id="input-${f.key}"
        class="factor-input"
        type="text"
        inputmode="decimal"
        data-factor-key="${f.key}"
        value="${esc(val)}"
        aria-label="${f.title}"
      />
    `;
    const input = card.querySelector("input");
    input.addEventListener("input", () => {
      appState.editingRecord[f.key] = input.value;
      updateMantenedorSidePanel();
    });
    input.addEventListener("blur", () => {
      try {
        const norm = normalizeDecimal8(input.value);
        input.value = norm;
        appState.editingRecord[f.key] = norm;
        input.classList.remove("input-error");
      } catch {
        input.classList.add("input-error");
      }
      updateMantenedorSidePanel();
    });
    grid.appendChild(card);
  }
}

function updateMantenedorSidePanel() {
  const rec = appState.editingRecord;
  if (!rec) return;

  const setTxt = (sel, val) => {
    const el = document.querySelector(sel);
    if (el) el.textContent = val;
  };

  setTxt("#meta-declaracion", rec.declaracion || "DJ 1948");
  setTxt("#meta-ejercicio", String(rec.ejercicio || 2026));
  setTxt("#meta-mercado", rec.mercado || "ACCIONES");
  setTxt("#meta-instrumento", rec.instrumento || "NUEVO");
  setTxt("#meta-corredor", appState.corredorCodigo || "Solo lectura");

  const statusBadge = document.querySelector("#meta-estado");
  if (statusBadge) {
    const map = {
      MAESTRO_NUAM: { text: "Maestro NUAM", cls: "status ready" },
      LOCAL_OVERRIDE: { text: "Override Local", cls: "status review" },
      LOCAL_NUEVO: { text: "Local Corredora", cls: "status done" },
    };
    const info = map[rec.origen_dato] || { text: rec.origen_dato, cls: "status review" };
    statusBadge.textContent = info.text;
    statusBadge.className = info.cls;
  }

  const sumInfo = sumFactors8to19(rec);
  const sumCard = document.querySelector("#sum-card");
  const sumStrong = document.querySelector("#sum-f8-f19");
  const sumMsg = document.querySelector("#sum-f8-f19-msg");

  if (sumStrong) sumStrong.textContent = sumInfo.formatted;
  if (sumCard && sumMsg) {
    if (sumInfo.parseError || sumInfo.outOfRange) {
      sumCard.classList.remove("sum-ok");
      sumCard.classList.add("sum-err");
      sumMsg.textContent = `✗ Error de formato/rango [0..1] en ${sumInfo.parseError || sumInfo.outOfRange}`;
    } else if (sumInfo.isValid) {
      sumCard.classList.remove("sum-err");
      sumCard.classList.add("sum-ok");
      sumMsg.textContent = "✓ Semáforo Verde: Σ F8–F19 ≤ 1.00000000";
    } else {
      sumCard.classList.remove("sum-ok");
      sumCard.classList.add("sum-err");
      sumMsg.textContent = "✗ Semáforo Rojo: excede tope 1.00000000";
    }
  }

  const saveBtn = document.querySelector("#btn-save-calificacion");
  const note = document.querySelector("#mantenedor-note");
  const revertBtn = document.querySelector("#btn-revert-maestro");

  if (saveBtn) {
    const canSave = Boolean(appState.user && sumInfo.isValid && rec.instrumento?.trim());
    saveBtn.disabled = !canSave;
    saveBtn.textContent = appState.user ? "Procesar y guardar en Supabase" : "Inicia sesión para guardar";
  }

  if (revertBtn) {
    revertBtn.hidden = !(appState.user && rec.origen_dato === "LOCAL_OVERRIDE");
  }

  if (note) {
    if (!appState.user) {
      note.innerHTML =
        'Modo consulta pública (Maestros NUAM). <button type="button" class="link-btn" id="inline-login-trigger">Inicia sesión con una corredora</button> para guardar ajustes locales.';
      note.querySelector("#inline-login-trigger")?.addEventListener("click", openAuthModal);
    } else if (!sumInfo.isValid) {
      note.textContent =
        "Bloqueo preventivo activo: corrige los factores F8–F19 para habilitar el guardado ACID.";
    } else {
      note.textContent = `Guardado atómico UPSERT bajo RLS (${appState.corredorCodigo}) sin alterar el maestro oficial de NUAM.`;
    }
  }
}

function renderRecordList() {
  const listEl = document.querySelector("#record-selector-list");
  if (!listEl) return;

  if (!appState.records.length) {
    listEl.innerHTML = `<div class="empty-inline">Sin registros para los filtros seleccionados.</div>`;
    return;
  }

  listEl.innerHTML = appState.records
    .map((r) => {
      const key = recordCompositeKey(r);
      const active = key === appState.selectedKey && !appState.isNewRecord;
      const badgeCls =
        r.origen_dato === "MAESTRO_NUAM"
          ? "pill-master"
          : r.origen_dato === "LOCAL_OVERRIDE"
          ? "pill-override"
          : "pill-local";
      const badgeTxt =
        r.origen_dato === "MAESTRO_NUAM"
          ? "Maestro NUAM"
          : r.origen_dato === "LOCAL_OVERRIDE"
          ? "Local Override"
          : "Local Nuevo";
      const sumTxt = formatScaled8(sumFactors8to19(r).scaled);
      return `
        <button type="button" class="record-pill-btn${active ? " active" : ""}" data-rec-key="${esc(key)}">
          <div class="rec-top">
            <strong>${esc(r.instrumento)}</strong>
            <span class="rec-badge ${badgeCls}">${badgeTxt}</span>
          </div>
          <small>${esc(r.mercado)} · Ej. ${esc(r.ejercicio)} · Seq ${esc(r.secuencia_evento)} · Σ ${sumTxt}</small>
        </button>
      `;
    })
    .join("");

  listEl.querySelectorAll("[data-rec-key]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const found = appState.records.find((r) => recordCompositeKey(r) === btn.dataset.recKey);
      if (!found) return;
      selectRecordForEditing(found, false);
    });
  });
}

function selectRecordForEditing(rec, isNew = false) {
  appState.isNewRecord = isNew;
  appState.selectedKey = isNew ? null : recordCompositeKey(rec);
  const copy = { ...rec };
  for (const f of FACTOR_LABELS) {
    copy[f.key] = normalizeDecimal8(copy[f.key] ?? 0);
  }
  copy.monto_actualizado = Number(copy.monto_actualizado ?? 0).toFixed(2);
  appState.editingRecord = copy;

  const formFields = document.querySelector("#record-meta-fields");
  if (formFields) {
    formFields.querySelector('[name="ejercicio"]').value = String(copy.ejercicio);
    formFields.querySelector('[name="mercado"]').value = copy.mercado;
    formFields.querySelector('[name="instrumento"]').value = copy.instrumento;
    formFields.querySelector('[name="secuencia_evento"]').value = String(copy.secuencia_evento);
    formFields.querySelector('[name="declaracion"]').value = copy.declaracion;
    formFields.querySelector('[name="monto_actualizado"]').value = copy.monto_actualizado;
    formFields.querySelector('[name="descripcion"]').value = copy.descripcion;

    const lockKeys = !isNew;
    formFields.querySelector('[name="ejercicio"]').readOnly = lockKeys;
    formFields.querySelector('[name="mercado"]').disabled = lockKeys;
    formFields.querySelector('[name="instrumento"]').readOnly = lockKeys;
    formFields.querySelector('[name="secuencia_evento"]').readOnly = lockKeys;
  }

  renderRecordList();
  renderFactorInputs();
  updateMantenedorSidePanel();
}

async function loadMantenedorRecords() {
  const fEjercicio = document.querySelector("#filter-ejercicio")?.value || "";
  const fMercado = document.querySelector("#filter-mercado")?.value || "";
  const fDeclaracion = document.querySelector("#filter-declaracion")?.value || "";
  const fSearch = (document.querySelector("#filter-search")?.value || "").trim().toUpperCase();

  let query = supabase
    .from("vw_nuam_priority_merge")
    .select("*")
    .order("ejercicio", { ascending: false })
    .order("mercado", { ascending: true })
    .order("instrumento", { ascending: true })
    .order("secuencia_evento", { ascending: true });

  if (fEjercicio) query = query.eq("ejercicio", Number(fEjercicio));
  if (fMercado) query = query.eq("mercado", fMercado);
  if (fDeclaracion) query = query.eq("declaracion", fDeclaracion);
  if (fSearch) query = query.ilike("instrumento", `%${fSearch}%`);

  const { data, error } = await query;
  if (error) {
    showToast(`Error consultando calificaciones: ${error.message}`, "error");
    return;
  }

  appState.records = data || [];
  const current =
    appState.records.find((r) => recordCompositeKey(r) === appState.selectedKey) ||
    appState.records[0];

  if (current) {
    selectRecordForEditing(current, false);
  } else {
    renderRecordList();
    selectRecordForEditing(createEmptyRecord(), true);
  }
}

function initMantenedorPage() {
  const section = document.querySelector("#mantenedor");
  if (!section) return;

  ["#filter-ejercicio", "#filter-mercado", "#filter-declaracion"].forEach((sel) => {
    document.querySelector(sel)?.addEventListener("change", loadMantenedorRecords);
  });
  let searchTimer;
  document.querySelector("#filter-search")?.addEventListener("input", () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadMantenedorRecords, 220);
  });

  document.querySelector("#btn-new-calificacion")?.addEventListener("click", () => {
    if (!appState.user) {
      openAuthModal();
      showToast("Inicia sesión para crear una nueva calificación local.", "info");
      return;
    }
    selectRecordForEditing(createEmptyRecord(), true);
  });

  const metaFields = document.querySelector("#record-meta-fields");
  metaFields?.querySelectorAll("input, select").forEach((el) => {
    el.addEventListener("input", () => {
      if (!appState.editingRecord) return;
      const name = el.getAttribute("name");
      if (name === "ejercicio" || name === "secuencia_evento") {
        appState.editingRecord[name] = Number.parseInt(el.value || "0", 10);
      } else if (name === "instrumento") {
        appState.editingRecord[name] = el.value.toUpperCase();
      } else {
        appState.editingRecord[name] = el.value;
      }
      updateMantenedorSidePanel();
    });
  });

  document.querySelector("#btn-save-calificacion")?.addEventListener("click", async () => {
    if (!appState.user) {
      openAuthModal();
      return;
    }
    const rec = appState.editingRecord;
    if (!rec) return;

    const payload = {
      ejercicio: Number(rec.ejercicio),
      mercado: rec.mercado,
      instrumento: String(rec.instrumento || "").trim().toUpperCase(),
      secuencia_evento: Number(rec.secuencia_evento),
      declaracion: rec.declaracion,
      descripcion: rec.descripcion,
      fecha_pago: rec.fecha_pago,
      monto_actualizado: Number(rec.monto_actualizado || 0).toFixed(2),
      origen_carga: "MANUAL",
    };
    for (const f of FACTOR_LABELS) {
      payload[f.key] = normalizeDecimal8(rec[f.key] ?? 0);
    }

    const btn = document.querySelector("#btn-save-calificacion");
    btn.disabled = true;
    btn.textContent = "Guardando en Supabase...";

    const { data, error } = await supabase.rpc("nuam_upsert_calificacion", { p_payload: payload });
    if (error) {
      showToast(`Error al guardar: ${error.message}`, "error");
      updateMantenedorSidePanel();
      return;
    }
    if (!data?.ok) {
      showToast(data?.error || "Validación rechazada por el backend.", "error");
      updateMantenedorSidePanel();
      return;
    }

    appState.selectedKey = recordCompositeKey(payload);
    appState.isNewRecord = false;
    await loadMantenedorRecords();
    showToast(`Guardado ACID exitoso (${data.codigo_evento}) · Σ F8–F19 = ${data.suma_f8_f19}`, "success");
  });

  document.querySelector("#btn-test-bloqueo")?.addEventListener("click", async () => {
    if (!appState.user) {
      openAuthModal();
      showToast("Inicia sesión primero para probar el bloqueo en backend y su registro WORM.", "info");
      return;
    }
    const rec = appState.editingRecord || createEmptyRecord();
    const payload = {
      ejercicio: Number(rec.ejercicio || 2026),
      mercado: rec.mercado || "ACCIONES",
      instrumento: String(rec.instrumento || "CHILE").trim().toUpperCase(),
      secuencia_evento: Number(rec.secuencia_evento || 101),
      declaracion: rec.declaracion || "DJ 1948",
      descripcion: "Prueba de bloqueo matemático > 1.00000000",
      monto_actualizado: "1000.00",
    };
    for (const f of FACTOR_LABELS) payload[f.key] = "0.00000000";
    payload.factor_08 = "0.60000000";
    payload.factor_09 = "0.50000000"; // 1.10000000 > 1.00000000

    const { data, error } = await supabase.rpc("nuam_upsert_calificacion", { p_payload: payload });
    if (error) {
      showToast(`Error RPC: ${error.message}`, "error");
      return;
    }
    showToast(`Backend bloqueó la operación (${data.codigo_evento}): ${data.error}`, "error");
  });

  document.querySelector("#btn-revert-maestro")?.addEventListener("click", async () => {
    if (!appState.user || !appState.editingRecord) return;
    const rec = appState.editingRecord;
    const { error: delErr } = await supabase
      .from("nuam_calificaciones_locales")
      .delete()
      .eq("corredor_codigo", appState.corredorCodigo)
      .eq("ejercicio", rec.ejercicio)
      .eq("mercado", rec.mercado)
      .eq("instrumento", rec.instrumento)
      .eq("secuencia_evento", rec.secuencia_evento);

    if (delErr) {
      showToast(`No se pudo revertir: ${delErr.message}`, "error");
      return;
    }

    const { data: logRes } = await supabase.rpc("nuam_registrar_reversion_log", {
      p_ejercicio: rec.ejercicio,
      p_mercado: rec.mercado,
      p_instrumento: rec.instrumento,
      p_secuencia_evento: rec.secuencia_evento,
    });

    await loadMantenedorRecords();
    showToast(
      `Override local eliminado (${logRes?.codigo_evento || "REV"}). Maestro oficial NUAM intacto.`,
      "success"
    );
  });
}

// ============================================================================
// Page 3: carga-masiva.html (3 Clics reales: Selección -> Preview -> Supabase)
// ============================================================================

function readLocalFileAsText(file) {
  if (typeof file.text === "function") {
    return file.text().catch(() => readWithFileReader());
  }
  return readWithFileReader();

  function readWithFileReader() {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("No se pudo leer el archivo. Prueba guardarlo como CSV UTF-8 e inténtalo otra vez."));
      reader.readAsText(file, "UTF-8");
    });
  }
}

function buildDemoCsvContent() {
  const header = [
    "ejercicio",
    "mercado",
    "instrumento",
    "secuencia_evento",
    "declaracion",
    "descripcion",
    "fecha_pago",
    "monto_actualizado",
    ...FACTOR_LABELS.map((f) => f.key),
  ].join(",");

  const makeRow = (arr, fMap) => {
    const fVals = FACTOR_LABELS.map((f) => fMap[f.key] || "0.00000000");
    return [...arr, ...fVals].join(",");
  };

  const rows = [
    makeRow(
      [2026, "ACCIONES", "FALABELLA", 401, "DJ 1948", "Dividendo Falabella carga CSV", "2026-05-18", "12450000.00"],
      { factor_01: "0.08000000", factor_08: "0.35000000", factor_09: "0.25000000", factor_10: "0.15000000", factor_12: "0.10000000" }
    ),
    makeRow(
      [2026, "CFI", "CFIBTGREN", 402, "DJ 1922", "Reparto trimestral CFI BTG", "2026-06-22", "6890000.00"],
      { factor_02: "0.04500000", factor_08: "0.42000000", factor_11: "0.31000000", factor_14: "0.12000000" }
    ),
    makeRow(
      [2026, "FONDOS_MUTUOS", "FM-BANCHILE", 403, "DJ 1922", "Rescate Fondo Mutuo Banchile", "2026-07-09", "4150000.00"],
      { factor_08: "0.50000000", factor_10: "0.30000000", factor_15: "0.15000000" }
    ),
    makeRow(
      [2026, "ACCIONES", "ERROR-TOPE", 404, "DJ 1948", "Fila inválida para prueba Semáforo Rojo", "2026-08-01", "950000.00"],
      { factor_08: "0.65000000", factor_09: "0.45000000" }
    ),
  ];
  return [header, ...rows].join("\n");
}

function renderCsvPreview() {
  const staging = document.querySelector("#staging-card");
  if (!staging) return;

  const fileNameEl = staging.querySelector("#staging-file-name");
  const fileMetaEl = staging.querySelector("#staging-file-meta");
  const statusPill = staging.querySelector("#staging-status-pill");
  const checksEl = staging.querySelector("#staging-checks");
  const progLabel = staging.querySelector("#staging-progress-label");
  const progBar = staging.querySelector("#staging-progress-bar");
  const tableWrap = staging.querySelector("#csv-preview-table-wrap");
  const processBtn = staging.querySelector("#btn-process-batch");

  if (!appState.pendingFile) {
    if (statusPill) {
      statusPill.textContent = "En espera";
      statusPill.className = "status review";
    }
    if (processBtn) processBtn.disabled = true;
    return;
  }

  const { name, size, kind } = appState.pendingFile;
  const kb = (size / 1024).toFixed(1);

  if (kind === "PDF") {
    fileNameEl.textContent = name;
    fileMetaEl.textContent = `${kb} KB · Certificado PDF heterogéneo`;
    statusPill.textContent = "PDF Staging";
    statusPill.className = "status review";
    checksEl.innerHTML = `
      <p><i>✓</i> Archivo PDF recibido en pre-ingesta (máx. 25 MB)</p>
      <p><i>✓</i> Metadatos preparados para almacenamiento NoSQL/JSONB</p>
      <p><i>!</i> Se registrará evento de revisión en Log WORM</p>
    `;
    progLabel.textContent = "100%";
    progBar.style.width = "100%";
    tableWrap.innerHTML = `<div class="preview-note">Certificado PDF listo para pre-ingesta JSONB en Supabase.</div>`;
    processBtn.disabled = !appState.user;
    processBtn.textContent = appState.user
      ? "Clic 3: Registrar PDF en Staging JSONB"
      : "Inicia sesión para registrar";
    return;
  }

  const rows = appState.csvPreviewRows;
  const total = rows.length;
  const validas = rows.filter((r) => r._valido).length;
  const observadas = total - validas;
  const pct = total ? Math.round((validas / total) * 100) : 0;

  fileNameEl.textContent = name;
  fileMetaEl.textContent = `${kb} KB · ${total} registros detectados`;
  statusPill.textContent = observadas === 0 ? "Listo para guardar" : "Con observaciones";
  statusPill.className = observadas === 0 ? "status ready" : "status review";

  checksEl.innerHTML = `
    <p><i>✓</i> Estructura de columnas CSV validada (${total} filas)</p>
    <p><i>✓</i> ${validas} filas válidas con precisión BigDecimal (Σ F8–F19 ≤ 1.00000000)</p>
    ${
      observadas > 0
        ? `<p class="warn-line"><i>!</i> ${observadas} fila(s) exceden tope o tienen error y serán aisladas como observadas</p>`
        : `<p><i>✓</i> 0 inconsistencias matemáticas detectadas</p>`
    }
  `;
  progLabel.textContent = `${pct}% válidas`;
  progBar.style.width = `${pct}%`;

  tableWrap.innerHTML = `
    <table class="preview-table">
      <thead>
        <tr>
          <th>Fila</th><th>Instrumento</th><th>Mercado</th><th>Ej.</th><th>Σ F8–F19</th><th>Estado</th>
        </tr>
      </thead>
      <tbody>
        ${rows
          .slice(0, 12)
          .map(
            (r) => `
          <tr class="${r._valido ? "" : "row-invalid"}">
            <td>#${r.fila}</td>
            <td><strong>${esc(r.instrumento || "N/A")}</strong></td>
            <td>${esc(r.mercado)}</td>
            <td>${esc(r.ejercicio)}</td>
            <td><code>${esc(r.suma_f8_f19)}</code></td>
            <td>${
              r._valido
                ? '<span class="status ready">Válida</span>'
                : `<span class="status review" title="${esc(r._errores.join("; "))}">Observada</span>`
            }</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>
    ${total > 12 ? `<div class="preview-note">Mostrando 12 de ${total} filas previsualizadas.</div>` : ""}
  `;

  processBtn.disabled = !(appState.user && total > 0);
  processBtn.textContent = appState.user
    ? `Clic 3: Confirmar y persistir ${validas} válida(s) en Supabase`
    : "Inicia sesión para persistir en Supabase";
}

async function loadBulkHistory() {
  const wrap = document.querySelector("#cargas-history-list");
  if (!wrap) return;
  if (!appState.user) {
    wrap.innerHTML = `<div class="empty-inline">Inicia sesión con una corredora para ver el historial de lotes CSV/PDF aislados por RLS.</div>`;
    return;
  }

  const { data, error } = await supabase
    .from("nuam_cargas_masivas")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(10);

  if (error) {
    wrap.innerHTML = `<div class="empty-inline">Error cargando historial: ${esc(error.message)}</div>`;
    return;
  }

  if (!data?.length) {
    wrap.innerHTML = `<div class="empty-inline">Aún no hay cargas masivas registradas para ${esc(appState.corredorCodigo)}.</div>`;
    return;
  }

  wrap.innerHTML = data
    .map(
      (item) => `
      <div class="history-row">
        <div>
          <strong>${esc(item.codigo_lote)} · ${esc(item.nombre_archivo)}</strong>
          <small>${esc(item.tipo_archivo)} · ${item.filas_validas} válidas / ${item.filas_observadas} observadas · ${new Date(
            item.created_at
          ).toLocaleString("es-CL")}</small>
        </div>
        <span class="status ${item.estado === "PROCESADO" ? "ready" : "review"}">${esc(item.estado)}</span>
      </div>
    `
    )
    .join("");
}

function initCargaMasivaPage() {
  const section = document.querySelector("#carga");
  if (!section) return;

  const fileInput = document.querySelector("#csv-file-input");
  const selectBtn = document.querySelector("#btn-select-file");
  const dropZone = document.querySelector("#drop-zone");
  const downloadDemoBtn = document.querySelector("#btn-download-demo-csv");
  const processBtn = document.querySelector("#btn-process-batch");

  const handleFile = async (file) => {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      showToast("El archivo supera el límite de 25 MB.", "error");
      return;
    }
    const ext = file.name.split(".").pop().toLowerCase();
    if (ext === "pdf") {
      appState.pendingFile = { name: file.name, size: file.size, kind: "PDF" };
      appState.csvPreviewRows = [];
      renderCsvPreview();
      showToast(`PDF "${file.name}" previsualizado. Haz clic en Confirmar para registrar en JSONB.`, "info");
      return;
    }
    if (ext !== "csv") {
      showToast("Formato no soportado. Selecciona un archivo .csv o .pdf.", "error");
      return;
    }

    try {
      const text = await readLocalFileAsText(file);
      const parsed = parseCsvText(text);
      appState.pendingFile = { name: file.name, size: file.size, kind: "CSV" };
      appState.csvPreviewRows = parsed;
      renderCsvPreview();
      showToast(`CSV "${file.name}" previsualizado (${parsed.length} filas).`, "info");
    } catch (err) {
      showToast(err.message, "error");
    }
  };

  fileInput?.addEventListener("change", (ev) => handleFile(ev.target.files?.[0]));

  dropZone?.addEventListener("dragover", (ev) => {
    ev.preventDefault();
    dropZone.classList.add("drag-over");
  });
  dropZone?.addEventListener("dragleave", () => dropZone.classList.remove("drag-over"));
  dropZone?.addEventListener("drop", (ev) => {
    ev.preventDefault();
    dropZone.classList.remove("drag-over");
    handleFile(ev.dataTransfer.files?.[0]);
  });

  downloadDemoBtn?.addEventListener("click", () => {
    const csv = buildDemoCsvContent();
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "calificaciones_nuam_demo_2026.csv";
    a.click();
    URL.revokeObjectURL(url);
    showToast("CSV de ejemplo descargado (incluye 3 filas válidas y 1 fila inválida).", "info");
  });

  document.querySelector("#btn-load-demo-preview")?.addEventListener("click", () => {
    const csv = buildDemoCsvContent();
    const parsed = parseCsvText(csv);
    appState.pendingFile = {
      name: "calificaciones_nuam_demo_2026.csv",
      size: new Blob([csv]).size,
      kind: "CSV",
    };
    appState.csvPreviewRows = parsed;
    renderCsvPreview();
    showToast("Ejemplo cargado en previsualización (Clic 2 listo). Ahora presiona Confirmar (Clic 3).", "info");
  });

  processBtn?.addEventListener("click", async () => {
    if (!appState.user) {
      openAuthModal();
      return;
    }
    if (!appState.pendingFile) return;
    processBtn.disabled = true;
    processBtn.textContent = "Procesando en Supabase...";

    if (appState.pendingFile.kind === "PDF") {
      const { data, error } = await supabase.rpc("nuam_registrar_staging_pdf", {
        p_nombre_archivo: appState.pendingFile.name,
        p_tamano_bytes: appState.pendingFile.size,
        p_metadata: { origen: "carga-masiva.html", tipo_mime: "application/pdf" },
      });
      if (error) {
        showToast(`Error registrando PDF: ${error.message}`, "error");
        renderCsvPreview();
        return;
      }
      showToast(`Pre-ingesta PDF registrada en JSONB + Log WORM (${data.codigo_lote}).`, "success");
      await loadBulkHistory();
      renderCsvPreview();
      return;
    }

    const cleanRows = appState.csvPreviewRows.map(({ _valido, _errores, fila, suma_f8_f19, ...rest }) => rest);
    const { data, error } = await supabase.rpc("nuam_procesar_lote_csv", {
      p_nombre_archivo: appState.pendingFile.name,
      p_tamano_bytes: appState.pendingFile.size,
      p_filas: cleanRows,
    });

    if (error) {
      showToast(`Error procesando lote CSV: ${error.message}`, "error");
      renderCsvPreview();
      return;
    }

    showToast(
      `Lote ${data.codigo_lote} completado: ${data.filas_validas} válidas guardadas, ${data.filas_observadas} observadas.`,
      data.filas_validas > 0 ? "success" : "error"
    );
    await loadBulkHistory();
    renderCsvPreview();
  });
}

// ============================================================================
// Page 4: auditoria.html (Log WORM / JSONB real bajo RLS)
// ============================================================================

async function loadAuditLogs() {
  const tableEl = document.querySelector("#audit-table-body");
  const bannerEl = document.querySelector("#audit-auth-banner");
  if (!tableEl) return;

  if (!appState.user) {
    if (bannerEl) bannerEl.hidden = false;
    tableEl.innerHTML = `
      <div class="audit-empty">
        Inicia sesión con una corredora (CL-00381 o CL-00412) para inspeccionar su bitácora inalterable <strong>Log WORM / JSONB</strong> aislada por RLS.
      </div>`;
    return;
  }

  if (bannerEl) bannerEl.hidden = true;
  const canalFilter = document.querySelector("#audit-canal-filter")?.value || "";

  let query = supabase
    .from("nuam_auditoria_worm")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);

  if (canalFilter) query = query.eq("canal", canalFilter);

  const { data, error } = await query;
  if (error) {
    tableEl.innerHTML = `<div class="audit-empty">Error consultando Log WORM: ${esc(error.message)}</div>`;
    return;
  }

  appState.auditLogs = data || [];
  if (!appState.auditLogs.length) {
    tableEl.innerHTML = `<div class="audit-empty">Sin eventos registrados aún para ${esc(appState.corredorCodigo)}. Edita una calificación o carga un CSV para generar trazabilidad WORM.</div>`;
    return;
  }

  tableEl.innerHTML = appState.auditLogs
    .map((ev) => {
      const statusCls =
        ev.estado === "Registrado" ? "done" : ev.estado === "Bloqueado" ? "blocked" : "review";
      const fecha = new Date(ev.created_at).toLocaleString("es-CL", {
        dateStyle: "medium",
        timeStyle: "medium",
      });
      return `
        <div class="audit-row-wrap">
          <div class="audit-row" role="row">
            <span><b>${esc(ev.codigo_evento)}</b><small>${esc(ev.descripcion)}</small></span>
            <span>${esc(ev.usuario_label)}</span>
            <span>${esc(fecha)}</span>
            <span>${esc(ev.canal)}</span>
            <span class="audit-actions-cell">
              <span class="status ${statusCls}">${esc(ev.estado)}</span>
              <button type="button" class="jsonb-toggle-btn" data-audit-id="${esc(ev.id)}">JSONB</button>
            </span>
          </div>
          <pre class="audit-jsonb-drawer" id="drawer-${esc(ev.id)}" hidden>${esc(
        JSON.stringify(
          {
            codigo_evento: ev.codigo_evento,
            corredor_codigo: ev.corredor_codigo,
            accion: ev.accion,
            llave_compuesta: ev.llave_compuesta,
            diff_jsonb: ev.diff_jsonb,
            inmutable_worm: true,
          },
          null,
          2
        )
      )}</pre>
        </div>
      `;
    })
    .join("");

  tableEl.querySelectorAll("[data-audit-id]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const drawer = document.querySelector(`#drawer-${btn.dataset.auditId}`);
      if (drawer) drawer.hidden = !drawer.hidden;
    });
  });
}

function initAuditoriaPage() {
  const section = document.querySelector("#auditoria");
  if (!section) return;
  document.querySelector("#audit-canal-filter")?.addEventListener("change", loadAuditLogs);
  document.querySelector("#btn-refresh-audit")?.addEventListener("click", loadAuditLogs);
  document.querySelector("#btn-audit-login")?.addEventListener("click", openAuthModal);
}

// ============================================================================
// Bootstrap Global
// ============================================================================

async function refreshCurrentPage() {
  await Promise.all([
    refreshHomeStatus(),
    document.querySelector("#mantenedor") ? loadMantenedorRecords() : Promise.resolve(),
    document.querySelector("#carga") ? (renderCsvPreview(), loadBulkHistory()) : Promise.resolve(),
    document.querySelector("#auditoria") ? loadAuditLogs() : Promise.resolve(),
  ]);
}

function setupThemeToggle() {
  const actions = document.querySelector(".header-actions");
  if (!actions || actions.querySelector(".theme-toggle")) return;

  const button = document.createElement("button");
  button.type = "button";
  button.className = "theme-toggle";
  button.setAttribute("aria-pressed", "false");
  button.innerHTML = `
    <svg class="theme-icon theme-icon-sun" viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="4"></circle><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"></path>
    </svg>
    <svg class="theme-icon theme-icon-moon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.2 15.1A8.6 8.6 0 0 1 8.9 3.8 8.7 8.7 0 1 0 20.2 15.1Z"></path>
    </svg>
    <span class="sr-only">Cambiar tema</span>`;
  actions.prepend(button);

  let savedTheme = "light";
  try {
    savedTheme = localStorage.getItem("nuam-theme") === "dark" ? "dark" : "light";
  } catch (_) {}
  applyTheme(savedTheme);

  button.addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    const isDark = theme === "dark";
    button.setAttribute("aria-pressed", String(isDark));
    button.setAttribute("aria-label", isDark ? "Cambiar a modo diurno" : "Cambiar a modo nocturno");
    button.title = isDark ? "Cambiar a modo diurno" : "Cambiar a modo nocturno";
    try {
      localStorage.setItem("nuam-theme", theme);
    } catch (_) {}
  }
}

async function boot() {
  setupThemeToggle();
  setupMobileNav();
  initMantenedorPage();
  initCargaMasivaPage();
  initAuditoriaPage();

  const isLoginPage = document.body.dataset.loginPage === "true";
  let initialSessionResolved = false;
  let resolveInitialSession;
  const initialSessionPromise = new Promise((resolve) => {
    resolveInitialSession = resolve;
  });
  supabase.auth.onAuthStateChange((event, session) => {
    window.setTimeout(() => {
      if (event === "INITIAL_SESSION" && !initialSessionResolved) {
        initialSessionResolved = true;
        resolveInitialSession(session);
        return;
      }

      if (session && isLoginPage) {
        location.replace(getPostLoginPage());
        return;
      }
      if (!session && !isLoginPage) {
        goToLoginPage();
        return;
      }
      void syncSession(session).catch(() => {});
    }, 0);
  });

  let timeoutId;
  const initialSession = await Promise.race([
    initialSessionPromise,
    new Promise((resolve) => {
      timeoutId = window.setTimeout(() => resolve(null), 1500);
    }),
  ]);
  window.clearTimeout(timeoutId);
  initialSessionResolved = true;

  if (!initialSession && !isLoginPage) {
    goToLoginPage();
    return;
  }

  document.documentElement.dataset.authReady = "true";
  if (initialSession && isLoginPage) {
    location.replace(getPostLoginPage());
    return;
  }

  if (isLoginPage) openAuthModal();
  void syncSession(initialSession).catch(() => {});
}

boot();