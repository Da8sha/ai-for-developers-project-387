// Re-export canonical types from generated SDK (single source of truth = tsp/main.tsp).
// Do not edit manually — change tsp/main.tsp and run `npm run generate`.
export type {
  Attendee,
  Booking,
  BookingListResponse,
  BookingStatus,
  CreateBookingRequest,
  CreateEventTypeRequest,
  ErrorResponse,
  EventType,
  EventTypeStatus,
  HealthStatus,
  TimeSlot,
  UpdateEventTypeRequest,
} from "./sdk/types.gen";
