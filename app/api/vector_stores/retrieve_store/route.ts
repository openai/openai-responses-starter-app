import OpenAI from "openai";

const openai = new OpenAI();

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const vectorStoreId = searchParams.get("vector_store_id")?.trim();
  if (!vectorStoreId) {
    return new Response("Missing vector store ID", { status: 400 });
  }
  try {
    const vectorStore = await openai.vectorStores.retrieve(
      vectorStoreId
    );
    return new Response(JSON.stringify(vectorStore), { status: 200 });
  } catch (error) {
    if (error instanceof OpenAI.NotFoundError) {
      return new Response("Vector store not found", { status: 404 });
    }
    console.error("Error fetching vector store:", error);
    return new Response("Error fetching vector store", { status: 500 });
  }
}
