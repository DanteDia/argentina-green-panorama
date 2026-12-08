"use client";
// (app)/error.tsx cannot catch what its own layout throws (requireUser during an outage): this one can.
export { default } from "./(app)/error";
