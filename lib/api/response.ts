import { NextResponse } from "next/server";
import type { ParseJsonObjectBodyResult } from "@/types/common-types";

function serializeSafe(data: unknown): unknown {
  if (data === null || data === undefined) return data;
  if (typeof data === "bigint") return Number(data);
  if (data instanceof Date) return data.toISOString();
  if (Array.isArray(data)) return data.map(serializeSafe);
  if (typeof data === "object") {
    const record = data as Record<string, unknown>;
    if (
      typeof record.toNumber === "function" ||
      ("d" in record && "s" in record && "e" in record)
    ) {
      return Number(String(data));
    }
    const res: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(record)) {
      res[key] = serializeSafe(val);
    }
    return res;
  }
  return data;
}

/**
 * Standardized API success response
 */
export function apiSuccess<T>(data: T, status = 200, headers?: HeadersInit) {
  return NextResponse.json(
    {
      success: true,
      data: serializeSafe(data),
    },
    {
      status,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods":
          "GET, POST, PUT, DELETE, OPTIONS, PATCH",
        "Access-Control-Allow-Headers":
          "Content-Type, Authorization, X-Requested-With, Accept",
        ...headers,
      },
    },
  );
}

/**
 * Standardized API error response
 */
export function apiError(message: string, status = 400, headers?: HeadersInit) {
  return NextResponse.json(
    {
      success: false,
      error: message,
    },
    {
      status,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods":
          "GET, POST, PUT, DELETE, OPTIONS, PATCH",
        "Access-Control-Allow-Headers":
          "Content-Type, Authorization, X-Requested-With, Accept",
        ...headers,
      },
    },
  );
}

/**
 * Standardized API paginated response
 */
export function apiPaginated<T>(
  data: T[],
  total: number,
  limit: number,
  offset: number,
  status = 200,
) {
  return NextResponse.json(
    {
      success: true,
      data: serializeSafe(data),
      meta: {
        total,
        limit,
        offset,
      },
    },
    {
      status,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods":
          "GET, POST, PUT, DELETE, OPTIONS, PATCH",
        "Access-Control-Allow-Headers":
          "Content-Type, Authorization, X-Requested-With, Accept",
      },
    },
  );
}

/**
 * Helper for handling OPTIONS requests (CORS preflight)
 */
export function handleCorsPreflight() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS, PATCH",
      "Access-Control-Allow-Headers":
        "Content-Type, Authorization, X-Requested-With, Accept",
      "Access-Control-Max-Age": "86400",
    },
  });
}

/**
 * Safely parse a JSON request body as a non-array plain object, returning a 400 apiError otherwise.
 */
export async function parseJsonObjectBody(
  request: Request,
): Promise<ParseJsonObjectBodyResult> {
  try {
    const parsed = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return { ok: false, response: apiError("Invalid request body", 400) };
    }
    return { ok: true, data: parsed as Record<string, unknown> };
  } catch {
    return { ok: false, response: apiError("Invalid JSON body", 400) };
  }
}
