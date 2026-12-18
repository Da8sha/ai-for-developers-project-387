import { createClient, createConfig } from "./sdk/client";
import * as sdk from "./sdk/sdk.gen";
import type {
  Booking,
  CreateBookingRequest,
  EventType,
  HealthStatus,
  TimeSlot,
} from "./types";

export class ApiError extends Error {
  readonly status: number;
  readonly code?: string;
  constructor(
    status: number,
    message: string,
    code?: string,
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export const REQUEST_TIMEOUT_MS = 2000;

// Таймаут реализуется гонкой в unwrap(): AbortSignal в RequestInit SDK
// ломается в jsdom-окружении (сигнал чужого realm отклоняется RequestInit).

function toApiError(error: unknown, response?: Response): ApiError {
  const status = response?.status ?? 0;
  const body = error as { message?: string; code?: string } | undefined;
  const message =
    body?.message ??
    (status === 0
      ? "API недоступно. Попробуйте позже."
      : `Ошибка API (${status})`);
  return new ApiError(status, message, body?.code);
}

async function unwrap<T>(
  fn: () => Promise<{ data?: T; error?: unknown; response?: Response }>,
  opts?: { allowEmpty?: boolean },
): Promise<T> {
  let result: Awaited<ReturnType<typeof fn>>;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    result = await Promise.race([
      fn(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(new Error(`Request timeout after ${REQUEST_TIMEOUT_MS}ms`)),
          REQUEST_TIMEOUT_MS,
        );
      }),
    ]);
  } catch (cause) {
    console.warn("API request failed", cause);
    throw new ApiError(0, "API недоступно. Попробуйте позже.", undefined, {
      cause,
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
  if (
    result.error ||
    !result.response?.ok ||
    (!opts?.allowEmpty && result.data === undefined)
  ) {
    if (!result.response && result.error) {
      // SDK гасит сетевую ошибку в поле error — сохраняем её как cause.
      console.warn("API request failed", result.error);
      throw new ApiError(0, "API недоступно. Попробуйте позже.", undefined, {
        cause: result.error,
      });
    }
    throw toApiError(result.error, result.response);
  }
  return result.data as T;
}

const OWNER_TOKEN_KEY = "owner_token";
const OWNER_TOKEN_VALUE = "mock-owner";
const ownerHeaders: { Authorization: string } = {
  Authorization: `Bearer ${OWNER_TOKEN_VALUE}`,
};
let ownerMemory = false;

export function isOwner(): boolean {
  try {
    if (
      typeof localStorage !== "undefined" &&
      localStorage.getItem(OWNER_TOKEN_KEY) === OWNER_TOKEN_VALUE
    )
      return true;
  } catch {
    // ignore
  }
  return ownerMemory;
}

export function setOwner(value: boolean): void {
  ownerMemory = value;
  try {
    if (typeof localStorage !== "undefined") {
      if (value) localStorage.setItem(OWNER_TOKEN_KEY, OWNER_TOKEN_VALUE);
      else localStorage.removeItem(OWNER_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

function assertOwner(): void {
  if (!isOwner()) throw new Error("Unauthorized: только владелец");
}

// SDK client via /api proxy. No local fallback: any API failure throws ApiError.
const sdkBaseUrl =
  typeof window !== "undefined" && window.location?.origin
    ? `${window.location.origin}/api`
    : "/api";
const sdkClient = createClient(createConfig({ baseUrl: sdkBaseUrl }));

// Public

export async function fetchHealth(): Promise<HealthStatus> {
  return unwrap<HealthStatus>(() => sdk.healthGet({ client: sdkClient }));
}

export async function fetchEventTypes(): Promise<EventType[]> {
  return unwrap<EventType[]>(() =>
    sdk.publicEventTypesList({ client: sdkClient }),
  );
}

export async function fetchOwnerEventTypes(): Promise<EventType[]> {
  assertOwner();
  return unwrap<EventType[]>(() =>
    sdk.ownerEventTypesList({ client: sdkClient, headers: ownerHeaders }),
  );
}

export async function createOwnerEventType(input: {
  title: string;
  description?: string;
  slug: string;
  durationMinutes: number;
}): Promise<EventType> {
  assertOwner();
  return unwrap<EventType>(() =>
    sdk.ownerEventTypesCreate({
      client: sdkClient,
      headers: ownerHeaders,
      body: input,
    }),
  );
}

export async function updateOwnerEventType(
  id: string,
  patch: {
    title?: string;
    description?: string;
    slug?: string;
    durationMinutes?: number;
  },
): Promise<EventType> {
  assertOwner();
  return unwrap<EventType>(() =>
    sdk.ownerEventTypesUpdate({
      client: sdkClient,
      headers: ownerHeaders,
      path: { eventTypeId: id },
      body: patch,
    }),
  );
}

export async function deleteOwnerEventType(id: string): Promise<void> {
  assertOwner();
  await unwrap<void>(
    () =>
      sdk.ownerEventTypesDelete({
        client: sdkClient,
        headers: ownerHeaders,
        path: { eventTypeId: id },
      }),
    { allowEmpty: true },
  );
}

export async function fetchOwnerBookings(): Promise<Booking[]> {
  assertOwner();
  const data = await unwrap<{ items: Booking[]; total: number }>(() =>
    sdk.ownerBookingsList({ client: sdkClient, headers: ownerHeaders }),
  );
  return data.items ?? (data as unknown as Booking[]);
}

export async function cancelOwnerBooking(id: string): Promise<Booking> {
  assertOwner();
  return unwrap<Booking>(() =>
    sdk.ownerBookingsCancel({
      client: sdkClient,
      headers: ownerHeaders,
      path: { bookingId: id },
    }),
  );
}

export async function fetchAvailability(
  slug: string,
  from: string,
  to: string,
  timezone: string,
): Promise<TimeSlot[]> {
  return unwrap<TimeSlot[]>(() =>
    sdk.publicEventTypesGetAvailability({
      client: sdkClient,
      path: { slug },
      query: { from, to, timezone },
    }),
  );
}

export async function createBooking(
  req: CreateBookingRequest,
): Promise<Booking> {
  return unwrap<Booking>(() =>
    sdk.publicBookingsCreate({ client: sdkClient, body: req }),
  );
}
