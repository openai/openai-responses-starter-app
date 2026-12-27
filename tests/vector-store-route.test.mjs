import assert from "node:assert/strict";
import { test } from "node:test";
import OpenAI from "openai";

process.env.OPENAI_API_KEY = "test-key";
const { GET } = await import("../app/api/vector_stores/retrieve_store/route.ts");

const request = (query = "") =>
  new Request("http://localhost/api/vector_stores/retrieve_store" + query);

test("rejects missing and whitespace-only IDs before calling OpenAI", async (t) => {
  const retrieve = t.mock.method(OpenAI.VectorStores.prototype, "retrieve", async () => {
    throw new Error("Unexpected SDK request");
  });
  for (const query of ["", "?vector_store_id=%20%20"]) {
    assert.equal((await GET(request(query))).status, 400);
  }
  assert.equal(retrieve.mock.callCount(), 0);
});

test("returns 404 when the upstream vector store is not found", async (t) => {
  t.mock.method(OpenAI.VectorStores.prototype, "retrieve", async () => {
    throw new OpenAI.NotFoundError(404, undefined, "Not found", {});
  });
  assert.equal((await GET(request("?vector_store_id=vs_missing"))).status, 404);
});

test("retrieves a valid store with its trimmed ID", async (t) => {
  const store = { id: "vs_test", name: "Test store" };
  t.mock.method(OpenAI.VectorStores.prototype, "retrieve", async (id) => {
    assert.equal(id, "vs_test");
    return store;
  });
  const response = await GET(request("?vector_store_id=%20vs_test%20"));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), store);
});

test("preserves the generic 500 response for other upstream failures", async (t) => {
  t.mock.method(OpenAI.VectorStores.prototype, "retrieve", async () => {
    throw new Error("Unexpected upstream error");
  });
  t.mock.method(console, "error", () => {});
  assert.equal((await GET(request("?vector_store_id=vs_test"))).status, 500);
});
