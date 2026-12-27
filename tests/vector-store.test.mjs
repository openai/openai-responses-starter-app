import assert from "node:assert/strict";
import { test } from "node:test";
import { retrieveVectorStore } from "../lib/vector-store.ts";

test("trims and encodes the ID and returns the retrieved store", async (t) => {
  const store = { id: "vs_test", name: "Test store", extra: "retained" };
  const fetchMock = t.mock.method(globalThis, "fetch", async (url) => {
    assert.equal(url, "/api/vector_stores/retrieve_store?vector_store_id=vs_test%26x");
    return Response.json(store);
  });
  assert.deepEqual(await retrieveVectorStore("  vs_test&x  "), store);
  assert.equal(fetchMock.mock.callCount(), 1);
});

test("does not fetch an empty ID", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch");
  assert.equal(await retrieveVectorStore("  "), null);
  assert.equal(fetchMock.mock.callCount(), 0);
});

test("handles a plain-text not-found response", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    new Response("Vector store not found", { status: 404 })
  );
  await assert.rejects(retrieveVectorStore("vs_missing"), /Vector store not found/);
});

test("handles a plain-text server error without parsing it as JSON", async (t) => {
  t.mock.method(globalThis, "fetch", async () =>
    new Response("Error fetching vector store", { status: 500 })
  );
  await assert.rejects(retrieveVectorStore("vs_test"), /Unable to retrieve vector store/);
});

test("rejects malformed successful responses", async (t) => {
  for (const response of [null, {}, { id: "", name: "Test" }, { id: "vs_test" }]) {
    t.mock.method(globalThis, "fetch", async () => Response.json(response));
    await assert.rejects(retrieveVectorStore("vs_test"), /Unable to retrieve vector store/);
    t.mock.restoreAll();
  }
});

test("propagates a network failure for the UI to handle", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Network offline");
  });
  await assert.rejects(retrieveVectorStore("vs_test"), /Network offline/);
});
