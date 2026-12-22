import "./style.css";
import {
  ApiError,
  fetchAvailability,
  fetchEventTypes,
  fetchHealth,
  createBooking,
  isOwner,
  setOwner,
  fetchOwnerEventTypes,
  createOwnerEventType,
  updateOwnerEventType,
  deleteOwnerEventType,
  fetchOwnerBookings,
  cancelOwnerBooking,
} from "./api";
import { slugify } from "./mockData";
import type { EventType, TimeSlot } from "./types";

const el = {
  eventTypes: document.getElementById("event-types") as HTMLDivElement,
  availabilitySection: document.getElementById(
    "availability-section",
  ) as HTMLElement,
  availabilityMeta: document.getElementById(
    "availability-meta",
  ) as HTMLParagraphElement,
  timeSlots: document.getElementById("time-slots") as HTMLDivElement,
  slotsPagination: document.getElementById(
    "slots-pagination",
  ) as HTMLDivElement | null,
  slotsFirst: document.getElementById(
    "slots-first",
  ) as HTMLButtonElement | null,
  slotsNearest: document.getElementById(
    "slots-nearest",
  ) as HTMLButtonElement | null,
  slotsPrev: document.getElementById("slots-prev") as HTMLButtonElement | null,
  slotsNext: document.getElementById("slots-next") as HTMLButtonElement | null,
  slotsLast: document.getElementById("slots-last") as HTMLButtonElement | null,
  backToSlots: document.getElementById(
    "back-to-slots",
  ) as HTMLButtonElement | null,
  bookingSection: document.getElementById("booking-section") as HTMLElement,
  form: document.getElementById("booking-form") as HTMLFormElement,
  name: document.getElementById("name") as HTMLInputElement,
  email: document.getElementById("email") as HTMLInputElement,
  startAt: document.getElementById("startAt") as HTMLInputElement,
  timezone: document.getElementById("timezone") as HTMLSelectElement,
  formError: document.getElementById("form-error") as HTMLParagraphElement,
  bookingResult: document.getElementById("booking-result") as HTMLDivElement,
  ownerCta: document.getElementById("owner-cta") as HTMLButtonElement | null,
  ctaBook: document.getElementById("cta-book") as HTMLAnchorElement | null,
  toast: document.getElementById("toast") as HTMLDivElement | null,
  conflictBanner: document.getElementById(
    "conflict-banner",
  ) as HTMLDivElement | null,
  conflictClose: document.getElementById(
    "conflict-close",
  ) as HTMLButtonElement | null,
  eventTypesSection: document.getElementById(
    "event-types-section",
  ) as HTMLElement | null,
  ownerSection: document.getElementById("owner-section") as HTMLElement | null,
  ownerForm: document.getElementById("owner-form") as HTMLFormElement | null,
  ownerEditId: document.getElementById(
    "owner-edit-id",
  ) as HTMLInputElement | null,
  ownerTitle: document.getElementById("owner-title") as HTMLInputElement | null,
  ownerSlug: document.getElementById("owner-slug") as HTMLInputElement | null,
  ownerDescription: document.getElementById(
    "owner-description",
  ) as HTMLTextAreaElement | null,
  ownerDuration: document.getElementById(
    "owner-duration",
  ) as HTMLInputElement | null,
  ownerSubmit: document.getElementById(
    "owner-submit",
  ) as HTMLButtonElement | null,
  ownerCancel: document.getElementById(
    "owner-cancel",
  ) as HTMLButtonElement | null,
  ownerFormError: document.getElementById(
    "owner-form-error",
  ) as HTMLParagraphElement | null,
  ownerFormSuccess: document.getElementById(
    "owner-form-success",
  ) as HTMLParagraphElement | null,
  ownerList: document.getElementById("owner-list") as HTMLDivElement | null,
  ownerBookingsList: document.getElementById(
    "owner-bookings-list",
  ) as HTMLDivElement | null,
  healthStatus: document.getElementById("health-status") as HTMLElement | null,
};

let selectedEventType: EventType | null = null;
let selectedSlot: TimeSlot | null = null;
let slugManuallyEdited = false;
const PAGE_SIZE = 24;
let allSlots: TimeSlot[] = [];
let currentPage = 0;
let selectedSlotPage = 0;

function getTotalPages(): number {
  return Math.max(1, Math.ceil(allSlots.length / PAGE_SIZE));
}

function formatSlot(slot: TimeSlot, timeZone?: string): string {
  const tz =
    timeZone ??
    el.timezone.value ??
    Intl.DateTimeFormat().resolvedOptions().timeZone;
  const start = new Date(slot.startAt);
  const end = new Date(slot.endAt);
  const date = start.toLocaleDateString("ru-RU", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    timeZone: tz,
  });
  const time = `${start.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: tz })} — ${end.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: tz })}`;
  return `${date}, ${time}`;
}

function mk<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function tagSpan(text: string, inactive = false): HTMLSpanElement {
  return mk("span", text, inactive ? "tag inactive" : "tag");
}

function setErrorText(container: HTMLElement, message: string): void {
  container.textContent = "";
  container.appendChild(mk("p", message, "error"));
}

function setMutedText(container: HTMLElement, message: string): void {
  container.textContent = "";
  container.appendChild(mk("p", message, "muted"));
}

function renderEventTypes(types: EventType[]): void {
  el.eventTypes.textContent = "";
  for (const et of types) {
    const card = document.createElement("article");
    card.className = "card event-card";
    card.dataset.slug = et.slug;
    card.appendChild(mk("h3", et.title));
    card.appendChild(mk("p", et.description ?? ""));
    const meta = mk("div", undefined, "meta");
    meta.appendChild(tagSpan(`${et.durationMinutes} мин`));
    meta.appendChild(tagSpan(et.status, et.status === "inactive"));
    meta.appendChild(tagSpan(et.slug));
    card.appendChild(meta);
    card.addEventListener("click", () => selectEventType(et, card));
    el.eventTypes.appendChild(card);
  }
}

async function selectEventType(
  et: EventType,
  card: HTMLElement,
): Promise<void> {
  selectedEventType = et;
  selectedSlot = null;

  for (const c of el.eventTypes.querySelectorAll(".event-card")) {
    c.classList.remove("selected");
  }
  card.classList.add("selected");

  el.availabilitySection.classList.remove("hidden");
  el.bookingSection.classList.add("hidden");
  el.bookingResult.classList.add("hidden");
  el.bookingResult.textContent = "";
  allSlots = [];
  currentPage = 0;
  selectedSlotPage = 0;
  el.slotsPagination?.classList.add("hidden");
  updatePaginationControls();
  setMutedText(el.timeSlots, "Загрузка слотов...");
  el.availabilityMeta.textContent = `${et.title} · ${et.durationMinutes} мин · таймзона: ${el.timezone.value}`;

  try {
    const now = new Date();
    const from = now.toISOString();
    const to = new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString();
    const slots = await fetchAvailability(et.slug, from, to, el.timezone.value);
    allSlots = slots;
    currentPage = 0;
    selectedSlotPage = 0;
    renderSlots();
  } catch (e) {
    allSlots = [];
    currentPage = 0;
    selectedSlotPage = 0;
    el.slotsPagination?.classList.add("hidden");
    updatePaginationControls();
    setErrorText(el.timeSlots, (e as Error).message);
  }
}

function updatePaginationControls(): void {
  const pages = getTotalPages();
  const atStart = currentPage <= 0;
  const atEnd = currentPage >= pages - 1;
  if (el.slotsFirst) el.slotsFirst.disabled = atStart;
  if (el.slotsNearest) el.slotsNearest.disabled = atStart;
  if (el.slotsPrev) el.slotsPrev.disabled = atStart;
  if (el.slotsNext) el.slotsNext.disabled = atEnd;
  if (el.slotsLast) el.slotsLast.disabled = atEnd;
}

function renderSlots(): void {
  el.timeSlots.textContent = "";
  if (allSlots.length === 0) {
    setMutedText(el.timeSlots, "Нет доступных слотов на ближайшую неделю");
    el.slotsPagination?.classList.add("hidden");
    updatePaginationControls();
    return;
  }
  el.slotsPagination?.classList.remove("hidden");
  const pages = getTotalPages();
  if (currentPage > pages - 1) currentPage = pages - 1;
  if (currentPage < 0) currentPage = 0;
  const start = currentPage * PAGE_SIZE;
  const toShow = allSlots.slice(start, start + PAGE_SIZE);
  for (const slot of toShow) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "slot";
    btn.textContent = formatSlot(slot);
    if (selectedSlot && slot.startAt === selectedSlot.startAt)
      btn.classList.add("selected");
    btn.addEventListener("click", () => selectSlot(slot, btn));
    el.timeSlots.appendChild(btn);
  }
  updatePaginationControls();
}

function goToSlotPage(page: number): void {
  const nextPage = Math.min(Math.max(page, 0), getTotalPages() - 1);
  if (nextPage === currentPage) {
    updatePaginationControls();
    return;
  }
  currentPage = nextPage;
  renderSlots();
}

function selectSlot(slot: TimeSlot, btn: HTMLElement): void {
  el.conflictBanner?.classList.add("hidden");
  selectedSlot = slot;
  selectedSlotPage = currentPage;
  for (const b of el.timeSlots.querySelectorAll(".slot")) {
    b.classList.remove("selected");
  }
  btn.classList.add("selected");
  el.startAt.value = new Date(slot.startAt).toLocaleString("ru-RU", {
    timeZone: el.timezone.value,
  });
  el.startAt.dataset.iso = slot.startAt;
  el.bookingSection.classList.remove("hidden");
  el.availabilitySection.classList.add("hidden");
  el.bookingSection.scrollIntoView({ behavior: "smooth", block: "start" });
}

el.backToSlots?.addEventListener("click", () => {
  const selectedIndex = selectedSlot
    ? allSlots.findIndex((slot) => slot.startAt === selectedSlot?.startAt)
    : -1;
  const pages = getTotalPages();
  const targetPage =
    selectedIndex >= 0
      ? Math.floor(selectedIndex / PAGE_SIZE)
      : Math.min(Math.max(selectedSlotPage, 0), pages - 1);
  if (targetPage !== currentPage) {
    currentPage = targetPage;
    renderSlots();
  }
  el.bookingSection.classList.add("hidden");
  el.availabilitySection.classList.remove("hidden");
  el.availabilitySection.scrollIntoView({ behavior: "smooth", block: "start" });
  // selectedSlot / startAt / name / email намеренно не сбрасываем
});

el.form.addEventListener("submit", async (e) => {
  e.preventDefault();
  el.formError.classList.add("hidden");
  el.formError.textContent = "";

  if (!selectedEventType || !selectedSlot) {
    el.formError.textContent = "Выберите тип встречи и слот";
    el.formError.classList.remove("hidden");
    return;
  }

  const name = el.name.value.trim();
  const email = el.email.value.trim();
  if (!name || !email) {
    el.formError.textContent = "Заполните имя и email";
    el.formError.classList.remove("hidden");
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    el.formError.textContent = "Некорректный email";
    el.formError.classList.remove("hidden");
    return;
  }

  const btn = el.form.querySelector<HTMLButtonElement>("button[type=submit]");
  if (btn) btn.disabled = true;

  try {
    const booking = await createBooking({
      eventTypeSlug: selectedEventType.slug,
      attendee: { name, email },
      startAt: selectedSlot.startAt,
      timezone: el.timezone.value,
    });

    el.bookingResult.classList.remove("hidden");
    el.bookingResult.textContent = "";
    const labeled = (label: string, value: string): HTMLParagraphElement => {
      const p = document.createElement("p");
      const strong = mk("strong", label);
      p.append(strong, document.createTextNode(` ${value}`));
      return p;
    };
    // Технический объект бронирования — только в диагностику, не в UI (§5.2).
    console.info("Booking created", booking);
    const statusLabels: Record<string, string> = {
      confirmed: "Подтверждено",
      cancelled: "Отменено",
    };
    const start = new Date(booking.startAt);
    const end = new Date(booking.endAt);
    const dateText = start.toLocaleDateString("ru-RU", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: booking.timezone,
    });
    const timeText = `${start.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: booking.timezone })} — ${end.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit", timeZone: booking.timezone })}`;
    el.bookingResult.appendChild(
      mk("h3", "✓ Бронирование подтверждено", "success"),
    );
    el.bookingResult.appendChild(labeled("Гость:", booking.attendee.name));
    el.bookingResult.appendChild(labeled("Встреча:", selectedEventType.title));
    el.bookingResult.appendChild(labeled("Дата:", dateText));
    el.bookingResult.appendChild(labeled("Время:", timeText));
    el.bookingResult.appendChild(
      labeled("Статус:", statusLabels[booking.status] ?? booking.status),
    );
    el.bookingResult.scrollIntoView({ behavior: "smooth" });
    // refresh availability to hide booked slot
    if (selectedEventType) {
      const now = new Date();
      const slots = await fetchAvailability(
        selectedEventType.slug,
        now.toISOString(),
        new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString(),
        el.timezone.value,
      );
      allSlots = slots;
      currentPage = 0;
      renderSlots();
    }
  } catch (err) {
    const status = err instanceof ApiError ? err.status : 0;
    if (status === 409) {
      el.conflictBanner?.classList.remove("hidden");
      selectedSlot = null;
      el.startAt.value = "";
      delete el.startAt.dataset.iso;
      for (const b of el.timeSlots.querySelectorAll(".slot")) {
        b.classList.remove("selected");
      }
      el.bookingSection.classList.add("hidden");
      el.availabilitySection.classList.remove("hidden");
      el.availabilitySection.scrollIntoView({ behavior: "smooth" });
      if (selectedEventType) {
        try {
          const now = new Date();
          allSlots = await fetchAvailability(
            selectedEventType.slug,
            now.toISOString(),
            new Date(now.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString(),
            el.timezone.value,
          );
          currentPage = 0;
          selectedSlotPage = 0;
          renderSlots();
        } catch {
          allSlots = [];
          currentPage = 0;
          selectedSlotPage = 0;
          el.slotsPagination?.classList.add("hidden");
          updatePaginationControls();
          setErrorText(el.timeSlots, "API недоступно. Попробуйте позже.");
        }
      }
    } else if (status === 400) {
      el.formError.textContent = `Некорректные данные: ${(err as Error).message}`;
      el.formError.classList.remove("hidden");
    } else {
      el.formError.textContent =
        status === 0
          ? "API недоступно. Попробуйте позже."
          : (err as Error).message;
      el.formError.classList.remove("hidden");
    }
  } finally {
    if (btn) btn.disabled = false;
  }
});

function showToast(message?: string): void {
  if (!el.toast) return;
  if (message) el.toast.textContent = message;
  el.toast.classList.remove("hidden");
  window.setTimeout(() => el.toast?.classList.add("hidden"), 3000);
}

// --- Owner CRUD ---

function updateOwnerCta(): void {
  if (!el.ownerCta) return;
  el.ownerCta.textContent = isOwner() ? "Выйти из владельца" : "Я — владелец";
}

function setOwnerSectionVisible(visible: boolean): void {
  if (!el.ownerSection) return;
  if (visible) el.ownerSection.classList.remove("hidden");
  else el.ownerSection.classList.add("hidden");
}

async function refreshPublicTypes(): Promise<void> {
  try {
    const types = await fetchEventTypes();
    renderEventTypes(types);
  } catch (e) {
    setErrorText(el.eventTypes, `Ошибка загрузки: ${(e as Error).message}`);
  }
}

async function refreshOwnerList(): Promise<void> {
  if (!el.ownerList) return;
  if (!isOwner()) {
    el.ownerList.textContent = "";
    return;
  }
  try {
    const types = await fetchOwnerEventTypes();
    el.ownerList.textContent = "";
    if (types.length === 0) {
      setMutedText(el.ownerList, "Типов пока нет");
      return;
    }
    for (const et of types) {
      const card = document.createElement("article");
      card.className = "card owner-card";
      card.appendChild(mk("h3", et.title));
      card.appendChild(mk("p", et.description ?? "", "muted"));
      const meta = mk("div", undefined, "meta");
      meta.appendChild(tagSpan(`${et.durationMinutes} мин`));
      meta.appendChild(tagSpan(et.slug));
      meta.appendChild(tagSpan(et.id));
      meta.appendChild(tagSpan(et.status, et.status === "inactive"));
      card.appendChild(meta);
      const actions = mk("div", undefined, "owner-actions");
      const editBtn = mk("button", "Редактировать", "btn");
      editBtn.type = "button";
      editBtn.dataset.edit = et.id;
      editBtn.addEventListener("click", () => startEdit(et));
      const deleteBtn = mk("button", "Удалить", "btn btn-secondary");
      deleteBtn.type = "button";
      deleteBtn.dataset.delete = et.id;
      deleteBtn.addEventListener("click", () => handleDelete(et.id));
      actions.append(editBtn, deleteBtn);
      card.appendChild(actions);
      el.ownerList.appendChild(card);
    }
  } catch (e) {
    setErrorText(el.ownerList, (e as Error).message);
  }
}

async function refreshOwnerBookings(): Promise<void> {
  if (!el.ownerBookingsList) return;
  if (!isOwner()) {
    el.ownerBookingsList.textContent = "";
    return;
  }
  try {
    const bookings = await fetchOwnerBookings();
    el.ownerBookingsList.textContent = "";
    if (bookings.length === 0) {
      setMutedText(el.ownerBookingsList, "Бронирований пока нет");
      return;
    }
    for (const b of bookings) {
      const card = document.createElement("article");
      card.className = "card owner-card";
      const when = formatSlot(
        { startAt: b.startAt, endAt: b.endAt },
        "Europe/Moscow",
      );
      card.appendChild(mk("h3", `${b.attendee.name} (${b.attendee.email})`));
      card.appendChild(
        mk("p", `${when} · ${b.timezone} · ${b.status}`, "muted"),
      );
      const meta = mk("div", undefined, "meta");
      meta.appendChild(tagSpan(b.eventTypeId));
      meta.appendChild(tagSpan(b.id));
      card.appendChild(meta);
      let cancelBtn: HTMLButtonElement | null = null;
      if (b.status === "confirmed") {
        cancelBtn = mk("button", "Отменить", "btn btn-secondary");
        cancelBtn.type = "button";
        cancelBtn.dataset.cancel = b.id;
        card.appendChild(cancelBtn);
      } else {
        card.appendChild(tagSpan("отменено", true));
      }
      cancelBtn?.addEventListener("click", async () => {
        if (!confirm("Отменить бронирование?")) return;
        try {
          await cancelOwnerBooking(b.id);
          await refreshOwnerBookings();
          showToast("Бронирование отменено");
        } catch (err) {
          alert((err as Error).message);
        }
      });
      el.ownerBookingsList.appendChild(card);
    }
  } catch (e) {
    setErrorText(el.ownerBookingsList!, (e as Error).message);
  }
}

function startEdit(et: EventType): void {
  if (
    !el.ownerEditId ||
    !el.ownerTitle ||
    !el.ownerSlug ||
    !el.ownerDescription ||
    !el.ownerDuration ||
    !el.ownerSubmit ||
    !el.ownerCancel
  )
    return;
  el.ownerEditId.value = et.id;
  el.ownerTitle.value = et.title;
  el.ownerSlug.value = et.slug;
  el.ownerDescription.value = et.description ?? "";
  el.ownerDuration.value = String(et.durationMinutes);
  el.ownerSubmit.textContent = "Сохранить";
  el.ownerCancel.classList.remove("hidden");
  slugManuallyEdited = true;
  el.ownerSection?.scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetOwnerForm(): void {
  if (!el.ownerForm || !el.ownerEditId || !el.ownerSubmit || !el.ownerCancel)
    return;
  el.ownerForm.reset();
  el.ownerEditId.value = "";
  el.ownerSubmit.textContent = "Создать";
  el.ownerCancel.classList.add("hidden");
  slugManuallyEdited = false;
  if (el.ownerFormError) {
    el.ownerFormError.classList.add("hidden");
    el.ownerFormError.textContent = "";
  }
  if (el.ownerFormSuccess) {
    el.ownerFormSuccess.classList.add("hidden");
    el.ownerFormSuccess.textContent = "";
  }
}

async function handleDelete(id: string): Promise<void> {
  if (!confirm("Удалить тип события?")) return;
  try {
    await deleteOwnerEventType(id);
    await Promise.all([refreshOwnerList(), refreshPublicTypes()]);
    showToast("Тип удалён");
  } catch (e) {
    alert((e as Error).message);
  }
}

function initOwnerForm(): void {
  if (!el.ownerForm || !el.ownerTitle || !el.ownerSlug) return;

  el.ownerTitle.addEventListener("input", () => {
    if (!el.ownerTitle || !el.ownerSlug) return;
    if (!slugManuallyEdited) {
      el.ownerSlug.value = slugify(el.ownerTitle.value);
    }
  });

  el.ownerSlug.addEventListener("input", () => {
    slugManuallyEdited = true;
  });

  el.ownerCancel?.addEventListener("click", () => resetOwnerForm());

  el.ownerForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (
      !el.ownerTitle ||
      !el.ownerSlug ||
      !el.ownerDuration ||
      !el.ownerFormError ||
      !el.ownerFormSuccess ||
      !el.ownerEditId
    )
      return;
    el.ownerFormError.classList.add("hidden");
    el.ownerFormSuccess.classList.add("hidden");

    const title = el.ownerTitle.value.trim();
    const slug = el.ownerSlug.value.trim().toLowerCase();
    const description = el.ownerDescription?.value.trim() || undefined;
    const durationMinutes = Number(el.ownerDuration.value);

    try {
      let successText = "";
      if (el.ownerEditId.value) {
        await updateOwnerEventType(el.ownerEditId.value, {
          title,
          slug,
          description,
          durationMinutes,
        });
        successText = "Сохранено";
      } else {
        await createOwnerEventType({
          title,
          slug,
          description,
          durationMinutes,
        });
        successText = "Создано";
      }
      resetOwnerForm();
      el.ownerFormSuccess.textContent = successText;
      el.ownerFormSuccess.classList.remove("hidden");
      await Promise.all([refreshOwnerList(), refreshPublicTypes()]);
    } catch (err) {
      el.ownerFormError.textContent = (err as Error).message;
      el.ownerFormError.classList.remove("hidden");
    }
  });
}

el.conflictClose?.addEventListener("click", () => {
  el.conflictBanner?.classList.add("hidden");
});

function initHeroActions(): void {
  el.ctaBook?.addEventListener("click", (e) => {
    e.preventDefault();
    el.eventTypesSection?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  });

  el.ownerCta?.addEventListener("click", async () => {
    const nowOwner = isOwner();
    if (nowOwner) {
      setOwner(false);
      setOwnerSectionVisible(false);
      updateOwnerCta();
      showToast("Выход из режима владельца");
      return;
    }
    setOwner(true);
    updateOwnerCta();
    setOwnerSectionVisible(true);
    await Promise.all([refreshOwnerList(), refreshOwnerBookings()]);
    el.ownerSection?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  el.slotsFirst?.addEventListener("click", () => goToSlotPage(0));
  el.slotsNearest?.addEventListener("click", () => {
    const wasFirstPage = currentPage === 0;
    goToSlotPage(0);
    // кнопка на первой странице станет disabled — не теряем фокус клавиатуры
    if (!wasFirstPage)
      el.timeSlots.querySelector<HTMLElement>(".slot")?.focus();
  });
  el.slotsPrev?.addEventListener("click", () => goToSlotPage(currentPage - 1));
  el.slotsNext?.addEventListener("click", () => goToSlotPage(currentPage + 1));
  el.slotsLast?.addEventListener("click", () =>
    goToSlotPage(getTotalPages() - 1),
  );

  el.timezone.addEventListener("change", async () => {
    if (selectedEventType) {
      const card = document.querySelector<HTMLElement>(
        `.event-card[data-slug="${selectedEventType.slug}"]`,
      );
      if (card) await selectEventType(selectedEventType, card);
    }
  });
}

async function initHealth(): Promise<void> {
  const box = el.healthStatus;
  if (!box) return;
  const text = box.querySelector(".health-text");
  try {
    const health = await fetchHealth();
    box.classList.remove("health-unknown", "health-down");
    box.classList.add("health-ok");
    if (text) text.textContent = `API: ${health.status}`;
  } catch {
    box.classList.remove("health-unknown", "health-ok");
    box.classList.add("health-down");
    if (text) text.textContent = "API недоступно";
  }
}

async function init(): Promise<void> {
  void initHealth();
  initHeroActions();
  initOwnerForm();
  updateOwnerCta();
  if (isOwner()) {
    setOwnerSectionVisible(true);
    await Promise.all([refreshOwnerList(), refreshOwnerBookings()]);
  }
  const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const optionExists = Array.from(el.timezone.options).some(
    (o) => o.value === detected,
  );
  el.timezone.value = optionExists ? detected : "Europe/Moscow";

  await refreshPublicTypes();
}

init();
