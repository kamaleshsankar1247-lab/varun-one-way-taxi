// VARUN ONE WAY TAXI — navigation, trip selection, owner email and WhatsApp booking
"use strict";

const WHATSAPP_NUMBER = "919787235266";
const navbar = document.querySelector(".navbar");
const navMenu = document.getElementById("navMenu");
const menuToggle = document.getElementById("menuToggle");
const megaPanel = document.getElementById("megaPanel");
const dropdownTriggers = Array.from(document.querySelectorAll(".dropdown-trigger[data-menu]"));
let closeMenuTimer = null;
let selectedTrip = "One Way";

let deactivateTimer = null;
function cancelMenuClose() {
  if (closeMenuTimer) { window.clearTimeout(closeMenuTimer); closeMenuTimer = null; }
}
function closeMegaMenu() {
  cancelMenuClose();
  if (!megaPanel) return;
  megaPanel.classList.remove("open");
  megaPanel.setAttribute("aria-hidden", "true");
  dropdownTriggers.forEach((trigger) => trigger.setAttribute("aria-expanded", "false"));
  // Keep the content in place while the panel fades out, so it never vanishes abruptly.
  window.clearTimeout(deactivateTimer);
  deactivateTimer = window.setTimeout(() => {
    if (!megaPanel.classList.contains("open")) {
      megaPanel.querySelectorAll(".mega-content").forEach((panel) => panel.classList.remove("active"));
    }
  }, 650);
}
function openMegaMenu(menuName, shouldToggle = false) {
  if (!megaPanel) return;
  const targetPanel = megaPanel.querySelector(`[data-panel="${menuName}"]`);
  if (!targetPanel) return;
  const alreadyOpen = megaPanel.classList.contains("open") && targetPanel.classList.contains("active");
  if (alreadyOpen && shouldToggle) { closeMegaMenu(); return; }
  cancelMenuClose();
  window.clearTimeout(deactivateTimer);
  megaPanel.querySelectorAll(".mega-content").forEach((panel) => panel.classList.toggle("active", panel === targetPanel));
  megaPanel.classList.add("open");
  megaPanel.setAttribute("aria-hidden", "false");
  dropdownTriggers.forEach((trigger) => trigger.setAttribute("aria-expanded", String(trigger.dataset.menu === menuName)));
}
const canHover = () => window.matchMedia("(hover: hover) and (min-width: 761px)").matches;
function scheduleMenuClose() {
  cancelMenuClose();
  // Slightly generous delay so the dropdown never disappears the instant the pointer drifts.
  closeMenuTimer = window.setTimeout(() => {
    const overPanel = megaPanel && megaPanel.matches(":hover");
    const overTrigger = dropdownTriggers.some((trigger) => trigger.matches(":hover"));
    if (!overPanel && !overTrigger) closeMegaMenu();
  }, 380);
}

dropdownTriggers.forEach((trigger) => {
  trigger.addEventListener("click", (event) => {
    event.preventDefault(); event.stopPropagation();
    openMegaMenu(trigger.dataset.menu, !canHover());
  });
  trigger.addEventListener("mouseenter", () => { if (canHover()) openMegaMenu(trigger.dataset.menu, false); });
  trigger.addEventListener("mouseleave", () => { if (canHover()) scheduleMenuClose(); });
});
if (navbar && megaPanel) {
  megaPanel.addEventListener("mouseenter", cancelMenuClose);
  megaPanel.addEventListener("mouseleave", () => { if (canHover()) scheduleMenuClose(); });
  // Hovering any other navigation item eases the open dropdown away.
  navbar.querySelectorAll(".nav-link:not(.dropdown-trigger), .nav-cta, .brand, .city-nav-links > a").forEach((item) => {
    item.addEventListener("mouseenter", () => { if (canHover() && megaPanel.classList.contains("open")) scheduleMenuClose(); });
  });
}

// Keep the independent district Cabs dropdown from leaving the Book a Trip panel floating.
document.querySelectorAll(".city-nav-cabs").forEach((cabsMenu) => {
  cabsMenu.addEventListener("mouseenter", closeMegaMenu);
});
document.querySelectorAll(".city-nav-trip-toggle").forEach((tripToggle) => {
  tripToggle.addEventListener("mouseenter", () => {
    document.querySelectorAll(".city-nav-cabs").forEach((menu) => menu.classList.remove("is-open"));
  });
});
document.addEventListener("click", (event) => { if (megaPanel && !event.target.closest(".navbar")) closeMegaMenu(); });
document.addEventListener("keydown", (event) => { if (event.key === "Escape") closeMegaMenu(); });
navMenu?.querySelectorAll("a").forEach((link) => link.addEventListener("click", () => {
  closeMegaMenu(); navMenu.classList.remove("open"); menuToggle?.setAttribute("aria-expanded", "false");
}));
if (menuToggle && navMenu) menuToggle.addEventListener("click", () => {
  const opened = navMenu.classList.toggle("open");
  menuToggle.setAttribute("aria-expanded", String(opened));
  menuToggle.setAttribute("aria-label", opened ? "Close navigation menu" : "Open navigation menu");
  if (!opened) closeMegaMenu();
});

// City page Cabs dropdown: click/tap to expand, hover/focus also handled by CSS.
document.querySelectorAll(".city-nav-cabs-toggle, .city-nav-cabs > a").forEach((toggle) => {
  toggle.addEventListener("click", (event) => {
    event.preventDefault();
    const menu = toggle.closest(".city-nav-cabs");
    const opened = menu?.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", String(Boolean(opened)));
  });
});
document.addEventListener("click", (event) => {
  document.querySelectorAll(".city-nav-cabs.is-open").forEach((menu) => {
    if (!menu.contains(event.target)) {
      menu.classList.remove("is-open");
      (menu.querySelector(".city-nav-cabs-toggle") || menu.querySelector("a"))?.setAttribute("aria-expanded", "false");
    }
  });
});

const bookingForm = document.getElementById("bookingForm");
const formMessage = document.getElementById("formMessage");
const vehicleSelect = document.getElementById("vehicle");
const dateInput = document.getElementById("travelDate");
function setFormMessage(message, kind = "info") {
  if (!formMessage) return;
  formMessage.textContent = message;
  formMessage.dataset.kind = kind;
}
function fieldValue(id) { return document.getElementById(id)?.value?.trim() || ""; }
function updateTripType(type) {
  selectedTrip = type || "One Way";
  document.querySelectorAll(".trip-option").forEach((button) => {
    const active = button.dataset.trip === selectedTrip;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
}
function syncVehicleSelection() {
  const selected = vehicleSelect?.value || "Sedan";
  document.querySelectorAll(".cab-choice").forEach((button) => {
    const active = button.dataset.cab === selected;
    button.classList.toggle("selected", active);
    button.setAttribute("aria-pressed", String(active));
  });
}
document.querySelectorAll(".trip-option").forEach((button) => button.addEventListener("click", () => updateTripType(button.dataset.trip)));
const requestedTrip = new URLSearchParams(window.location.search).get("trip");
if (requestedTrip && ["One Way", "Round Trip", "Airport Taxi"].includes(requestedTrip)) {
  updateTripType(requestedTrip);
}
document.querySelectorAll(".cab-choice").forEach((button) => button.addEventListener("click", () => {
  if (vehicleSelect) vehicleSelect.value = button.dataset.cab || "Sedan";
  syncVehicleSelection();
}));
vehicleSelect?.addEventListener("change", syncVehicleSelection);
document.querySelectorAll("[data-select-vehicle]").forEach((link) => link.addEventListener("click", () => {
  if (vehicleSelect) vehicleSelect.value = link.dataset.selectVehicle || "Sedan";
  syncVehicleSelection();
}));
const returnInput = document.getElementById("returnDate");
const timeSelect = document.getElementById("pickupTime");
const phoneInput = document.getElementById("customerPhone");
const pad = (number) => String(number).padStart(2, "0");
function localToday() {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
// Keeps dates and time slots consistent: no past pickup, no return before pickup.
function syncDateTime() {
  if (!dateInput || !returnInput) return;
  const today = localToday();
  dateInput.min = today;
  returnInput.min = dateInput.value && dateInput.value > today ? dateInput.value : today;
  const roundTrip = selectedTrip === "Round Trip";
  const returnField = document.getElementById("returnField");
  if (returnField) returnField.hidden = !roundTrip;       // Return Date exists only for Round Trip
  returnInput.disabled = !roundTrip;
  returnInput.required = roundTrip;
  if (!roundTrip) returnInput.value = "";
  returnInput.setCustomValidity(roundTrip && returnInput.value && returnInput.value < returnInput.min
    ? "Return date cannot be earlier than the pickup date." : "");
  dateInput.setCustomValidity(dateInput.value && dateInput.value < today ? "Pickup date cannot be in the past." : "");
  if (timeSelect) {
    const now = new Date();
    const cutoff = dateInput.value === today ? now.getHours() * 60 + now.getMinutes() : -1;
    Array.from(timeSelect.options).forEach((option) => {
      if (option.value) option.disabled = Number(option.dataset.minutes) <= cutoff;
    });
    if (timeSelect.selectedOptions[0]?.disabled) timeSelect.value = "";
  }
}
function checkPhone() {
  if (!phoneInput) return;
  const compact = phoneInput.value.replace(/[\s()-]/g, "");
  const valid = /^(?:\+91|91|0)?[6-9]\d{9}$/.test(compact) || /^\+(?!91)\d{8,15}$/.test(compact);
  phoneInput.setCustomValidity(!compact || valid ? "" : "Enter a valid 10-digit mobile number, or an international number starting with +.");
}
dateInput?.addEventListener("change", () => {
  if (returnInput?.value && returnInput.value < dateInput.value) {
    returnInput.value = "";
    setFormMessage("Return date was cleared because it was before the new pickup date.", "info");
  }
  syncDateTime();
});
returnInput?.addEventListener("change", syncDateTime);
timeSelect?.addEventListener("focus", syncDateTime);
phoneInput?.addEventListener("input", checkPhone);
document.querySelectorAll(".trip-option").forEach((button) => button.addEventListener("click", syncDateTime));

// ---------- Booking: validate -> estimate -> email the owner -> open WhatsApp ----------
const BUSINESS_PHONE_DISPLAY = "97872 35266";
// EmailJS settings (see README-SETUP.txt). The Public Key is meant to be public; your private
// email address lives only inside the EmailJS template, never in this file.
const EMAILJS_CONFIG = { serviceId: "", templateId: "", publicKey: "" };
// Existing pricing rules: Sedan/Etios Rs 15 per km, SUV/Innova Crysta Rs 20 per km, 130 km minimum.
const RATE_PER_KM = { "Sedan": 15, "Etios": 15, "SUV": 20, "Innova Crysta": 20 };
const MIN_BILLABLE_KM = 130;

// Single-line values stop typed text from adding extra lines to the booking message.
function fieldLine(id) { return fieldValue(id).replace(/\s+/g, " "); }
function isRoundTrip() { return selectedTrip === "Round Trip"; }
function collectBookingDetails() {
  const details = {
    customerName: fieldLine("customerName"),
    pickup: fieldLine("pickup"),
    drop: fieldLine("drop"),
    pickupDate: fieldValue("travelDate"),
    returnDate: isRoundTrip() ? fieldValue("returnDate") : "",
    pickupTime: fieldValue("pickupTime"),
    customerPhone: fieldLine("customerPhone"),
    vehicle: vehicleSelect?.value || "Sedan",
    journeyType: isRoundTrip() ? "Round Trip" : "One Way",
    pickupPoint: window.VarunLocations?.get("pickup") || null,
    dropPoint: window.VarunLocations?.get("drop") || null
  };
  if (!details.customerName || !details.pickup || !details.drop || !details.pickupDate || !details.pickupTime || !details.customerPhone || (isRoundTrip() && !details.returnDate)) {
    setFormMessage(isRoundTrip() ? "Please complete all required fields, including return date and pickup time." : "Please complete all required booking fields, including pickup time.", "error");
    return null;
  }
  // While place search is working, ask the customer to tap a suggestion so the route is exact.
  if (window.VarunLocations?.providerHealthy()) {
    const missing = !details.pickupPoint ? "pickup" : !details.dropPoint ? "drop" : "";
    if (missing) {
      setFormMessage(`Please tap your ${missing} place from the list that appears while you type.`, "error");
      window.VarunLocations.focus(missing);
      return null;
    }
  }
  if (details.pickup.toLowerCase() === details.drop.toLowerCase()) {
    setFormMessage("Pickup and drop locations must be different.", "error");
    document.getElementById("drop")?.focus();
    return null;
  }
  return details;
}
function generateBookingId() {
  const rand = new Uint32Array(1);
  window.crypto.getRandomValues(rand);
  return String(100000 + (rand[0] % 900000)); // 6-digit ID, e.g. 696902
}
const fmtDate = (iso) => (iso ? iso.split("-").reverse().join("-") : "");
const fmtInr = (n) => Number(n).toLocaleString("en-IN");
function fmtDuration(minutes) {
  const total = Math.max(1, Math.round(minutes));
  const h = Math.floor(total / 60), m = total % 60;
  return h ? `${h} hr${m ? ` ${m} min` : ""}` : `${m} min`;
}
async function fetchJson(url, timeoutMs) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal, headers: { Accept: "application/json" } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally { window.clearTimeout(timer); }
}
async function geocodePlace(query) {
  const results = await fetchJson(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=in&viewbox=76.2,13.6,80.4,7.9&bounded=1&q=${encodeURIComponent(query)}`, 8000);
  if (!Array.isArray(results) || !results.length) throw new Error("place not found");
  return { lat: Number(results[0].lat), lon: Number(results[0].lon) };
}
// Real road distance and driving time from public OpenStreetMap services. Returns null when unavailable.
async function lookupRoute(pickup, drop) {
  try {
    const [from, to] = await Promise.all([geocodePlace(pickup), geocodePlace(drop)]);
    const data = await fetchJson(`https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`, 9000);
    const route = data?.routes?.[0];
    if (!route || !(route.distance > 0)) throw new Error("no route");
    { const km = Math.round(route.distance / 1000); return { km, minutes: realisticMinutes(km, route.duration / 60) }; }
  } catch (error) { return null; }
}
async function routeByCoords(a, b) {
  try {
    const data = await fetchJson(`https://router.project-osrm.org/route/v1/driving/${a.lon},${a.lat};${b.lon},${b.lat}?overview=false`, 9000);
    const route = data?.routes?.[0];
    if (!route || !(route.distance > 0)) return null;
    { const km = Math.round(route.distance / 1000); return { km, minutes: realisticMinutes(km, route.duration / 60) }; }
  } catch (error) { return null; }
}
const DRIVER_ALLOWANCE_PER_DAY = 400; // Driver Batta, included in the Total Trip Fare
// Practical travel time. Map services report near free-flow speeds, which is too short for taxis on Tamil Nadu roads
// (town traffic, ghat sections, junctions). Average taxi speed by trip length, never lower than 1.3x the map time.
function realisticMinutes(km, mapMinutes) {
  const speed = km <= 100 ? 45 : km <= 250 ? 48 : 55;
  const byDistance = (km / speed) * 60;
  const byMap = Number.isFinite(mapMinutes) ? mapMinutes * 1.3 : 0;
  return Math.max(10, Math.round(Math.max(byDistance, byMap) / 5) * 5);
}
function tripDays(d) {
  if (d.journeyType !== "Round Trip" || !d.returnDate) return 1;
  return Math.max(1, Math.round((Date.parse(d.returnDate) - Date.parse(d.pickupDate)) / 86400000) + 1);
}
async function estimateTrip(details) {
  // Selected places already carry exact coordinates; typed text falls back to a lookup.
  let route = details.pickupPoint && details.dropPoint ? await routeByCoords(details.pickupPoint, details.dropPoint) : null;
  if (!route) route = await lookupRoute(details.pickup, details.drop);
  if (!route) {
    const planned = Number((fieldValue("routeDistance").match(/^(\d{1,5})\s*km/i) || [])[1]);
    if (planned) route = { km: planned, minutes: realisticMinutes(planned, null) }; // planning distance from a district page
  }
  if (!route) return { km: null, minutes: null, fare: null };
  const rate = RATE_PER_KM[details.vehicle] || RATE_PER_KM.Sedan;
  const billableKm = Math.max(details.journeyType === "Round Trip" ? route.km * 2 : route.km, MIN_BILLABLE_KM);
  const days = tripDays(details), batta = DRIVER_ALLOWANCE_PER_DAY * days, baseFare = billableKm * rate;
  return { km: route.km, minutes: route.minutes, billableKm, baseFare, days, batta, fare: baseFare + batta };
}
const fmtDateSlash = (iso) => (iso ? iso.split("-").reverse().join("/") : "");
function fmtTime12(t) { const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(t || ""); return m ? `${m[1].padStart(2, "0")}:${m[2]} ${m[3].toUpperCase()}` : t; }
function fmtDurationLong(minutes) {
  const total = Math.max(1, Math.round(minutes)), h = Math.floor(total / 60), m = total % 60;
  return [h ? `${h} hour${h > 1 ? "s" : ""}` : "", m ? `${m} min${m > 1 ? "s" : ""}` : ""].filter(Boolean).join(" ");
}
// Clean WhatsApp message: bold is used only for the title and section headings.
const VEHICLE_CAPACITY = { "Sedan": 4, "Etios": 4, "SUV": 6, "Innova Crysta": 7 };
function buildBookingMessage(id, d, est) {
  const round = d.journeyType === "Round Trip";
  const rate = RATE_PER_KM[d.vehicle] || RATE_PER_KM.Sedan;
  const unavailable = "Will be confirmed by our team";
  const distance = est.km == null ? unavailable : round ? `${est.km * 2} KM (${est.km} KM each way)` : `${est.km} KM`;
  const duration = est.minutes == null ? unavailable : `${fmtDurationLong(est.minutes)}${round ? " each way" : ""} (approx.)`;
  const batta = est.days > 1 ? `₹${DRIVER_ALLOWANCE_PER_DAY} x ${est.days} days = ₹${fmtInr(est.batta)}` : `₹${DRIVER_ALLOWANCE_PER_DAY}`;
  const capacity = VEHICLE_CAPACITY[d.vehicle];
  const row = (label, value) => `${label}: ${value}`;
  const lines = [
    "🚖 *VARUN ONEWAY DROP TAXI*",
    "Taxi Booking Request",
    row("Booking ID", id), "",
    "*CUSTOMER DETAILS*",
    row("Customer Name", d.customerName),
    row("Contact Number", d.customerPhone), "",
    "*TRIP DETAILS*",
    row("Journey Type", d.journeyType),
    row("Pickup Location", d.pickup),
    row("Drop Location", d.drop),
    row("Travel Date", fmtDateSlash(d.pickupDate)),
    ...(round ? [row("Return Date", fmtDateSlash(d.returnDate))] : []),
    row("Pickup Time", fmtTime12(d.pickupTime)), "",
    "*VEHICLE*",
    row("Vehicle Type", d.vehicle),
    ...(capacity ? [row("Passenger Count", `Up to ${capacity} passengers`)] : []), "",
    "*FARE DETAILS*",
    row("Distance", distance),
    row("Travel Time", duration),
    ...(est.fare == null ? [] : [row(`Fare (${est.billableKm} KM x ₹${rate})`, `₹${fmtInr(est.baseFare)}`)]),
    row("Driver Batta", batta),
    row("Estimated Fare", est.fare == null ? unavailable : `₹${fmtInr(est.fare)} (includes Driver Batta)`),
    row("Extra per KM", `₹${rate}`), "",
    "Toll, permit, hill station and carrier charges are extra.", "",
    `Any questions? Call ${BUSINESS_PHONE_DISPLAY}`
  ];
  return lines.join("\n");
}
const stripBold = (text) => text.replace(/\*/g, "").replace(/\b_([A-Z]+)_\b/g, "$1");
// Sends the booking to the owner's private inbox through EmailJS. The recipient is set in the EmailJS template.
async function sendOwnerEmail(id, d, est, message) {
  const { serviceId, templateId, publicKey } = EMAILJS_CONFIG;
  if (!serviceId || !templateId || !publicKey) throw new Error("Email service is not configured (see README-SETUP.txt).");
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
      method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
      body: JSON.stringify({
        service_id: serviceId, template_id: templateId, user_id: publicKey,
        template_params: {
          subject: `New Taxi Booking Confirmed – ${id}`, booking_id: id, message: stripBold(message),
          pickup_map: d.pickupPoint ? `https://www.google.com/maps?q=${d.pickupPoint.lat},${d.pickupPoint.lon}` : "", drop_map: d.dropPoint ? `https://www.google.com/maps?q=${d.dropPoint.lat},${d.dropPoint.lon}` : "",
          customer_name: d.customerName, customer_phone: d.customerPhone, pickup: d.pickup, drop: d.drop,
          vehicle: d.vehicle, journey_type: d.journeyType, travel_date: fmtDate(d.pickupDate),
          return_date: fmtDate(d.returnDate), pickup_time: d.pickupTime,
          distance_km: est.km == null ? "Unavailable" : String(est.km), total_fare: est.fare == null ? "To be confirmed" : `Rs ${fmtInr(est.fare)}`
        }
      })
    });
    if (!response.ok) throw new Error(`Email service responded ${response.status}`);
  } finally { window.clearTimeout(timer); }
}
// Duplicate protection: the same booking details never trigger a second owner email in this browser session.
const SENT_KEY = "varunBookingSent";
let memorySent = null;
function readSent() {
  try { return JSON.parse(window.sessionStorage.getItem(SENT_KEY) || "null") || memorySent; } catch (error) { return memorySent; }
}
function writeSent(record) {
  memorySent = record;
  try { window.sessionStorage.setItem(SENT_KEY, JSON.stringify(record)); } catch (error) { /* storage unavailable */ }
}
if (bookingForm) {
  const params = new URLSearchParams(window.location.search);
  [["pickup"], ["drop"]].forEach(([key]) => {
    const input = document.getElementById(key);
    const value = params.get(key);
    if (input && value) { input.value = value.slice(0, 150); window.VarunLocations?.resolveText(key); }
  });
  const routeDistance = params.get("distance");
  const routeDistanceInput = document.getElementById("routeDistance");
  if (routeDistance && /^\d{1,5}$/.test(routeDistance) && routeDistanceInput) routeDistanceInput.value = `${routeDistance} km (planning estimate)`;
  const vehicleParam = params.get("vehicle");
  if (vehicleParam && vehicleSelect && ["Sedan", "Etios", "SUV", "Innova Crysta"].includes(vehicleParam)) vehicleSelect.value = vehicleParam;
  syncVehicleSelection();
  syncDateTime();

  // Pressing Enter in a field behaves like the button instead of reloading the page.
  bookingForm.addEventListener("submit", (event) => {
    event.preventDefault();
    document.getElementById("whatsappBookingButton")?.click();
  });

  const bookingButton = document.getElementById("whatsappBookingButton");
  const buttonHtml = bookingButton ? bookingButton.innerHTML : "";
  let submitting = false;
  function setBusy(label) {
    submitting = Boolean(label);
    if (!bookingButton) return;
    bookingButton.disabled = submitting;
    if (submitting) bookingButton.lastChild.textContent = label; else bookingButton.innerHTML = buttonHtml;
  }
  function showWhatsAppLink(url) {
    formMessage?.querySelectorAll(".wa-open-link").forEach((old) => old.remove());
    const link = document.createElement("a");
    link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer"; link.className = "wa-open-link";
    link.textContent = "Open WhatsApp";
    formMessage?.appendChild(document.createTextNode(" "));
    formMessage?.appendChild(link);
  }

  // Flow: validate -> estimate -> (optional) owner email -> open WhatsApp with the full message.
  // WhatsApp ALWAYS opens, even when the optional email step is not configured or fails.
  // The customer must press Send in WhatsApp; the website cannot know whether they did, so it never says "sent".
  const isMobileDevice = () => /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || "");
  const emailConfigured = () => Boolean(EMAILJS_CONFIG.serviceId && EMAILJS_CONFIG.templateId && EMAILJS_CONFIG.publicKey);
  bookingButton?.addEventListener("click", async (event) => {
    event.preventDefault();
    if (submitting) return;
    syncDateTime();
    checkPhone();
    if (!bookingForm.reportValidity()) return;
    if (document.getElementById("hpWebsite")?.value) return; // bot trap
    const details = collectBookingDetails();
    if (!details) return;
    // Desktop: open the tab now, inside the click, so the browser's popup blocker allows it. Phones navigate afterwards.
    let tab = null;
    if (!isMobileDevice()) { try { tab = window.open("about:blank", "_blank"); } catch (e) { tab = null; } }
    setBusy("Preparing your estimate…");
    setFormMessage("Calculating distance and fare…", "info");
    try {
      const signature = JSON.stringify(details);
      let sent = readSent();
      if (!sent || sent.signature !== signature) {
        const estimate = await estimateTrip(details);
        const id = generateBookingId();
        const message = buildBookingMessage(id, details, estimate);
        let emailed = false;
        if (emailConfigured()) {
          try { await sendOwnerEmail(id, details, estimate, message); emailed = true; }
          catch (error) { console.error("Owner email failed (WhatsApp will still open):", error); }
        }
        sent = { signature, id, message, emailed };
        writeSent(sent);
      }
      const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(sent.message)}`;
      setFormMessage(`Booking ID ${sent.id}. WhatsApp is opening with your booking details. Press Send there to confirm your booking.`, "info");
      showWhatsAppLink(url); // always available as a one-tap fallback
      if (tab && !tab.closed) { try { tab.opener = null; } catch (e) { /* ignore */ } tab.location.href = url; }
      else if (isMobileDevice()) { window.location.href = url; }
    } catch (error) {
      console.error("Booking preparation failed:", error);
      if (tab && !tab.closed) tab.close();
      setFormMessage(`We could not prepare your booking right now. Please tap Get Estimation to try again, or call us on ${BUSINESS_PHONE_DISPLAY}.`, "error");
    } finally { setBusy(""); }
  });
}

const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();
const revealItems = document.querySelectorAll(".section, .booking-card, .service-card, .car-card, .city-route-heading, .route-table-wrap");
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) { entry.target.classList.add("is-visible"); observer.unobserve(entry.target); }
    });
  }, { threshold: 0.08 });
  revealItems.forEach((item) => { item.classList.add("reveal-on-scroll"); revealObserver.observe(item); });
} else revealItems.forEach((item) => item.classList.add("is-visible"));


// Pointer tilt for premium 3D hover (desktop pointers only; respects reduced motion).
(function () {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduce || !window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  function tilt(el, target, max) {
    el.addEventListener("pointermove", (event) => {
      const r = el.getBoundingClientRect();
      const x = (event.clientX - r.left) / r.width - 0.5;
      const y = (event.clientY - r.top) / r.height - 0.5;
      target.style.setProperty("--ry", (x * max * 2).toFixed(2) + "deg");
      target.style.setProperty("--rx", (-y * max * 2).toFixed(2) + "deg");
    });
    el.addEventListener("pointerleave", () => { target.style.setProperty("--rx", "0deg"); target.style.setProperty("--ry", "0deg"); });
  }
  document.querySelectorAll("[data-tilt]").forEach((card) => tilt(card, card, 4));
  document.querySelectorAll("[data-tilt-map]").forEach((card) => tilt(card, card.querySelector(".tn-map-stage") || card, 4));
  document.querySelectorAll(".mega-image").forEach((box) => tilt(box, box, 6));
})();

// Homepage Cabs dropdown: hovering a district shows that district's photo, never a vehicle.
(function () {
  const box = document.querySelector('.mega-content[data-panel="cities"] .mega-image');
  const preview = box && box.querySelector(".mega-district-img");
  if (!box || !preview) return;
  const label = document.createElement("span");
  label.className = "mega-district-label";
  box.insertBefore(label, preview);
  const links = Array.from(document.querySelectorAll('.mega-content[data-panel="cities"] .cities-25 a[data-img]'));
  let token = 0;
  const preloaded = new Set();
  function tryLoad(sources, name, current) {
    if (!sources.length || current !== token) return; // placeholder with the district name stays visible
    const probe = new Image();
    probe.onload = () => {
      if (current !== token) return;
      preview.alt = name; preview.src = sources[0]; preview.classList.add("loaded");
    };
    probe.onerror = () => tryLoad(sources.slice(1), name, current);
    probe.src = sources[0];
  }
  function show(link) {
    const name = link.textContent.trim();
    token += 1;
    preview.classList.remove("loaded");      // never keep the previous district's photo
    label.textContent = name;
    box.classList.add("show-district");      // hides the vehicle photo immediately
    tryLoad([link.dataset.img].filter(Boolean), name, token);
  }
  links.forEach((link) => {
    link.addEventListener("mouseenter", () => { if (canHover()) show(link); });
    link.addEventListener("focus", () => show(link));
  });
  // Warm the cache the first time the Cabs menu is opened so previews appear instantly.
  const cabsTrigger = document.querySelector('.dropdown-trigger[data-menu="cities"]');
  const warm = () => links.forEach((link) => {
    if (preloaded.has(link.dataset.img)) return;
    preloaded.add(link.dataset.img);
    const probe = new Image(); probe.decoding = "async"; probe.src = link.dataset.img;
  });
  cabsTrigger?.addEventListener("mouseenter", warm, { once: true });
  cabsTrigger?.addEventListener("click", warm, { once: true });
  // Back to the default card once the dropdown has closed.
  if (megaPanel) new MutationObserver(() => {
    if (!megaPanel.classList.contains("open")) window.setTimeout(() => {
      if (!megaPanel.classList.contains("open")) { token += 1; box.classList.remove("show-district"); preview.classList.remove("loaded"); }
    }, 700);
  }).observe(megaPanel, { attributes: true, attributeFilter: ["class"] });
})();

// Tamil Nadu map: highlight the matching marker and chip together.
(function () {
  const pins = document.querySelectorAll(".tn-pin[data-city]");
  const chips = document.querySelectorAll(".tn-chip[data-city]");
  if (!pins.length) return;
  function setActive(city, on) {
    pins.forEach((p) => p.classList.toggle("is-active", on && p.dataset.city === city));
    chips.forEach((c) => c.classList.toggle("is-active", on && c.dataset.city === city));
  }
  [...pins, ...chips].forEach((el) => {
    el.addEventListener("mouseenter", () => setActive(el.dataset.city, true));
    el.addEventListener("mouseleave", () => setActive(el.dataset.city, false));
    el.addEventListener("focus", () => setActive(el.dataset.city, true));
    el.addEventListener("blur", () => setActive(el.dataset.city, false));
  });
})();
