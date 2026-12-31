import {
  authorizeCapability,
  CAPABILITIES,
  isCapability,
  OWNER_ID,
  sanitizeMetadata,
} from "./policy.ts";

Deno.test("all runtime capabilities are recognized", () => {
  for (const capability of CAPABILITIES) {
    if (!isCapability(capability)) throw new Error(`Capability rejected: ${capability}`);
  }
});

Deno.test("unknown capabilities are rejected", () => {
  if (isCapability("video.render.admin")) throw new Error("Unknown capability accepted");
  if (isCapability(null)) throw new Error("Null capability accepted");
});

Deno.test("video generation is owner-only", () => {
  if (!authorizeCapability(OWNER_ID, "video.generate")) throw new Error("Owner was denied");
  if (authorizeCapability("00000000-0000-0000-0000-000000000001", "video.generate")) {
    throw new Error("Non-owner was allowed to generate video");
  }
});

Deno.test("non-video capabilities are not blocked by owner policy", () => {
  if (!authorizeCapability("00000000-0000-0000-0000-000000000001", "image.generate")) {
    throw new Error("Ordinary image generation was blocked");
  }
});

Deno.test("metadata must be a small plain object", () => {
  if (!sanitizeMetadata({ prompt: "test" })) throw new Error("Valid metadata rejected");
  if (sanitizeMetadata(["not", "an", "object"])) throw new Error("Array accepted");
  if (sanitizeMetadata({ payload: "x".repeat(5_000) })) throw new Error("Oversized metadata accepted");
});
