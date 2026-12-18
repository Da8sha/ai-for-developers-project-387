
import "@typespec/http";

using Http;

@service(#{ title: "Meeting Booking API" })
@server("http://localhost:3000", "Development server")
namespace MeetingBooking;

// ==========================================
// ENUMS
// ==========================================

enum BookingStatus {
  confirmed: "confirmed",
  cancelled: "cancelled"
}

enum EventTypeStatus {
  active: "active",
  inactive: "inactive"
}

// ==========================================
// COMMON MODELS
// ==========================================

model Attendee {
  name: string;
  email: string;
}

model ErrorResponse {
  code: string;
  message: string;
}

model TimeSlot {
  /** Start time in ISO 8601 format */
  startAt: string;
  /** End time in ISO 8601 format */
  endAt: string;
}

// ==========================================
// EVENT TYPES
// ==========================================

model EventType {
  id: string;
  ownerId: string;
  title: string;
  description?: string;
  slug: string;
  durationMinutes: int32;
  status: EventTypeStatus;
  createdAt: string;
  updatedAt: string;
}

model CreateEventTypeRequest {
  @minLength(1)
  title: string;

  description?: string;

  @minLength(1)
  slug: string;

  @minValue(5)
  @maxValue(480)
  durationMinutes: int32;
}

model UpdateEventTypeRequest {
  title?: string;
  description?: string;
  durationMinutes?: int32;
  status?: EventTypeStatus;
}

// ==========================================
// BOOKING MODELS
// ==========================================

model Booking {
  id: string;
  eventTypeId: string;
  ownerId: string;
  attendee: Attendee;
  startAt: string;
  endAt: string;
  timezone: string;
  status: BookingStatus;
  createdAt: string;
}

model CreateBookingRequest {
  eventTypeSlug: string;
  attendee: Attendee;

  /** Selected start time in ISO 8601 format */
  startAt: string;

  /** IANA timezone, e.g. Europe/Moscow */
  timezone: string;
}

model BookingListResponse {
  items: Booking[];
  total: int32;
}

model HealthStatus {
  status: "ok";
}

// ==========================================
// PUBLIC API
// ==========================================

@route("/public/event-types")
namespace PublicEventTypes {

  /** Get public catalog: only active event types */
  @get
  op list(): EventType[];

  /** Get public event type information by slug */
  @get
  @route("/{slug}")
  op getBySlug(
    @path slug: string
  ):
    | EventType
    | {
        @statusCode _: 404;
        @body error: ErrorResponse;
      };

  /**
   * Get available time slots.
   * Окно записи: [now, anchor + 14 календарных дней), anchor = ближайший 18:00 в Europe/Moscow
   * (сегодня 18:00 если now < сегодня 18:00, иначе завтра 18:00). Рабочие часы 09:00-18:00 пн-пт
   * в Europe/Moscow, шаг 15 мин единый, длительность = EventType.durationMinutes, from/to клипаются к окну.
   * Занятые/пересекающиеся по ownerId слоты исключаются, гостю слоты показываются в его timezone.
   */
  @get
  @route("/{slug}/availability")
  op getAvailability(
    @path slug: string,
    @query from: string,
    @query to: string,
    @query timezone: string
  ):
    | TimeSlot[]
    | {
        @statusCode _: 400;
        @body error: ErrorResponse;
      }
    | {
        @statusCode _: 404;
        @body error: ErrorResponse;
      };
}

// ==========================================
// BOOKING API
// ==========================================

@route("/public/bookings")
namespace PublicBookings {

  /**
   * Create a booking without guest registration.
   * Проверка пересечения по ownerId в момент подтверждения: кто первый подтвердил — тот забронировал.
   * Слот должен быть из Availability (окно, сетка 15 мин, 09-18 MSK), иначе 400; пересечение — 409.
   */
  @post
  op create(
    @body request: CreateBookingRequest
  ):
    | {
        @statusCode _: 201;
        @body booking: Booking;
      }
    | {
        /** Некорректные данные: нет полей, невалидные startAt/timezone, слот не из Availability */
        @statusCode _: 400;
        @body error: ErrorResponse;
      }
    | {
        /** Неизвестный eventTypeSlug */
        @statusCode _: 404;
        @body error: ErrorResponse;
      }
    | {
        /** Конфликт времени: пересекается с существующим бронированием владельца */
        @statusCode _: 409;
        @body error: ErrorResponse;
      };
}

// ==========================================
// OWNER API: EVENT TYPES
// ==========================================

@route("/owner/event-types")
namespace OwnerEventTypes {

  /** Get owner's event types */
  @get
  op list(
    @header("Authorization") authorization: string
  ): EventType[];

  /** Create a new event type */
  @post
  op create(
    @header("Authorization") authorization: string,
    @body request: CreateEventTypeRequest
  ): {
    @statusCode _: 201;
    @body eventType: EventType;
  };

  /** Get event type details */
  @get
  @route("/{eventTypeId}")
  op get(
    @header("Authorization") authorization: string,
    @path eventTypeId: string
  ): EventType;

  /** Update event type */
  @patch
  @route("/{eventTypeId}")
  op update(
    @header("Authorization") authorization: string,
    @path eventTypeId: string,
    @body request: UpdateEventTypeRequest
  ): EventType;

  /** Delete event type */
  @delete
  @route("/{eventTypeId}")
  op delete(
    @header("Authorization") authorization: string,
    @path eventTypeId: string
  ): {
    @statusCode _: 204;
  };
}

// ==========================================
// OWNER API: BOOKINGS
// ==========================================

@route("/owner/bookings")
namespace OwnerBookings {

  /** Get owner's bookings */
  @get
  op list(
    @header("Authorization") authorization: string,
    @query status?: BookingStatus,
    @query from?: string,
    @query to?: string,
    @query page?: int32,
    @query pageSize?: int32
  ): BookingListResponse;

  /** Get booking details */
  @get
  @route("/{bookingId}")
  op get(
    @header("Authorization") authorization: string,
    @path bookingId: string
  ): Booking;

  /** Cancel booking */
  @delete
  @route("/{bookingId}")
  op cancel(
    @header("Authorization") authorization: string,
    @path bookingId: string
  ): Booking;
}

// ==========================================
// HEALTH API
// ==========================================

@route("/health")
namespace Health {
  /** Liveness check: the API server is up */
  @get
  op get(): HealthStatus;
}
