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


Deno.test("rejects unknown fields instead of accepting mass-assigned properties", () => {
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"user",content:"hi"}],userId:"attacker"}), false);
  assertEquals(validateGenerateInput({capability:"image.generate",prompt:"draw",runtimeUrl:"https://attacker.invalid"}), false);
});

Deno.test("requires capability-specific media inputs", () => {
  assertEquals(validateGenerateInput({capability:"image.generate"}), false);
  assertEquals(validateGenerateInput({capability:"video.generate",prompt:"  "}), false);
  assertEquals(validateGenerateInput({capability:"image.edit",prompt:"edit this"}), false);
  assertEquals(validateGenerateInput({capability:"voice.transcribe",prompt:"transcribe"}), false);
  assert(validateGenerateInput({capability:"voice.transcribe",sourceObjectId:"object_12345678"}));
  assert(validateGenerateInput({capability:"image.edit",prompt:"remove background",sourceObjectId:"object_12345678"}));
});

Deno.test("bounds media option count, key names and string values", () => {
  assertEquals(validateGenerateInput({capability:"image.generate",prompt:"draw",options:{"bad key":true}}), false);
  assertEquals(validateGenerateInput({capability:"image.generate",prompt:"draw",options:{note:"x".repeat(257)}}), false);
  const options=Object.fromEntries(Array.from({length:33},(_,i)=>["option"+i,i]));
  assertEquals(validateGenerateInput({capability:"image.generate",prompt:"draw",options}), false);
});

Deno.test("rejects whitespace-only chat content and unexpected message fields", () => {
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"user",content:"   "}]}), false);
  assertEquals(validateGenerateInput({capability:"chat.generate",messages:[{role:"user",content:"hello",userId:"other"}]}), false);
});
