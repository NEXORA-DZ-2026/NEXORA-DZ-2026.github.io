function assert(value: unknown, message = "Assertion failed"): asserts value { if (!value) throw new Error(message); }
function assertEquals(actual: unknown, expected: unknown): void { if (actual !== expected) throw new Error(`Expected ${String(expected)}, got ${String(actual)}`); }
import { mayUseVideoCapability, validateGenerateInput, type Principal } from "./v1.ts";
Deno.test("accepts bounded multilingual chat input", () => assert(validateGenerateInput({ capability:"chat.generate", messages:[{role:"user",content:"مرحبا"}] })));
Deno.test("rejects unknown capability and oversized chat", () => {
  assertEquals(validateGenerateInput({capability:"provider.generate",messages:[]}), false);
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"user",content:"x".repeat(32001)}]}), false);
});
Deno.test("rejects invalid roles, empty messages and excessive output", () => {
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"tool",content:"x"}]}), false);
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"user",content:""}]}), false);
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"user",content:"x"}],maxOutputTokens:9000}), false);
});
Deno.test("validates media options as bounded primitive values", () => {
  assert(validateGenerateInput({capability:"image.generate",prompt:"landscape",options:{width:1024,transparent:false}}));
  assertEquals(validateGenerateInput({capability:"image.generate",options:{nested:{bad:true}}}), false);
  assertEquals(validateGenerateInput({capability:"image.generate",options:{scale:NaN}}), false);
});
Deno.test("video generation is owner-only", () => {
  const user: Principal={userId:"user_12345678",roles:["user"]};
  const owner: Principal={userId:"owner_12345678",roles:["owner"]};
  assertEquals(mayUseVideoCapability(user,"video.generate"),false);
  assertEquals(mayUseVideoCapability(owner,"video.generate"),true);
  assertEquals(mayUseVideoCapability(user,"chat.generate"),true);
});
