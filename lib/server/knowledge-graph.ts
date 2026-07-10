import { Document, VectorStoreIndex, Settings } from "llamaindex";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";
import OpenAI from "openai";
import { getOpenAIApiKey } from "@/lib/server/client-os";
import { KGNode, KGEdge } from "@/lib/client/knowledge-graph-store";

// Zod schema for Entity Extraction
const EntityExtractionSchema = z.object({
  entities: z.array(z.object({
    name: z.string(),
    type: z.string(),
    description: z.string()
  })),
  relations: z.array(z.object({
    source: z.string(),
    target: z.string(),
    relation: z.string()
  }))
});

export async function processKnowledgeGraphWorkflow(
  question: string,
  chunksText: string[],
  documentsText: string[]
): Promise<{ nodes: KGNode[]; edges: KGEdge[] }> {
  // 1. Build a local index from the retrieved chunks (or pass them directly to LLM)
  // LlamaIndex usage for vector store index (in-memory for this query scope)
  const documents = chunksText.map((text, i) => new Document({ text, id_: `chunk-${i}` }));
  const index = await VectorStoreIndex.fromDocuments(documents);
  const retriever = index.asRetriever({ similarityTopK: 3 });
  const retrievedNodes = await retriever.retrieve(question);
  
  const relevantText = retrievedNodes.map(n => (n.node as any).text || "").join("\n\n");

  // 2. Extract Entities using OpenAI structured outputs (via our schema)
  let apiKey = await getOpenAIApiKey();
  if (!apiKey) {
    apiKey = process.env.OPENAI_API_KEY || "";
  }
  const openai = new OpenAI({ apiKey });
  const response = await openai.chat.completions.create({
    model: "gpt-5.5",
    messages: [
      {
        role: "system",
        content: "You are an entity extraction expert. Extract key entities and relationships from the provided text."
      },
      {
        role: "user",
        content: `Extract entities and relationships from the following text based on the user's query: "${question}"\n\nText:\n${relevantText}`
      }
    ],
    response_format: {
      type: "json_schema",
      json_schema: {
        name: "entity_extraction",
        schema: {
          type: "object",
          properties: {
            entities: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  name: { type: "string" },
                  type: { type: "string" },
                  description: { type: "string" }
                },
                required: ["name", "type", "description"]
              }
            },
            relations: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  source: { type: "string" },
                  target: { type: "string" },
                  relation: { type: "string" }
                },
                required: ["source", "target", "relation"]
              }
            }
          },
          required: ["entities", "relations"],
          additionalProperties: false
        }
      }
    },
    temperature: 0
  });

  const extractionResult = JSON.parse(response.choices[0].message.content || "{}");
  
  const entities = extractionResult.entities || [];
  const relations = extractionResult.relations || [];

  // 3. Build Graph
  const nodes: KGNode[] = [];
  const edges: KGEdge[] = [];

  // Add Query Node
  const queryNodeId = uuidv4();
  nodes.push({
    id: queryNodeId,
    label: "Query",
    type: "query",
    content: question,
    x: 0, y: 15, z: 0
  });

  // Add Document Nodes
  const docNodes = documentsText.map((doc, i) => {
    const id = uuidv4();
    nodes.push({
      id,
      label: `Doc ${i + 1}`,
      type: "document",
      content: doc.substring(0, 100) + "...",
      x: -20 + (i * 10), y: 10, z: -10
    });
    return id;
  });

  // Add Chunk Nodes
  const chunkNodes = retrievedNodes.map((n, i) => {
    const id = uuidv4();
    nodes.push({
      id,
      label: `Chunk ${i + 1}`,
      type: "chunk",
      content: ((n.node as any).text || "").substring(0, 100) + "...",
      x: -15 + (i * 10), y: 0, z: -5
    });
    // Edge from Query to Chunk
    edges.push({
      id: uuidv4(),
      source: queryNodeId,
      target: id,
      label: "retrieves"
    });
    // Edge from Chunk to a Doc (dummy connection for visual)
    if (docNodes.length > 0) {
      edges.push({
        id: uuidv4(),
        source: docNodes[i % docNodes.length],
        target: id,
        label: "contains"
      });
    }
    return id;
  });

  // Add Entity Nodes
  const entityIdMap: Record<string, string> = {};
  entities.forEach((ent: any, i: number) => {
    const id = uuidv4();
    entityIdMap[ent.name] = id;
    nodes.push({
      id,
      label: ent.name,
      type: "entity",
      content: `${ent.type}: ${ent.description}`,
      x: -20 + (Math.random() * 40), y: -10 + (Math.random() * -10), z: -10 + (Math.random() * 20)
    });
    
    // Connect chunks to entities
    if (chunkNodes.length > 0) {
      edges.push({
        id: uuidv4(),
        source: chunkNodes[i % chunkNodes.length],
        target: id,
        label: "extracts"
      });
    }
  });

  // Add Relations between entities
  relations.forEach((rel: any) => {
    const sourceId = entityIdMap[rel.source];
    const targetId = entityIdMap[rel.target];
    if (sourceId && targetId) {
      edges.push({
        id: uuidv4(),
        source: sourceId,
        target: targetId,
        label: rel.relation
      });
    }
  });

  return { nodes, edges };
}
