const API_BASE_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5140").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiError("Could not reach the API. Check that the ASP.NET backend is running.", 0);
  }

  if (!response.ok) {
    let message = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as {
        detail?: string;
        title?: string;
        error?: string;
        errors?: Record<string, string[]>;
      };
      message = body.detail ?? body.error ?? body.title ?? message;
      const validation = Object.values(body.errors ?? {}).flat();
      if (validation.length) message = validation.join(" ");
    } catch {
      // Some successful and error responses intentionally have no JSON body.
    }
    throw new ApiError(message, response.status);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export async function refreshPortalSnapshot(): Promise<void> {
  const snapshot = await apiRequest<unknown>("/api/portal/bootstrap");
  const { hydratePortalData } = await import("@/services/store");
  hydratePortalData(snapshot);
}

export async function downloadSubmission(id: string, fileName: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/submissions/${id}/download`, { credentials: "include" });
  } catch {
    throw new ApiError("Could not reach the API. Check that the ASP.NET backend is running.", 0);
  }
  if (!response.ok) throw new ApiError(`Download failed (${response.status}).`, response.status);
  const url = URL.createObjectURL(await response.blob());
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  URL.revokeObjectURL(url);
}
