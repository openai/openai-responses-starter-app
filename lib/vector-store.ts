export async function retrieveVectorStore(
  storeId: string
): Promise<{ id: string; name: string } | null> {
  const id = storeId.trim();
  if (!id) return null;

  const params = new URLSearchParams({ vector_store_id: id });
  const response = await fetch(`/api/vector_stores/retrieve_store?${params}`);
  if (response.status === 404) {
    throw new Error("Vector store not found");
  }
  if (!response.ok) {
    throw new Error("Unable to retrieve vector store");
  }

  const store: unknown = await response.json();
  if (
    !store ||
    typeof store !== "object" ||
    !("id" in store) ||
    typeof store.id !== "string" ||
    !store.id ||
    !("name" in store) ||
    typeof store.name !== "string"
  ) {
    throw new Error("Unable to retrieve vector store");
  }
  return { ...store, id: store.id, name: store.name };
}
