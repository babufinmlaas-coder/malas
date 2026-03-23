/* ملاس - Prototype تطبيق تاكسي (بدون سيرفر)
   الفكرة: كل شيء يتم حفظه في localStorage بحيث تقدر تفتح العميل والسائق في تبويبَين مختلفين وتشوف الحالة تتغير. */

const STORAGE_KEYS = {
  auth: "mlaass.auth.v1",
  rides: "mlaass.rides.v1",
  drivers: "mlaass.drivers.v1",
  users: "mlaass.users.v1",
  meta: "mlaass.meta.v1",
};

const DEMO = {
  currency: "جنيه سوداني",
  distanceMode: "تقريبي",
  cities: ["الخرطوم", "بحري", "أمدرمان"],
  paymentMethods: ["كاش", "بطاقة (تجريبي)"],
  vehicleTypes: [
    { id: "mini", name: "ميني", baseKm: 3, etaMin: 6, pricePerKm: 900 },
    { id: "sedan", name: "سيدان", baseKm: 3, etaMin: 7, pricePerKm: 1100 },
    { id: "suv", name: "SUV", baseKm: 3, etaMin: 9, pricePerKm: 1450 },
  ],
};

const STATUS = {
  REQUESTED: "REQUESTED",
  DRIVER_ASSIGNED: "DRIVER_ASSIGNED",
  DRIVER_ACCEPTED: "DRIVER_ACCEPTED",
  DRIVER_ARRIVING: "DRIVER_ARRIVING",
  ON_TRIP: "ON_TRIP",
  COMPLETED: "COMPLETED",
  CANCELLED: "CANCELLED",
};

const PAYMENT_STATUS = {
  UNPAID: "UNPAID",
  PAID: "PAID",
};

function nowIso() {
  return new Date().toISOString();
}

function safeJsonParse(str, fallback) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

function uid() {
  if (globalThis.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `id_${Math.random().toString(16).slice(2)}_${Date.now()}`;
}

function loadFromStorage(key, fallback) {
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  return safeJsonParse(raw, fallback);
}

function saveToStorage(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function getAuth() {
  return loadFromStorage(STORAGE_KEYS.auth, { role: null, userId: null });
}

function setAuth(next) {
  saveToStorage(STORAGE_KEYS.auth, next);
  updateUserBadge();
}

function seedIfNeeded() {
  const meta = loadFromStorage(STORAGE_KEYS.meta, { seeded: false });
  if (meta.seeded) return;

  const drivers = [
    { id: "drv1", name: "حسن", plate: "س-1234", isOnline: true, rating: 4.7, vehicle: "هيونداي اكسنت" },
    { id: "drv2", name: "أحمد", plate: "س-5592", isOnline: true, rating: 4.9, vehicle: "تويوتا كورولا" },
    { id: "drv3", name: "مريم", plate: "س-9012", isOnline: false, rating: 4.5, vehicle: "كيا ريو" },
  ];

  const users = {
    customers: [
      { id: "cust1", name: "سارة", phone: "09xxxxxxxx" },
      { id: "cust2", name: "عبدالله", phone: "09xxxxxxxx" },
    ],
    admins: [{ id: "admin1", name: "مشرف" }],
  };

  saveToStorage(STORAGE_KEYS.drivers, drivers);
  saveToStorage(STORAGE_KEYS.users, users);
  saveToStorage(STORAGE_KEYS.rides, []);
  saveToStorage(STORAGE_KEYS.meta, { seeded: true, seededAt: nowIso() });
}

function resetDemo() {
  localStorage.removeItem(STORAGE_KEYS.auth);
  localStorage.removeItem(STORAGE_KEYS.rides);
  localStorage.removeItem(STORAGE_KEYS.drivers);
  localStorage.removeItem(STORAGE_KEYS.users);
  localStorage.removeItem(STORAGE_KEYS.meta);
  seedIfNeeded();
  setAuth({ role: null, userId: null });
  toast("تمت إعادة ضبط التجربة");
  navigate("#/");
}

function getDrivers() {
  return loadFromStorage(STORAGE_KEYS.drivers, []);
}

function setDrivers(drivers) {
  saveToStorage(STORAGE_KEYS.drivers, drivers);
}

function getUsers() {
  return loadFromStorage(STORAGE_KEYS.users, { customers: [], admins: [] });
}

function getRides() {
  return loadFromStorage(STORAGE_KEYS.rides, []);
}

function setRides(rides) {
  saveToStorage(STORAGE_KEYS.rides, rides);
}

function updateRide(rideId, mutator) {
  const rides = getRides();
  const idx = rides.findIndex((r) => r.id === rideId);
  if (idx === -1) return null;
  const next = mutator({ ...rides[idx] });
  if (!next) return rides[idx];
  rides[idx] = next;
  setRides(rides);
  return next;
}

function formatMoney(n) {
  const nf = new Intl.NumberFormat("ar-SD", { maximumFractionDigits: 0 });
  return `${nf.format(Math.round(n))} ${DEMO.currency}`;
}

function estimateDistanceKm(fromText, toText) {
  // تقدير بسيط يعتمد على طول النص (لأننا بلا خرائط فعلية)
  const a = (fromText || "").length;
  const b = (toText || "").length;
  const base = 3 + Math.abs(a - b) / 10;
  const jitter = (a + b) % 7;
  return Math.max(1.5, Math.min(28, base + jitter));
}

function routePreview(fromText, toText) {
  const seed = (fromText + "|" + toText).split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const t = (seed % 1000) / 1000;
  // نقاط ثابتة بشكل “رسمي” داخل مربع
  const x1 = 10 + 20 * t;
  const y1 = 20 + 30 * (1 - t);
  const x2 = 80 - 25 * t;
  const y2 = 65 + 15 * (1 - t);
  const cx1 = (x1 + x2) / 2 + 12;
  const cy1 = (y1 + y2) / 2 - 20 * t;
  return { x1, y1, x2, y2, cx1, cy1 };
}

function statusLabel(status) {
  switch (status) {
    case STATUS.REQUESTED:
      return "جاري البحث عن سائق…";
    case STATUS.DRIVER_ASSIGNED:
      return "تم تحديد السائق";
    case STATUS.DRIVER_ACCEPTED:
      return "السائق قبل الرحلة";
    case STATUS.DRIVER_ARRIVING:
      return "السائق في الطريق";
    case STATUS.ON_TRIP:
      return "في الرحلة";
    case STATUS.COMPLETED:
      return "اكتملت الرحلة";
    case STATUS.CANCELLED:
      return "تم الإلغاء";
    default:
      return status;
  }
}

function pillClassForStatus(status) {
  switch (status) {
    case STATUS.REQUESTED:
      return "blue";
    case STATUS.DRIVER_ASSIGNED:
      return "warn";
    case STATUS.DRIVER_ACCEPTED:
    case STATUS.DRIVER_ARRIVING:
      return "brand";
    case STATUS.ON_TRIP:
      return "ok";
    case STATUS.COMPLETED:
      return "ok";
    case STATUS.CANCELLED:
      return "danger";
    default:
      return "";
  }
}

function toast(message, title = "تم") {
  const dialog = document.getElementById("toastDialog");
  const titleEl = document.getElementById("toastTitle");
  const bodyEl = document.getElementById("toastBody");
  titleEl.textContent = title;
  bodyEl.textContent = message;
  if (typeof dialog.showModal === "function") dialog.showModal();
  setTimeout(() => {
    if (typeof dialog.close === "function") dialog.close();
  }, 2400);
}

function updateUserBadge() {
  const badge = document.getElementById("userBadge");
  const auth = getAuth();

  if (!auth.role) {
    badge.textContent = "اختيار دور: تجريبي";
    badge.classList.remove("pill");
    return;
  }

  const users = getUsers();
  if (auth.role === "customer") {
    const c = users.customers.find((x) => x.id === auth.userId);
    badge.textContent = `عميل: ${c?.name || auth.userId}`;
    return;
  }
  if (auth.role === "driver") {
    badge.textContent = `سائق: ${auth.userId}`;
    return;
  }
  if (auth.role === "admin") {
    const a = users.admins.find((x) => x.id === auth.userId);
    badge.textContent = `إدارة: ${a?.name || auth.userId}`;
    return;
  }

  badge.textContent = `الدور: ${auth.role}`;
}

function navigate(hash) {
  if (location.hash === hash) {
    renderRoute();
    return;
  }
  location.hash = hash;
}

function getRoute() {
  const h = location.hash || "#/";
  const raw = h.replace(/^#/, "");
  if (!raw.startsWith("/")) return "/";
  return raw;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function renderLanding() {
  const users = getUsers();
  const customers = users.customers || [];
  const admins = users.admins || [];

  return `
    <div class="grid">
      <div class="col-12">
        <div class="card card-strong">
          <div class="title">
            <h2>ملاس - Prototype تاكسي للسودان</h2>
            <p>تجربة كاملة (عميل/سائق/إدارة) باستخدام localStorage</p>
          </div>
          <div class="notice">
            افتح هذا الملف مرتين في المتصفح (تبويب للعميل + تبويب للسائق) وسترى حالة الرحلة تتغير تلقائياً.
          </div>
          <div class="actions" style="margin-top: 14px;">
            <button class="btn primary" data-demo-role="customer" type="button">دخول كعميل</button>
            <button class="btn blue" data-demo-role="driver" type="button">دخول كسائق</button>
            <button class="btn" data-demo-role="admin" type="button">دخول كإدارة</button>
          </div>
        </div>
      </div>

      <div class="col-6">
        <div class="card">
          <div class="title">
            <h2>تجربة العميل</h2>
            <p>اطلب رحلة + تتبع + دفع وهمي</p>
          </div>
          <div class="small">اختر مستخدم تجريبي:</div>
          <div class="segmented" style="margin-top: 10px;">
            ${customers
              .map(
                (c) => `
                  <button type="button" data-pick="customer:${escapeHtml(c.id)}" aria-pressed="false">
                    ${escapeHtml(c.name)}
                  </button>
                `
              )
              .join("")}
          </div>
          <div class="actions">
            <button class="btn primary" data-go="customer" type="button">اذهب لتطبيق العميل</button>
          </div>
        </div>
      </div>

      <div class="col-6">
        <div class="card">
          <div class="title">
            <h2>تجربة السائق</h2>
            <p>استقبال طلب + قبول + حالة الرحلة</p>
          </div>
          <div class="small">اختر سائق تجريبي:</div>
          <div class="segmented" style="margin-top: 10px;">
            ${getDrivers()
              .map(
                (d) => `
                  <button type="button" data-pick="driver:${escapeHtml(d.id)}" aria-pressed="false">
                    ${escapeHtml(d.name)} (${escapeHtml(d.plate)})
                  </button>
                `
              )
              .join("")}
          </div>
          <div class="actions">
            <button class="btn blue" data-go="driver" type="button">اذهب لتطبيق السائق</button>
          </div>
        </div>
      </div>

      <div class="col-12">
        <div class="card">
          <div class="title">
            <h2>لوحة الإدارة</h2>
            <p>عرض الرحلات وإدارة السائقين</p>
          </div>
          <div class="actions">
            <button class="btn" data-go="admin" type="button">اذهب للوحة الإدارة</button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderCustomerView() {
  const auth = getAuth();
  const users = getUsers();
  const customer = users.customers.find((x) => x.id === auth.userId) || users.customers[0];

  const rides = getRides();
  const myRides = rides.filter((r) => r.customer_id === customer?.id);
  const active = myRides.find((r) => ![STATUS.COMPLETED, STATUS.CANCELLED].includes(r.status));
  const last = myRides[0];

  const activeRide = active || null;
  const assignedDriver = activeRide?.driver_id ? getDrivers().find((d) => d.id === activeRide.driver_id) : null;

  return `
    <div class="grid">
      <div class="col-8">
        <div class="card card-strong">
          <div class="title">
            <h2>تطبيق العميل</h2>
            <p>اطلب رحلة داخل المدينة (خرائط تجريبية)</p>
          </div>

          ${activeRide ? renderRideStatusPanel(activeRide, assignedDriver, true) : renderRequestForm(customer)}
        </div>
      </div>

      <div class="col-4">
        <div class="card">
          <div class="title">
            <h2>آخر رحلاتك</h2>
            <p>سجل مختصر</p>
          </div>
          ${myRides.length === 0 ? `<div class="muted">لا توجد رحلات بعد.</div>` : renderMyRidesList(myRides)}
        </div>

        <div class="card" style="margin-top: 14px;">
          <div class="title">
            <h2>الإعدادات</h2>
            <p>خيارات الدفع</p>
          </div>
          <div class="muted small">الدفع تجريبي: عند اكتمال الرحلة يمكنك “دفع كاش” أو “بطاقة” عبر الأزرار.</div>
        </div>
      </div>
    </div>
  `;
}

function renderRequestForm(customer) {
  return `
    <form id="requestForm" class="view-form">
      <div class="row" style="margin-bottom: 8px;">
        <div class="col-12">
          <div class="pill brand">عميل تجريبي: ${escapeHtml(customer?.name || "—")}</div>
        </div>
      </div>

      <div class="row">
        <div style="flex: 1; min-width: 220px;">
          <label>الموقع (نقطة الانطلاق)</label>
          <input id="pickupText" type="text" placeholder="مثال: شارع الجامعة / الخرطوم" />
        </div>
        <div style="flex: 1; min-width: 220px;">
          <label>الوجهة</label>
          <input id="dropoffText" type="text" placeholder="مثال: سوق ليبيا / بحري" />
        </div>
      </div>

      <div class="row">
        <div style="flex: 1; min-width: 220px;">
          <label>نوع المركبة</label>
          <select id="vehicleType" aria-label="نوع المركبة">
            ${DEMO.vehicleTypes.map((v) => `<option value="${escapeHtml(v.id)}">${escapeHtml(v.name)}</option>`).join("")}
          </select>
        </div>
        <div style="flex: 1; min-width: 220px;">
          <label>طريقة الدفع</label>
          <select id="paymentMethod">
            ${DEMO.paymentMethods.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("")}
          </select>
        </div>
      </div>

      <div class="actions">
        <button id="calcBtn" class="btn" type="button">احسب السعر التقريبي</button>
        <button id="requestBtn" class="btn primary" type="submit">اطلب الآن</button>
      </div>

      <div id="pricePreview" class="small" style="margin-top: 10px;"></div>

      <div style="margin-top: 14px;">
        <div class="map-placeholder" aria-label="خريطة تجريبية">
          <svg class="route-svg" viewBox="0 0 100 100" preserveAspectRatio="none" id="routeSvg">
            <path id="routePath" d="M 10 30 C 45 12 55 70 90 65" stroke="rgba(96,165,250,.65)" stroke-width="2.2" fill="none"/>
            <circle class="marker" cx="18" cy="35" r="2.7" fill="rgba(52,211,153,.92)" id="fromMarker"/>
            <circle class="marker" cx="80" cy="70" r="2.7" fill="rgba(251,191,36,.95)" id="toMarker"/>
          </svg>
          <div class="small" style="position: absolute; bottom: 10px; right: 10px; opacity: .85;">
            مسار تجريبي بدون خرائط فعلية
          </div>
        </div>
      </div>
    </form>
  `;
}

function renderMyRidesList(myRides) {
  const limited = myRides.slice(0, 6);
  return `
    <table class="table" aria-label="قائمة رحلات العميل">
      <thead>
        <tr>
          <th>الحالة</th>
          <th>السائق</th>
        </tr>
      </thead>
      <tbody>
        ${limited
          .map((r) => {
            const driver = r.driver_id ? getDrivers().find((d) => d.id === r.driver_id) : null;
            return `
              <tr>
                <td>
                  <span class="pill ${pillClassForStatus(r.status)}">${escapeHtml(statusLabel(r.status))}</span>
                </td>
                <td>${escapeHtml(driver?.name || "—")}</td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    </table>
  `;
}

function renderRideStatusPanel(ride, driver, showCancel) {
  const t = getEtaText(ride);
  const distanceText = ride.estimated_km ? `${ride.estimated_km.toFixed(1)} كم (${DEMO.distanceMode})` : "—";

  const paymentBlock =
    ride.status === STATUS.COMPLETED
      ? renderPaymentBlock(ride)
      : `
        <div class="small muted">الدفع يظهر بعد اكتمال الرحلة.</div>
      `;

  const cancelBlock = showCancel && ![STATUS.COMPLETED, STATUS.CANCELLED].includes(ride.status) ? `
    <div class="actions">
      <button class="btn danger" data-action="cancelRide" data-ride-id="${escapeHtml(ride.id)}" type="button">إلغاء الرحلة</button>
    </div>
  ` : "";

  const fromTo = `
    <div class="row" style="margin-top: 8px;">
      <div style="flex: 1; min-width: 220px;">
        <div class="small muted">الانطلاق</div>
        <strong>${escapeHtml(ride.pickup_text || "—")}</strong>
      </div>
      <div style="flex: 1; min-width: 220px;">
        <div class="small muted">الوجهة</div>
        <strong>${escapeHtml(ride.dropoff_text || "—")}</strong>
      </div>
    </div>
  `;

  const preview = routePreview(ride.pickup_text || "", ride.dropoff_text || "");
  const progress = getProgress01(ride);
  const animatedX = preview.x1 + (preview.x2 - preview.x1) * progress;
  const animatedY = preview.y1 + (preview.y2 - preview.y1) * progress;

  const svg = `
    <div style="margin-top: 12px;">
      <div class="map-placeholder">
        <svg class="route-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
          <path d="M ${preview.x1} ${preview.y1} C ${preview.cx1} ${preview.cy1} ${preview.cx1} ${preview.cy1} ${preview.x2} ${preview.y2}"
            stroke="rgba(96,165,250,.65)" stroke-width="2.2" fill="none" />
          <circle cx="${preview.x1}" cy="${preview.y1}" r="2.7" fill="rgba(52,211,153,.92)" id="fromMarker"/>
          <circle cx="${preview.x2}" cy="${preview.y2}" r="2.7" fill="rgba(251,191,36,.95)" id="toMarker"/>
          <circle cx="${animatedX}" cy="${animatedY}" r="3.2" fill="rgba(255,255,255,.95)" class="marker"/>
        </svg>
        <div class="small" style="position: absolute; bottom: 10px; right: 10px; opacity: .85;">
          تتبع تجريبي للمركبة
        </div>
      </div>
    </div>
  `;

  return `
    <div class="status-bar">
      <div class="status-line">
        <div class="status-left">
          <strong>الرحلة #{escapeHtml(ride.short_id)}</strong>
          <span class="pill ${pillClassForStatus(ride.status)}">${escapeHtml(statusLabel(ride.status))}</span>
        </div>
        <div style="text-align: left;">
          <div class="small muted">الوقت التقريبي</div>
          <strong>${escapeHtml(t)}</strong>
        </div>
      </div>

      ${fromTo}
      <div class="row" style="margin-top: 6px;">
        <div class="pill blue">المسافة: ${escapeHtml(distanceText)}</div>
        <div class="pill brand">السعر التقريبي: ${escapeHtml(ride.estimated_price_text || "—")}</div>
      </div>

      ${svg}

      <div class="card" style="padding: 12px; background: rgba(255,255,255,.04); border-radius: 14px; border: 1px solid rgba(255,255,255,.10); margin-top: 6px;">
        <div class="row" style="justify-content: space-between;">
          <div>
            <div class="small muted">بيانات السائق</div>
            <strong>${escapeHtml(driver?.name || "يتم تحديد السائق…")}</strong>
            <div class="small muted" style="margin-top: 4px;">${escapeHtml(driver?.plate ? `اللوحة: ${driver.plate}` : "")}</div>
          </div>
          <div style="text-align: left;">
            <div class="small muted">تقييم</div>
            <strong>${escapeHtml(driver ? String(driver.rating) : "—")}</strong>
          </div>
        </div>
      </div>

      ${paymentBlock}
      ${cancelBlock}
    </div>
  `;
}

function getProgress01(ride) {
  // تحويل حالة الرحلة إلى تقدم 0..1
  switch (ride.status) {
    case STATUS.REQUESTED:
      return 0.05;
    case STATUS.DRIVER_ASSIGNED:
      return 0.18;
    case STATUS.DRIVER_ACCEPTED:
      return 0.35;
    case STATUS.DRIVER_ARRIVING:
      return 0.55;
    case STATUS.ON_TRIP:
      return 0.78;
    case STATUS.COMPLETED:
      return 1;
    case STATUS.CANCELLED:
      return 0.08;
    default:
      return 0.1;
  }
}

function getEtaText(ride) {
  // ETA تجريبي يعتمد على وقت البداية
  const createdAt = ride.created_at ? new Date(ride.created_at).getTime() : Date.now();
  const elapsedSec = Math.max(0, (Date.now() - createdAt) / 1000);

  if (ride.status === STATUS.REQUESTED) return "—";
  if (ride.status === STATUS.DRIVER_ASSIGNED) return "حوالي 1-3 د";
  if (ride.status === STATUS.DRIVER_ACCEPTED) return "حوالي 3-5 د";
  if (ride.status === STATUS.DRIVER_ARRIVING) return `حوالي ${Math.max(1, Math.round(5 - elapsedSec / 20))} د`;
  if (ride.status === STATUS.ON_TRIP) return `حوالي ${Math.max(0, Math.round(10 - elapsedSec / 10))} د`;
  if (ride.status === STATUS.COMPLETED) return "تم";
  if (ride.status === STATUS.CANCELLED) return "—";
  return "—";
}

function renderPaymentBlock(ride) {
  const paid = ride.payment_status === PAYMENT_STATUS.PAID;
  const amountText = ride.estimated_price_text || "—";
  const paymentMethod = ride.payment_method || "كاش";
  const actionLabel = paymentMethod.includes("بطاقة") ? "ادفع بطاقة (تجريبي)" : "ادفع كاش";

  return `
    <div class="card" style="padding: 12px; background: rgba(255,255,255,.04); border-radius: 14px; border: 1px solid rgba(255,255,255,.10);">
      <div class="row" style="justify-content: space-between;">
        <div>
          <div class="small muted">الدفع</div>
          <strong>${escapeHtml(amountText)}</strong>
          <div class="small muted" style="margin-top: 4px;">الطريقة: ${escapeHtml(paymentMethod)}</div>
        </div>
        <div style="text-align: left;">
          <div class="small muted">الحالة</div>
          <span class="pill ${paid ? "ok" : "warn"}">${paid ? "مدفوع" : "غير مدفوع"}</span>
        </div>
      </div>
      <div class="actions">
        <button class="btn primary" data-action="payRide" data-ride-id="${escapeHtml(ride.id)}" type="button" ${paid ? "disabled" : ""}>
          ${escapeHtml(actionLabel)}
        </button>
      </div>
      <div class="small muted" style="margin-top: 8px;">
        ملاحظة: هذا دفع تجريبي لعرض تجربة التطبيق فقط.
      </div>
    </div>
  `;
}

function renderDriverView() {
  const auth = getAuth();
  const drivers = getDrivers();
  const driver = drivers.find((d) => d.id === auth.userId) || drivers[0];
  const rides = getRides();

  const myAssigned = rides.filter((r) => r.driver_id === driver?.id);
  const active = myAssigned.find((r) => ![STATUS.COMPLETED, STATUS.CANCELLED].includes(r.status));
  const queued = myAssigned.filter((r) => r.status === STATUS.DRIVER_ASSIGNED || r.status === STATUS.REQUESTED);

  const availableOnline = driver?.isOnline;

  return `
    <div class="grid">
      <div class="col-8">
        <div class="card card-strong">
          <div class="title">
            <h2>تطبيق السائق</h2>
            <p>قبول الرحلات وتحديث الحالة</p>
          </div>

          <div class="row" style="margin-bottom: 10px;">
            <span class="pill ${availableOnline ? "ok" : "danger"}">${availableOnline ? "متصل (جاهز)" : "غير متصل"}</span>
            <span class="pill brand">${escapeHtml(driver?.name || "—")} • ${escapeHtml(driver?.plate || "—")}</span>
          </div>

          <div class="actions" style="margin-top: 0;">
            <button class="btn ${availableOnline ? "danger" : "primary"}" data-action="toggleDriverOnline" data-driver-id="${escapeHtml(driver?.id)}" type="button">
              ${availableOnline ? "إيقاف التجهيز" : "تشغيل التجهيز"}
            </button>
          </div>

          ${
            active
              ? renderDriverRidePanel(active, driver)
              : renderDriverNoRidePanel(queued, driver)
          }
        </div>
      </div>

      <div class="col-4">
        <div class="card">
          <div class="title">
            <h2>لوحة مهام سريعة</h2>
            <p>آخر تحديثات</p>
          </div>
          ${
            active
              ? `
                <div class="notice">
                  لديك رحلة نشطة: <strong>${escapeHtml(active.short_id)}</strong>
                  <div class="small muted" style="margin-top: 6px;">الحالة: ${escapeHtml(statusLabel(active.status))}</div>
                </div>
              `
              : `
                <div class="muted">لا توجد رحلات نشطة حالياً.</div>
              `
          }
          <div class="small muted" style="margin-top: 12px;">
            لعرض “تجربة كاملة”، افتح تبويب للعميل واطلب رحلة ثم تبويب السائق واطلب قبول/تحديث.
          </div>
        </div>

        <div class="card" style="margin-top: 14px;">
          <div class="title">
            <h2>الرحلات السابقة</h2>
            <p>مختصر</p>
          </div>
          ${renderDriverHistory(myAssigned)}
        </div>
      </div>
    </div>
  `;
}

function renderDriverNoRidePanel(queued, driver) {
  const hasQueued = queued && queued.length > 0;
  if (!hasQueued) {
    return `
      <div class="notice">
        لا توجد طلبات لك الآن. تأكد أن حالتك “متصل (جاهز)”.
      </div>
      <div class="small muted" style="margin-top: 10px;">
        سيظهر طلب الرحلة هنا عندما يقوم العميل بطلب رحلة.
      </div>
    `;
  }

  const r = queued[0];
  const customerName = getUsers().customers.find((c) => c.id === r.customer_id)?.name || "—";
  return `
    <div class="notice">
      يوجد طلب جديد قريباً من حالتك
      <div class="small muted" style="margin-top: 6px;">الرحلة: <strong>${escapeHtml(r.short_id)}</strong></div>
      <div class="small muted" style="margin-top: 4px;">العميل: <strong>${escapeHtml(customerName)}</strong></div>
    </div>
  `;
}

function renderDriverRidePanel(ride, driver) {
  const customer = getUsers().customers.find((c) => c.id === ride.customer_id);
  const canAccept = ride.status === STATUS.DRIVER_ASSIGNED;
  const canArrive = ride.status === STATUS.DRIVER_ACCEPTED;
  const canStartTrip = ride.status === STATUS.DRIVER_ARRIVING;
  const canComplete = ride.status === STATUS.ON_TRIP;

  const eta = getEtaText(ride);

  const actions = `
    <div class="actions">
      <button class="btn primary" data-action="driverAccept" data-ride-id="${escapeHtml(ride.id)}" type="button" ${!canAccept ? "disabled" : ""}>
        قبول الرحلة
      </button>
      <button class="btn blue" data-action="driverArriving" data-ride-id="${escapeHtml(ride.id)}" type="button" ${!canArrive ? "disabled" : ""}>
        وصلت/في الطريق
      </button>
      <button class="btn" data-action="driverStartTrip" data-ride-id="${escapeHtml(ride.id)}" type="button" ${!canStartTrip ? "disabled" : ""}>
        بدء الرحلة
      </button>
      <button class="btn ok" data-action="driverComplete" data-ride-id="${escapeHtml(ride.id)}" type="button" ${!canComplete ? "disabled" : ""}>
        إنهاء الرحلة
      </button>
      <button class="btn danger" data-action="driverCancel" data-ride-id="${escapeHtml(ride.id)}" type="button" ${[STATUS.COMPLETED, STATUS.CANCELLED].includes(ride.status) ? "disabled" : ""}>
        إلغاء
      </button>
    </div>
  `;

  return `
    <div class="status-bar">
      <div class="status-line">
        <div class="status-left">
          <strong>رحلتك #{escapeHtml(ride.short_id)}</strong>
          <span class="pill ${pillClassForStatus(ride.status)}">${escapeHtml(statusLabel(ride.status))}</span>
        </div>
        <div style="text-align: left;">
          <div class="small muted">مؤشر الوقت</div>
          <strong>${escapeHtml(eta)}</strong>
        </div>
      </div>

      <div class="row" style="margin-top: 8px;">
        <div class="pill brand">العميل: ${escapeHtml(customer?.name || "—")}</div>
        <div class="pill blue">النوع: ${escapeHtml(ride.vehicle_type_name || "—")}</div>
      </div>

      <div class="row" style="margin-top: 6px;">
        <div style="flex: 1; min-width: 220px;">
          <div class="small muted">الانطلاق</div>
          <strong>${escapeHtml(ride.pickup_text || "—")}</strong>
        </div>
        <div style="flex: 1; min-width: 220px;">
          <div class="small muted">الوجهة</div>
          <strong>${escapeHtml(ride.dropoff_text || "—")}</strong>
        </div>
      </div>

      ${renderRideStatusTimeline(ride)}

      ${actions}

      <div class="small muted" style="margin-top: 4px;">
        يمكنك التحكم هنا، أو تترك التقدم يتم تلقائياً أيضاً (في تبويب العميل/التجربة).
      </div>
    </div>
  `;
}

function renderRideStatusTimeline(ride) {
  const steps = [
    { key: STATUS.REQUESTED, label: "طلب العميل" },
    { key: STATUS.DRIVER_ASSIGNED, label: "تحديد السائق" },
    { key: STATUS.DRIVER_ACCEPTED, label: "قبول السائق" },
    { key: STATUS.DRIVER_ARRIVING, label: "في الطريق" },
    { key: STATUS.ON_TRIP, label: "الرحلة بدأت" },
    { key: STATUS.COMPLETED, label: "تمت الرحلة" },
  ];

  const idx = steps.findIndex((s) => s.key === ride.status);
  const cur = idx === -1 ? 0 : idx;

  return `
    <div class="card" style="padding: 12px; background: rgba(255,255,255,.04); border-radius: 14px; border: 1px solid rgba(255,255,255,.10);">
      <div class="small muted" style="margin-bottom: 8px;">مراحل الرحلة</div>
      <div class="segmented" style="gap: 10px;">
        ${steps
          .map((s, i) => {
            const done = i < cur;
            const active = i === cur;
            const color = done ? "ok" : active ? "brand" : "";
            return `<span class="pill ${color}">${escapeHtml(s.label)}</span>`;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderDriverHistory(myAssigned) {
  const history = myAssigned
    .filter((r) => [STATUS.COMPLETED, STATUS.CANCELLED].includes(r.status))
    .slice(0, 6);
  if (history.length === 0) return `<div class="muted">لا توجد رحلات سابقة.</div>`;
  return `
    <table class="table" aria-label="سجل السائق">
      <thead>
        <tr>
          <th>الرحلة</th>
          <th>الحالة</th>
        </tr>
      </thead>
      <tbody>
        ${history
          .map(
            (r) => `
              <tr>
                <td>${escapeHtml(r.short_id)}</td>
                <td><span class="pill ${pillClassForStatus(r.status)}">${escapeHtml(statusLabel(r.status))}</span></td>
              </tr>
            `
          )
          .join("")}
      </tbody>
    </table>
  `;
}

function renderAdminView() {
  const auth = getAuth();
  const isAdmin = auth.role === "admin";

  if (!isAdmin) {
    return `
      <div class="card card-strong">
        <div class="title">
          <h2>الإدارة</h2>
          <p>غير مسجل دخول كإدارة</p>
        </div>
        <div class="notice">اذهب للرئيسية ثم اختر “دخول كإدارة”.</div>
      </div>
    `;
  }

  const rides = getRides().slice().reverse();
  const drivers = getDrivers();
  const kpi = {
    totalRides: rides.length,
    activeRides: rides.filter((r) => ![STATUS.COMPLETED, STATUS.CANCELLED].includes(r.status)).length,
    completed: rides.filter((r) => r.status === STATUS.COMPLETED).length,
    cancelled: rides.filter((r) => r.status === STATUS.CANCELLED).length,
  };

  return `
    <div class="grid">
      <div class="col-12">
        <div class="card card-strong">
          <div class="title">
            <h2>لوحة الإدارة</h2>
            <p>متابعة رحلات + إدارة السائقين</p>
          </div>

          <div class="kpi-grid">
            <div class="kpi"><strong>${escapeHtml(String(kpi.totalRides))}</strong><span>عدد الرحلات</span></div>
            <div class="kpi"><strong>${escapeHtml(String(kpi.activeRides))}</strong><span>نشطة</span></div>
            <div class="kpi"><strong>${escapeHtml(String(kpi.completed))}</strong><span>مكتملة</span></div>
            <div class="kpi"><strong>${escapeHtml(String(kpi.cancelled))}</strong><span>ملغاة</span></div>
          </div>
        </div>
      </div>

      <div class="col-8">
        <div class="card">
          <div class="title">
            <h2>قائمة الرحلات</h2>
            <p>عرض مباشر</p>
          </div>

          ${
            rides.length === 0
              ? `<div class="muted">لا توجد رحلات حالياً.</div>`
              : `
                <table class="table" aria-label="رحلات">
                  <thead>
                    <tr>
                      <th>الرحلة</th>
                      <th>العميل</th>
                      <th>السائق</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rides
                      .slice(0, 14)
                      .map((r) => {
                        const cust = getUsers().customers.find((c) => c.id === r.customer_id);
                        const drv = r.driver_id ? getDrivers().find((d) => d.id === r.driver_id) : null;
                        return `
                          <tr>
                            <td>${escapeHtml(r.short_id)}</td>
                            <td>${escapeHtml(cust?.name || "—")}</td>
                            <td>${escapeHtml(drv?.name || "—")}</td>
                            <td><span class="pill ${pillClassForStatus(r.status)}">${escapeHtml(statusLabel(r.status))}</span></td>
                          </tr>
                        `;
                      })
                      .join("")}
                  </tbody>
                </table>
              `
          }
          <div class="small muted" style="margin-top: 10px;">
            الحد الأقصى للعرض: 14 رحلة (للـ Prototype).
          </div>
        </div>
      </div>

      <div class="col-4">
        <div class="card">
          <div class="title">
            <h2>السائقون</h2>
            <p>تشغيل/إيقاف</p>
          </div>
          ${
            drivers.length === 0
              ? `<div class="muted">لا يوجد بيانات سائقين.</div>`
              : `
                <table class="table" aria-label="سائقون">
                  <thead>
                    <tr>
                      <th>الاسم</th>
                      <th>الحالة</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${drivers
                      .map((d) => {
                        return `
                          <tr>
                            <td>
                              <strong>${escapeHtml(d.name)}</strong>
                              <div class="small muted">${escapeHtml(d.plate)} • ${escapeHtml(d.vehicle)}</div>
                            </td>
                            <td>
                              <span class="pill ${d.isOnline ? "ok" : "danger"}">${d.isOnline ? "متصل" : "متوقف"}</span>
                              <div style="margin-top: 8px;">
                                <button class="btn ${d.isOnline ? "danger" : "primary"}" data-action="adminToggleDriver" data-driver-id="${escapeHtml(d.id)}" type="button">
                                  ${d.isOnline ? "إيقاف" : "تشغيل"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        `;
                      })
                      .join("")}
                  </tbody>
                </table>
              `
          }
        </div>
      </div>
    </div>
  `;
}

function renderEmptyGuard(msg) {
  return `<div class="card card-strong"><div class="notice">${escapeHtml(msg)}</div></div>`;
}

function renderRoute() {
  const viewRoot = document.getElementById("viewRoot");
  const auth = getAuth();
  const route = getRoute();

  // تحديث badge في كل render
  updateUserBadge();

  // إذا ما في auth، خليه على الرئيسية
  if (route !== "/" && !auth.role) {
    viewRoot.innerHTML = renderEmptyGuard("اختر دورك أولاً من الصفحة الرئيسية.");
    return;
  }

  if (route === "/") {
    viewRoot.innerHTML = renderLanding();
    return;
  }
  if (route === "/customer") {
    if (auth.role !== "customer") {
      viewRoot.innerHTML = renderEmptyGuard("تحتاج دخول كـ عميل.");
      return;
    }
    viewRoot.innerHTML = renderCustomerView();
    updateRoutePreviewOnTyping();
    return;
  }
  if (route === "/driver") {
    if (auth.role !== "driver") {
      viewRoot.innerHTML = renderEmptyGuard("تحتاج دخول كـ سائق.");
      return;
    }
    viewRoot.innerHTML = renderDriverView();
    return;
  }
  if (route === "/admin") {
    viewRoot.innerHTML = renderAdminView();
    return;
  }

  viewRoot.innerHTML = renderEmptyGuard("الصفحة غير موجودة في الـ Prototype.");
}

function ensureActiveDriverAssignmentProgress() {
  const rides = getRides();
  const drivers = getDrivers();
  const onlineDriverIds = new Set(drivers.filter((d) => d.isOnline).map((d) => d.id));

  const updated = new Set();

  for (const r of rides) {
    if ([STATUS.COMPLETED, STATUS.CANCELLED].includes(r.status)) continue;

    // 1) طلب بدون سائق -> اختر سائق متصل
    if (r.status === STATUS.REQUESTED) {
      // نعيّن سائق فقط لو في سائق متصل
      const available = drivers.filter((d) => d.isOnline);
      if (available.length === 0) continue;
      const pick = available[(r._assign_index_seed || 0) % available.length] || available[0];
      const nextDriverId = pick.id;

      const next = {
        ...r,
        driver_id: nextDriverId,
        vehicle_type_name: r.vehicle_type_name || r.vehicle_type || "—",
        status: STATUS.DRIVER_ASSIGNED,
        assigned_at: r.assigned_at || nowIso(),
      };
      updateRide(r.id, () => next);
      updated.add(r.id);
    }

    // 2) بعد تحديد السائق -> إن لم يتدخل السائق، نواصل تلقائياً بعد مدة
    const assignedAt = r.assigned_at ? new Date(r.assigned_at).getTime() : null;
    const createdAt = r.created_at ? new Date(r.created_at).getTime() : Date.now();
    const elapsedMs = Date.now() - (assignedAt || createdAt);

    if (r.status === STATUS.DRIVER_ASSIGNED && elapsedMs > 4500) {
      if (r.driver_id && onlineDriverIds.has(r.driver_id)) {
        const next = { ...r, status: STATUS.DRIVER_ACCEPTED, accepted_at: r.accepted_at || nowIso() };
        updateRide(r.id, () => next);
      }
    }

    if (r.status === STATUS.DRIVER_ACCEPTED && elapsedMs > 9000) {
      const next = { ...r, status: STATUS.DRIVER_ARRIVING, arriving_at: r.arriving_at || nowIso() };
      updateRide(r.id, () => next);
    }

    if (r.status === STATUS.DRIVER_ARRIVING && elapsedMs > 13000) {
      const next = { ...r, status: STATUS.ON_TRIP, started_at: r.started_at || nowIso() };
      updateRide(r.id, () => next);
    }

    if (r.status === STATUS.ON_TRIP && elapsedMs > 22000) {
      const next = {
        ...r,
        status: STATUS.COMPLETED,
        completed_at: r.completed_at || nowIso(),
        payment_status: r.payment_status || PAYMENT_STATUS.UNPAID,
      };
      updateRide(r.id, () => next);
    }
  }

  if (updated.size > 0) {
    // إعادة render خفيفة
    renderRoute();
  }
}

function computeEstimatedPrice(pickupText, dropoffText, vehicleTypeId) {
  const distKm = estimateDistanceKm(pickupText, dropoffText);
  const v = DEMO.vehicleTypes.find((x) => x.id === vehicleTypeId) || DEMO.vehicleTypes[0];
  // تقدير سعر: (سعر لكل كم + رسوم ثابتة بسيطة)
  const fixed = 2500;
  const price = fixed + distKm * v.pricePerKm;
  return { distKm, price, v };
}

function createRide({ customerId, pickupText, dropoffText, vehicleTypeId, paymentMethod }) {
  const { distKm, price, v } = computeEstimatedPrice(pickupText, dropoffText, vehicleTypeId);
  const short_id = String(Math.floor(Math.random() * 9000) + 1000);
  const vehicleTypeName = v.name;

  const ride = {
    id: uid(),
    short_id,
    customer_id: customerId,
    pickup_text: pickupText,
    dropoff_text: dropoffText,
    vehicle_type: vehicleTypeId,
    vehicle_type_name: vehicleTypeName,
    payment_method: paymentMethod,
    status: STATUS.REQUESTED,
    created_at: nowIso(),
    estimated_km: distKm,
    estimated_price: price,
    estimated_price_text: formatMoney(price),
    payment_status: PAYMENT_STATUS.UNPAID,
    driver_id: null,
  };

  const rides = getRides();
  rides.push(ride);
  setRides(rides);
  return ride;
}

function handleRequestSubmission(e) {
  e.preventDefault();
  const auth = getAuth();
  const pickupText = document.getElementById("pickupText").value.trim();
  const dropoffText = document.getElementById("dropoffText").value.trim();
  const vehicleTypeId = document.getElementById("vehicleType").value;
  const paymentMethod = document.getElementById("paymentMethod").value;

  if (!auth.userId || auth.role !== "customer") {
    toast("سجل كعميل أولاً", "تنبيه");
    return;
  }

  if (!pickupText || !dropoffText) {
    toast("اكتب الانطلاق والوجهة", "تنبيه");
    return;
  }

  createRide({
    customerId: auth.userId,
    pickupText,
    dropoffText,
    vehicleTypeId,
    paymentMethod,
  });

  toast("تم إرسال طلب الرحلة. جارِ البحث عن سائق…");
  renderRoute();
}

function bindViewEvents() {
  // أحداث عامة
  document.getElementById("resetDemoBtn")?.addEventListener("click", () => resetDemo());

  document.querySelectorAll("[data-demo-role]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const role = btn.getAttribute("data-demo-role");
      const users = getUsers();
      if (role === "customer") {
        const c = users.customers[0];
        setAuth({ role: "customer", userId: c.id });
        navigate("#/customer");
        toast("تم الدخول كعميل تجريبي");
      } else if (role === "driver") {
        const drivers = getDrivers();
        const d = drivers[0];
        setAuth({ role: "driver", userId: d.id });
        navigate("#/driver");
        toast("تم الدخول كسائق تجريبي");
      } else if (role === "admin") {
        const a = users.admins[0];
        setAuth({ role: "admin", userId: a.id });
        navigate("#/admin");
        toast("تم الدخول كإدارة");
      }
    });
  });

  document.querySelectorAll("[data-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const v = btn.getAttribute("data-pick");
      const [role, userId] = v.split(":");
      setAuth({ role, userId });
      // لا ننتقل فوراً؛ المستخدم يقدر يضغط زر “اذهب…”
      toast(`تم اختيار: ${role}`);
    });
  });

  document.querySelectorAll("[data-go]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const to = btn.getAttribute("data-go");
      if (to === "customer" || to === "driver" || to === "admin") {
        // إذا ما في auth، نفعّل تلقائياً
        const auth = getAuth();
        if (!auth.role) {
          if (to === "customer") {
            const c = getUsers().customers[0];
            setAuth({ role: "customer", userId: c.id });
          } else if (to === "driver") {
            const d = getDrivers()[0];
            setAuth({ role: "driver", userId: d.id });
          } else if (to === "admin") {
            const a = getUsers().admins[0];
            setAuth({ role: "admin", userId: a.id });
          }
        }
        navigate(`#/${to}`);
      }
    });
  });

  // إرسال طلب العميل (delegation) لأن نموذج الطلب يتغير حسب الـ render
  document.body.addEventListener("submit", (e) => {
    const form = e.target;
    if (!form || form.id !== "requestForm") return;
    handleRequestSubmission(e);
  });

  // زر حساب السعر التقريبي (delegation)
  document.body.addEventListener("click", (e) => {
    const calcBtn = e.target.closest("#calcBtn");
    if (!calcBtn) return;
    const pickupText = document.getElementById("pickupText")?.value?.trim() || "";
    const dropoffText = document.getElementById("dropoffText")?.value?.trim() || "";
    const vehicleTypeId = document.getElementById("vehicleType")?.value;
    const preview = document.getElementById("pricePreview");
    if (!pickupText || !dropoffText) {
      if (preview) preview.textContent = "اكتب الانطلاق والوجهة أولاً.";
      return;
    }

    const { distKm, price } = computeEstimatedPrice(pickupText, dropoffText, vehicleTypeId);
    if (preview) preview.textContent = `تقدير: ${distKm.toFixed(1)} كم • السعر التقريبي: ${formatMoney(price)}`;

    // تحديث المسار التجريبي
    const p = routePreview(pickupText, dropoffText);
    const path = document.getElementById("routePath");
    const fromMarker = document.getElementById("fromMarker");
    const toMarker = document.getElementById("toMarker");
    if (path) path.setAttribute("d", `M ${p.x1} ${p.y1} C ${p.cx1} ${p.cy1} ${p.cx1} ${p.cy1} ${p.x2} ${p.y2}`);
    if (fromMarker) {
      fromMarker.setAttribute("cx", String(p.x1));
      fromMarker.setAttribute("cy", String(p.y1));
    }
    if (toMarker) {
      toMarker.setAttribute("cx", String(p.x2));
      toMarker.setAttribute("cy", String(p.y2));
    }
  });

  // أحداث الأزرار داخل الرحلة (delegation)
  document.body.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");
    if (!btn) return;
    const action = btn.getAttribute("data-action");

    const rideId = btn.getAttribute("data-ride-id");
    const driverId = btn.getAttribute("data-driver-id");

    if (action === "cancelRide") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "customer" || ride.customer_id !== auth.userId) {
        toast("لا تملك صلاحية الإلغاء", "تنبيه");
        return;
      }
      updateRide(rideId, (r) => {
        if ([STATUS.COMPLETED, STATUS.CANCELLED].includes(r.status)) return r;
        return { ...r, status: STATUS.CANCELLED, cancelled_at: nowIso() };
      });
      toast("تم إلغاء الرحلة");
      renderRoute();
      return;
    }

    if (action === "payRide") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "customer" || ride.customer_id !== auth.userId) {
        toast("لا تملك صلاحية الدفع", "تنبيه");
        return;
      }
      if (ride.status !== STATUS.COMPLETED) {
        toast("الدفع متاح بعد اكتمال الرحلة", "تنبيه");
        return;
      }
      updateRide(rideId, (r) => ({ ...r, payment_status: PAYMENT_STATUS.PAID, paid_at: nowIso() }));
      toast("تم الدفع بنجاح (تجريبي)");
      renderRoute();
      return;
    }

    if (action === "toggleDriverOnline") {
      if (!driverId) return;
      const auth = getAuth();
      if (auth.role !== "driver" || auth.userId !== driverId) {
        toast("هذا الزر للسائق فقط", "تنبيه");
        return;
      }
      const drivers = getDrivers();
      const next = drivers.map((d) => (d.id === driverId ? { ...d, isOnline: !d.isOnline } : d));
      setDrivers(next);
      toast("تم تحديث حالة السائق");
      renderRoute();
      return;
    }

    if (action === "adminToggleDriver") {
      if (!driverId) return;
      const auth = getAuth();
      if (auth.role !== "admin") {
        toast("لا تملك صلاحية إدارة السائقين", "تنبيه");
        return;
      }
      const drivers = getDrivers();
      const next = drivers.map((d) => (d.id === driverId ? { ...d, isOnline: !d.isOnline } : d));
      setDrivers(next);
      toast("تم تحديث السائق");
      renderRoute();
      return;
    }

    // أفعال السائق على الرحلة
    if (action === "driverAccept") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "driver" || ride.driver_id !== auth.userId) return;

      if (ride.status !== STATUS.DRIVER_ASSIGNED) return;
      updateRide(rideId, (r) => ({ ...r, status: STATUS.DRIVER_ACCEPTED, accepted_at: nowIso() }));
      toast("تم قبول الرحلة");
      renderRoute();
      return;
    }

    if (action === "driverArriving") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "driver" || ride.driver_id !== auth.userId) return;

      if (ride.status !== STATUS.DRIVER_ACCEPTED) return;
      updateRide(rideId, (r) => ({ ...r, status: STATUS.DRIVER_ARRIVING, arriving_at: nowIso() }));
      toast("تم تحديث حالة الوصول/الطريق");
      renderRoute();
      return;
    }

    if (action === "driverStartTrip") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "driver" || ride.driver_id !== auth.userId) return;

      if (ride.status !== STATUS.DRIVER_ARRIVING) return;
      updateRide(rideId, (r) => ({ ...r, status: STATUS.ON_TRIP, started_at: nowIso() }));
      toast("بدأت الرحلة");
      renderRoute();
      return;
    }

    if (action === "driverComplete") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "driver" || ride.driver_id !== auth.userId) return;

      if (![STATUS.ON_TRIP, STATUS.DRIVER_ARRIVING, STATUS.DRIVER_ACCEPTED].includes(ride.status)) return;
      updateRide(rideId, (r) => ({
        ...r,
        status: STATUS.COMPLETED,
        completed_at: nowIso(),
        payment_status: r.payment_status || PAYMENT_STATUS.UNPAID,
      }));
      toast("تم إنهاء الرحلة");
      renderRoute();
      return;
    }

    if (action === "driverCancel") {
      if (!rideId) return;
      const auth = getAuth();
      const rides = getRides();
      const ride = rides.find((r) => r.id === rideId);
      if (!ride) return;
      if (auth.role !== "driver" || ride.driver_id !== auth.userId) return;
      if ([STATUS.COMPLETED, STATUS.CANCELLED].includes(ride.status)) return;

      updateRide(rideId, (r) => ({ ...r, status: STATUS.CANCELLED, cancelled_at: nowIso() }));
      toast("تم إلغاء الرحلة");
      renderRoute();
      return;
    }
  });
}

function bindHashRouter() {
  window.addEventListener("hashchange", () => {
    renderRoute();
  });
}

function bindStorageSync() {
  window.addEventListener("storage", (e) => {
    // لو تم تعديل rides/drivers من تبويب آخر، نعيد العرض
    if (![STORAGE_KEYS.rides, STORAGE_KEYS.drivers].includes(e.key)) return;
    renderRoute();
  });
}

function updateRoutePreviewOnTyping() {
  // نضيف: لما المستخدم يكتب الانطلاق/الوجهة، نحدث المسار تجريبي بشكل لحظي (بدون حساب سعر)
  const pickup = document.getElementById("pickupText");
  const dropoff = document.getElementById("dropoffText");
  if (!pickup || !dropoff) return;

  // تجنب إضافة مستمعات مرات متعددة عند كل render
  if (pickup.dataset.boundNav === "1" && dropoff.dataset.boundNav === "1") return;
  pickup.dataset.boundNav = "1";
  dropoff.dataset.boundNav = "1";

  const update = () => {
    const pickupText = pickup.value.trim();
    const dropoffText = dropoff.value.trim();
    if (!pickupText || !dropoffText) return;
    const p = routePreview(pickupText, dropoffText);
    const path = document.getElementById("routePath");
    const fromMarker = document.getElementById("fromMarker");
    const toMarker = document.getElementById("toMarker");
    if (path) path.setAttribute("d", `M ${p.x1} ${p.y1} C ${p.cx1} ${p.cy1} ${p.cx1} ${p.cy1} ${p.x2} ${p.y2}`);
    if (fromMarker) {
      fromMarker.setAttribute("cx", String(p.x1));
      fromMarker.setAttribute("cy", String(p.y1));
    }
    if (toMarker) {
      toMarker.setAttribute("cx", String(p.x2));
      toMarker.setAttribute("cy", String(p.y2));
    }
  };

  pickup.addEventListener("input", update);
  dropoff.addEventListener("input", update);
}

function startAutoProgress() {
  // كل 2 ثانية نحاول دفع حالة الرحلات خطوة للأمام (لو ما اتخذت أفعال يدوياً).
  setInterval(() => {
    ensureActiveDriverAssignmentProgress();
  }, 2000);
}

function main() {
  seedIfNeeded();
  bindHashRouter();
  bindStorageSync();
  updateUserBadge();

  // render أولي
  renderRoute();
  bindViewEvents();
  startAutoProgress();

  // عند إعادة render قد لا توجد أحداث؛ بس delegation على document.body يغطي أزرار الرحلات.
  // موديل المسار التجريبي يتم ربطه عند عرض شاشة العميل فقط.

  // ربط زر nav: داخل الرأس
  document.querySelectorAll("[data-nav]").forEach((btn) => {
    btn.addEventListener("click", () => navigate(btn.getAttribute("data-nav")));
  });
}

document.addEventListener("DOMContentLoaded", main);

