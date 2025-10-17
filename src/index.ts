#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import fs from "fs/promises";
import path from "path";
import os from "os";

// Define chat storage directory
const CHAT_DIR = path.join(os.homedir(), ".mcp-chats");

// Ensure directory exists
async function ensureChatDir() {
  try {
    await fs.mkdir(CHAT_DIR, { recursive: true });
  } catch (error) {
    console.error("Failed to create chat directory:", error);
  }
}

const server = new Server(
  {
    name: "chat-saver",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: "save_chat",
        description: "Save a chat conversation with a title and content",
        inputSchema: {
          type: "object",
          properties: {
            title: {
              type: "string",
              description: "Title for the chat conversation",
            },
            content: {
              type: "string",
              description: "The chat conversation content to save",
            },
            tags: {
              type: "array",
              items: { type: "string" },
              description: "Optional tags for organizing chats",
            },
          },
          required: ["title", "content"],
        },
      },
      {
        name: "list_chats",
        description: "List all saved chat conversations",
        inputSchema: {
          type: "object",
          properties: {
            tag: {
              type: "string",
              description: "Optional: filter by tag",
            },
          },
        },
      },
      {
        name: "get_chat",
        description: "Retrieve a specific chat by its ID",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "The chat ID (filename without extension)",
            },
          },
          required: ["id"],
        },
      },
      {
        name: "search_chats",
        description: "Search through saved chats by keyword",
        inputSchema: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "Search query to find in chat titles or content",
            },
          },
          required: ["query"],
        },
      },
      {
        name: "delete_chat",
        description: "Delete a saved chat by its ID",
        inputSchema: {
          type: "object",
          properties: {
            id: {
              type: "string",
              description: "The chat ID to delete",
            },
          },
          required: ["id"],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "save_chat": {
        const { title, content, tags = [] } = args as {
          title: string;
          content: string;
          tags?: string[];
        };

        const id = `chat_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        const filename = path.join(CHAT_DIR, `${id}.json`);

        const chatData = {
          id,
          title,
          content,
          tags,
          createdAt: new Date().toISOString(),
        };

        await fs.writeFile(filename, JSON.stringify(chatData, null, 2));

        return {
          content: [
            {
              type: "text",
              text: `Chat saved successfully!\nID: ${id}\nLocation: ${filename}`,
            },
          ],
        };
      }

      case "list_chats": {
        const { tag } = args as { tag?: string };
        const files = await fs.readdir(CHAT_DIR);
        const jsonFiles = files.filter((f) => f.endsWith(".json"));

        const chats = await Promise.all(
          jsonFiles.map(async (file) => {
            const content = await fs.readFile(
              path.join(CHAT_DIR, file),
              "utf-8"
            );
            return JSON.parse(content);
          })
        );

        const filtered = tag
          ? chats.filter((chat) => chat.tags?.includes(tag))
          : chats;

        const list = filtered
          .map(
            (chat) =>
              `• ${chat.id}\n  Title: ${chat.title}\n  Created: ${chat.createdAt}\n  Tags: ${chat.tags?.join(", ") || "none"}`
          )
          .join("\n\n");

        return {
          content: [
            {
              type: "text",
              text: filtered.length
                ? `Found ${filtered.length} chat(s):\n\n${list}`
                : "No chats found.",
            },
          ],
        };
      }

      case "get_chat": {
        const { id } = args as { id: string };
        const filename = path.join(CHAT_DIR, `${id}.json`);

        const content = await fs.readFile(filename, "utf-8");
        const chat = JSON.parse(content);

        return {
          content: [
            {
              type: "text",
              text: `Title: ${chat.title}\nCreated: ${chat.createdAt}\nTags: ${chat.tags?.join(", ") || "none"}\n\n${chat.content}`,
            },
          ],
        };
      }

      case "search_chats": {
        const { query } = args as { query: string };
        const files = await fs.readdir(CHAT_DIR);
        const jsonFiles = files.filter((f) => f.endsWith(".json"));

        const chats = await Promise.all(
          jsonFiles.map(async (file) => {
            const content = await fs.readFile(
              path.join(CHAT_DIR, file),
              "utf-8"
            );
            return JSON.parse(content);
          })
        );

        const results = chats.filter(
          (chat) =>
            chat.title.toLowerCase().includes(query.toLowerCase()) ||
            chat.content.toLowerCase().includes(query.toLowerCase())
        );

        const list = results
          .map(
            (chat) =>
              `• ${chat.id}\n  Title: ${chat.title}\n  Match in: ${chat.title.toLowerCase().includes(query.toLowerCase()) ? "title" : "content"}`
          )
          .join("\n\n");

        return {
          content: [
            {
              type: "text",
              text: results.length
                ? `Found ${results.length} matching chat(s):\n\n${list}`
                : "No matches found.",
            },
          ],
        };
      }

      case "delete_chat": {
        const { id } = args as { id: string };
        const filename = path.join(CHAT_DIR, `${id}.json`);

        await fs.unlink(filename);

        return {
          content: [
            {
              type: "text",
              text: `Chat ${id} deleted successfully.`,
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return {
      content: [
        {
          type: "text",
          text: `Error: ${error instanceof Error ? error.message : String(error)}`,
        },
      ],
      isError: true,
    };
  }
});

// Start server
async function main() {
  await ensureChatDir(); // MOVED HERE - inside async function
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("MCP Chat Saver Server running on stdio");
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
