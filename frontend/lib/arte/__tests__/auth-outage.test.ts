import { describe, expect, it } from "vitest";
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError, AuthUnknownError } from "@supabase/supabase-js";
import { authOutage } from "@/lib/arte/supabase-server";

// 2026-12-08: the database went down and every logged-in page sent users to the login form, as if logged out.
describe("authOutage", () => {
  it("is true when Auth could not answer", () => {
    expect(authOutage(new AuthRetryableFetchError("upstream down", 503))).toBe(true);
    expect(authOutage(new AuthRetryableFetchError("fetch failed", 0))).toBe(true);   // network down
    expect(authOutage(new AuthApiError("too many requests", 429, "over_request_rate_limit"))).toBe(true);
    expect(authOutage(new AuthUnknownError("bad gateway page", null))).toBe(true);   // non-JSON error body
  });
  it("is false when there is simply no valid session", () => {
    expect(authOutage(null)).toBe(false);
    expect(authOutage(new AuthSessionMissingError())).toBe(false);
    expect(authOutage(new AuthApiError("invalid JWT", 403, "bad_jwt"))).toBe(false);
  });
});
