type Json = Record<string, unknown>;
export type ToolResult = { output: string; failed?: boolean };
export type Tool = { name: string; description: string; input_schema: { type: "object"; properties: Json; required?: string[] }; label: (args: Json) => string; writing?: string; run: (args: Json) => Promise<ToolResult> };

const no = (error: string): ToolResult => ({ output: JSON.stringify({ error }), failed: true });
/** Runs one call. Whatever goes wrong comes back as words the model can work with. */
export async function runTool(tool: Tool | undefined, args: Json | null): Promise<ToolResult> {
  if (!tool) return no("There is no such tool.");
  if (!args) return no("The arguments weren't valid JSON. Send them again.");
  try {
    return await tool.run(args);
  } catch (e) {
    return no(e instanceof Error ? e.message.slice(0, 400) : "It didn't work.");
  }
}
