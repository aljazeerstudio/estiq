"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

// The browser's way into the Hono API (/api/*). Errors carry the server's message and code.

export class ApiError extends Error {
  constructor(message, status, code) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body !== undefined ? { "content-type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    credentials: "same-origin",
    cache: "no-store",
  });
  const data = res.headers.get("content-type")?.includes("application/json") ? await res.json() : null;
  if (!res.ok) {
    const err = new ApiError(data?.error ?? `Request failed (${res.status})`, res.status, data?.code);
    // A session that ended, or a subscription that lapsed, sends the page where it belongs.
    if (typeof window !== "undefined") {
      const inOps = path.startsWith("/ops");
      if (res.status === 401 && !path.endsWith("/login")) {
        // Through the routes that clear the dead cookie, so sign-in doesn't bounce back.
        window.location.href = inOps ? "/ops/session-ended" : "/session-ended";
      } else if (res.status === 403 && data?.code === "password_change") {
        window.location.href = inOps ? "/ops/password" : "/change-password";
      } else if (res.status === 402 && data?.code === "subscription") {
        window.location.reload();
      }
    }
    throw err;
  }
  return data;
}

export const api = {
  get: (path) => request("GET", path),
  post: (path, body = {}) => request("POST", path, body),
  patch: (path, body = {}) => request("PATCH", path, body),
  del: (path) => request("DELETE", path),
};

/** Query string from an object, skipping empty values. */
export function qs(params) {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
  const str = s.toString();
  return str ? `?${str}` : "";
}

/** useQuery against GET path; the key is the path itself. */
export function useApi(path, options = {}) {
  return useQuery({ queryKey: [path], queryFn: () => api.get(path), enabled: path !== null, ...options });
}

/**
 * A mutation that refreshes every query whose path starts with one of `invalidate` afterwards.
 *   const save = useAction((body) => api.post("/leads", body), { invalidate: ["/leads", "/dashboard"] })
 */
export function useAction(fn, { invalidate = [], onSuccess, onError } = {}) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: async (data, vars) => {
      await client.invalidateQueries({
        predicate: (q) => typeof q.queryKey[0] === "string" && (invalidate.length === 0 || invalidate.some((p) => q.queryKey[0].startsWith(p))),
      });
      onSuccess?.(data, vars);
    },
    onError,
  });
}

/** Form fields as a plain object (checkboxes as booleans). */
export function formValues(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name || el.disabled) continue;
    if (el.type === "checkbox") out[el.name] = el.checked;
    else if (el.type === "radio") {
      if (el.checked) out[el.name] = el.value;
    } else out[el.name] = el.value;
  }
  return out;
}
