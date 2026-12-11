"use strict";

const API_BASE = "";
const GEL = new Intl.NumberFormat("ka-GE", { maximumFractionDigits: 0 });
const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

let units = [];
const unitCache = new Map();

function readCompare() {
  try {
    const value = JSON.parse(localStorage.getItem("auraCompare") || "[]");
    return Array.isArray(value) ? [...new Set(value.filter((id) => typeof id === "string"))].slice(-4) : [];
  } catch {
    return [];
  }
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

const galleryData = {
  facade: {
    image: "assets/aura-facade.png",
    alt: "AURA Residence-ის ფასადის ვიზუალი",
    title: "ფასადი ბუნებრივი ტონებით",
    text: "მშვიდი მასალები, ღრმა აივნები და ფართო მინის ფრონტი ქმნის საცხოვრებელს, რომელიც premium-ს ზედმეტი ხმაურის გარეშე ამბობს."
  },
  lobby: {
    image: "assets/aura-lobby.png",
    alt: "AURA Residence-ის ლობის ვიზუალი",
    title: "ლობი ყოველდღიური კომფორტისთვის",
    text: "კონსიერჟის ზონა, lounge და ნათელი მისაღები სივრცე ეხმარება გაყიდვების გუნდს აჩვენოს სერვისი, არა მხოლოდ კვადრატული მეტრები."
  },
  courtyard: {
    image: "assets/aura-courtyard.png",
    alt: "AURA Residence-ის ეზოს ვიზუალი",
    title: "მწვანე ეზო როგორც მთავარი ღირებულება",
    text: "ეზო წარმოდგენილია როგორც საცხოვრებლის სოციალური ცენტრი: წყლის ელემენტი, ჩრდილიანი ზონები და მშვიდი რეკრეაცია."
  }
};

const state = {
  compare: readCompare()
};

function money(value) {
  return `${GEL.format(Math.round(value))} ₾`;
}

function labelStatus(status) {
  return {
    available: "თავისუფალი",
    limited: "ბოლო შეთავაზება",
    sold: "გაყიდულია"
  }[status] || status;
}

function labelView(view) {
  return {
    courtyard: "ეზოს ხედი",
    city: "ქალაქის ხედი",
    park: "პარკის ხედი"
  }[view] || view;
}

function setStatus(element, message, type = "") {
  if (!element) return;
  element.textContent = message;
  element.className = `status-note ${type}`.trim();
}

async function api(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    },
    ...options
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok || payload.ok === false) {
    throw new Error(payload.message || "მოთხოვნა ვერ შესრულდა");
  }
  return payload;
}

function syncCache(items) {
  items.forEach((unit) => unitCache.set(unit.id, unit));
}

function buildUnitQuery() {
  const params = new URLSearchParams({
    rooms: $("#roomFilter").value,
    status: $("#statusFilter").value,
    view: $("#viewFilter").value,
    maxPrice: $("#budgetFilter").value,
    sort: $("#sortUnits").value
  });
  return params.toString();
}

async function loadUnits() {
  const grid = $("#unitGrid");
  grid.setAttribute("aria-busy", "true");
  try {
    const data = await api(`/api/units?${buildUnitQuery()}`);
    units = data.items;
    syncCache(units);
    renderUnits();
    renderCompare();
  } catch (error) {
    units = [];
    $("#unitCount").textContent = "0";
    $("#emptyState").classList.add("active");
    $("#emptyState").textContent = `ბინების კატალოგი ვერ ჩაიტვირთა: ${error.message}`;
    grid.innerHTML = "";
  } finally {
    grid.removeAttribute("aria-busy");
  }
}

function renderUnits() {
  const grid = $("#unitGrid");
  $("#unitCount").textContent = units.length;
  $("#emptyState").classList.toggle("active", units.length === 0);
  if (units.length) {
    $("#emptyState").textContent = "ამ კომბინაციით ბინა ვერ მოიძებნა. შეცვალეთ ფილტრები ან დაგვიტოვეთ მოთხოვნა.";
  }

  grid.innerHTML = units.map((unit) => {
    const saved = state.compare.includes(unit.id);
    return `
      <article class="unit-card">
        <div class="unit-plan" aria-hidden="true">
          <span class="plan-room"></span><span class="plan-room"></span>
          <span class="plan-room"></span><span class="plan-room"></span>
        </div>
        <div class="unit-body">
          <div class="unit-meta">
          <span class="badge ${unit.status === "limited" ? "limited" : ""}">${escapeHtml(labelStatus(unit.status))}</span>
          <span>${escapeHtml(labelView(unit.view))}</span>
          </div>
        <h3>${escapeHtml(unit.id)} · ${escapeHtml(unit.rooms)} ოთახი</h3>
          <div class="unit-specs">
            <span><strong>${escapeHtml(unit.area)} მ²</strong>საერთო ფართი</span>
            <span><strong>${escapeHtml(unit.floor)}</strong>სართული</span>
            <span><strong>${escapeHtml(unit.terrace)} მ²</strong>ტერასა</span>
          </div>
        <p class="price">${escapeHtml(money(unit.price))}</p>
        </div>
        <div class="unit-actions">
          <button class="btn light tiny" type="button" data-compare="${escapeHtml(unit.id)}">${saved ? "შედარებიდან ამოღება" : "შედარება"}</button>
          <button class="btn green tiny" type="button" data-book-unit="${escapeHtml(unit.id)}">ტურის დაჯავშნა</button>
        </div>
      </article>
    `;
  }).join("");
}

function saveCompare() {
  localStorage.setItem("auraCompare", JSON.stringify(state.compare));
  renderCompare();
  renderUnits();
}

function renderCompare() {
  const list = $("#compareList");
  const selected = state.compare.map((id) => unitCache.get(id)).filter(Boolean);

  if (!selected.length) {
    list.innerHTML = `<p class="lead">შედარებისთვის აირჩიეთ ერთი ან რამდენიმე ბინა კატალოგიდან.</p>`;
  } else {
    list.innerHTML = selected.map((unit) => `
      <div class="compare-item">
        <div>
          <strong>${escapeHtml(unit.id)} · ${escapeHtml(unit.rooms)} ოთახი</strong>
          <span>${escapeHtml(unit.area)} მ² · ${escapeHtml(unit.floor)} სართული · ${escapeHtml(labelView(unit.view))} · ${escapeHtml(money(unit.price))}</span>
        </div>
        <button class="btn tiny light" type="button" data-remove-compare="${escapeHtml(unit.id)}">ამოღება</button>
      </div>
    `).join("");
  }

  $("#drawerCount").textContent = selected.length;
  $("#compareDrawer").classList.toggle("active", selected.length > 0);
}

function updateBudgetOutput() {
  $("#budgetOutput").textContent = `მაქს. ${money(Number($("#budgetFilter").value))}`;
}

function calculatePayment() {
  const price = Math.max(0, Number($("#calcPrice").value));
  const down = Math.min(price, Math.max(0, Number($("#calcDown").value)));
  const years = Math.max(1, Number($("#calcTerm").value));
  const annualRate = Math.max(0, Number($("#calcRate").value)) / 100;
  const months = years * 12;
  const principal = Math.max(0, price - down);
  const monthlyRate = annualRate / 12;
  const payment = monthlyRate === 0
    ? principal / months
    : principal * monthlyRate / (1 - Math.pow(1 + monthlyRate, -months));
  $("#monthlyPayment").textContent = money(payment || 0);
}

function openBooking(unitId = "") {
  const unit = unitCache.get(unitId);
  $("#bookingUnit").value = unitId;
  $("#bookingTitle").textContent = unit ? `ტური ბინაზე ${unit.id}` : "გაყიდვების ოფისში შეხვედრა";
  setStatus($("#bookingStatus"), "");
  $("#bookingModal").classList.add("active");
  document.body.classList.add("modal-open");
  setTimeout(() => $("#bookName").focus(), 60);
}

function closeBooking() {
  $("#bookingModal").classList.remove("active");
  document.body.classList.remove("modal-open");
}

async function submitJsonForm(form, endpoint) {
  const data = Object.fromEntries(new FormData(form));
  return api(endpoint, {
    method: "POST",
    body: JSON.stringify(data)
  });
}

$("#filters").addEventListener("input", () => {
  updateBudgetOutput();
  loadUnits();
});

$("#filters").addEventListener("reset", () => {
  setTimeout(() => {
    $("#budgetFilter").value = "1250000";
    updateBudgetOutput();
    loadUnits();
  });
});

$("#sortUnits").addEventListener("change", loadUnits);

$("#unitGrid").addEventListener("click", (event) => {
  const compareBtn = event.target.closest("[data-compare]");
  const bookBtn = event.target.closest("[data-book-unit]");

  if (compareBtn) {
    const id = compareBtn.dataset.compare;
    state.compare = state.compare.includes(id)
      ? state.compare.filter((item) => item !== id)
      : [...state.compare, id].slice(-4);
    saveCompare();
  }

  if (bookBtn) {
    const id = bookBtn.dataset.bookUnit;
    const unit = unitCache.get(id);
    if (unit) {
      $("#calcPrice").value = unit.price;
      $("#calcDown").value = Math.round(unit.price * 0.2);
      calculatePayment();
    }
    openBooking(id);
  }
});

$("#compareList").addEventListener("click", (event) => {
  const btn = event.target.closest("[data-remove-compare]");
  if (!btn) return;
  state.compare = state.compare.filter((id) => id !== btn.dataset.removeCompare);
  saveCompare();
});

$("#clearCompare").addEventListener("click", () => {
  state.compare = [];
  saveCompare();
});

$$(".calculator input").forEach((input) => input.addEventListener("input", calculatePayment));

$$(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    const data = galleryData[tab.dataset.gallery];
    $$(".tab").forEach((item) => {
      item.classList.toggle("active", item === tab);
      item.setAttribute("aria-selected", item === tab ? "true" : "false");
    });
    $("#galleryImage").src = data.image;
    $("#galleryImage").alt = data.alt;
    $("#galleryTitle").textContent = data.title;
    $("#galleryText").textContent = data.text;
  });
});

$$("[data-open-booking]").forEach((button) => button.addEventListener("click", () => openBooking()));
$$("[data-close-modal]").forEach((button) => button.addEventListener("click", closeBooking));

$("#bookingModal").addEventListener("click", (event) => {
  if (event.target.id === "bookingModal") closeBooking();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeBooking();
    document.body.classList.remove("menu-open");
    $(".menu-toggle").setAttribute("aria-expanded", "false");
  }
});

$("#bookingForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type='submit']");
  button.disabled = true;
  setStatus($("#bookingStatus"), "იგზავნება...");
  try {
    const result = await submitJsonForm(form, "/api/bookings");
    setStatus($("#bookingStatus"), `დაჯავშნა მიღებულია. მოთხოვნის ნომერი: ${result.id}`, "success");
    form.reset();
  } catch (error) {
    setStatus($("#bookingStatus"), error.message, "error");
  } finally {
    button.disabled = false;
  }
});

$("#leadForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type='submit']");
  button.disabled = true;
  setStatus($("#leadStatus"), "იგზავნება...");
  try {
    const result = await submitJsonForm(form, "/api/leads");
    setStatus($("#leadStatus"), `მოთხოვნა გაიგზავნა. ნომერი: ${result.id}`, "success");
    form.reset();
  } catch (error) {
    setStatus($("#leadStatus"), error.message, "error");
  } finally {
    button.disabled = false;
  }
});

$(".menu-toggle").addEventListener("click", () => {
  const isOpen = document.body.classList.toggle("menu-open");
  $(".menu-toggle").setAttribute("aria-expanded", String(isOpen));
});

$$(".nav a").forEach((link) => {
  link.addEventListener("click", () => {
    document.body.classList.remove("menu-open");
    $(".menu-toggle").setAttribute("aria-expanded", "false");
  });
});

async function boot() {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  $("#bookDate").min = [tomorrow.getFullYear(), String(tomorrow.getMonth() + 1).padStart(2, "0"), String(tomorrow.getDate()).padStart(2, "0")].join("-");
  updateBudgetOutput();
  renderCompare();
  calculatePayment();
  await loadUnits();
}

boot();
