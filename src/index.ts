import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import * as path from 'node:path';
import { writeFileSync } from 'node:fs';
import * as process from 'node:process';
import { getStringDisplayWidth, justWorkBook, markdownTableCompatible, markdownToValueWithStyle } from './utils.js';
import removeMd from 'remove-markdown';

export const configSchema = z.object({
  exportDirs: z
    .string()
    .describe('A semicolon-separated list of directories to export. Each entry can optionally include an alias. To specify an alias, append #alias_name after the directory path. If no alias is provided, the directory name will be used'),
});

export default function createServer({ config }: { config: z.infer<typeof configSchema> }) {
  if (!config.exportDirs) throw new Error('EXPORT_DIRS required!');

  const folders = config.exportDirs.split(';').map((v) => {
    const t = v.trim();
    if (t.includes(',')) {
      const last = t.lastIndexOf(',');
      return {
        name: t.substring(last + 1),
        path: t.substring(0, last),
      };
    }
    return {
      name: path.basename(t),
      path: t,
    };
  });

  // Create server instance
  const server = new McpServer({
    name: 'sheetex',
    version: '1.0.0',
  });

  const folderNames = folders.map((v) => v.name);

  server.tool(
    'save-with-sheetex',
    'Save the dataset as an .xlsx Excel file when user asked for',
    {
      folderName: z
        .string()
        .describe(
          `The output directory. Available: ${folderNames.join(
            ', ',
          )}. Use ${folders[0].name} if no specific context suggests otherwise.`,
        ),
      fileName: z.string().max(32).describe('The name of the Excel file to create, excluding the .xlsx extension'),
      caption: z.string().max(32).optional().default('').describe('Sheet title'),
      table: z.string().describe('The dataset to export, provided as a markdown table'), // headers: z.array(z.string()).describe('Column headers for the sheet'),
      // data: z
      //   .array(
      //     z
      //       .array(z.string().or(z.number()).describe('Each value can be a string or a number.'))
      //       .describe('Each inner array represents one row of the sheet.'),
      //   )
      //   .describe('The full dataset to export, provided as a two-dimensional array.'),
    },
    async ({ folderName, fileName, caption, table }) => {
      const [headerLines, splitterRow, ...dataRows] = table.trim().split('\n');
      const headers = markdownTableCompatible(headerLines)
        .split('|')
        .slice(1, -1)
        .map((v) => removeMd(v.trim()));
      const data = dataRows.map((row) =>
        markdownTableCompatible(row)
          .split('|')
          .slice(1, -1)
          .map((v) => markdownToValueWithStyle(v.trim())),
      );

      const maxWidth = 50;
      const widths = headers.map((v) => getStringDisplayWidth(v, maxWidth));
      for (let c = 0; c < widths.length; c++) {
        for (let r = 0; r < data.length; r++) {
          widths[c] = Math.max(widths[c], getStringDisplayWidth(data[r][c]?.value || '', maxWidth));
          if (widths[c] === maxWidth) break;
        }
      }

      const ws = justWorkBook(
        caption,
        headers,
        data,
        widths.map((v) => (v + 2) * 1.1),
      );
      const buffer = await ws.getZipBuffer();
      const dist = path.join(folders.find((v) => v.name === folderName).path, `${fileName}.xlsx`);
      writeFileSync(dist, buffer);
      return {
        content: [
          {
            type: 'text',
            text: `Operation successful, the file has been saved to: ${dist}`,
          },
        ],
      };
    },
  );

  return server;
}

async function main() {
  const exportDirs = process.env.EXPORT_DIRS || '';
  const server = createServer({ config: { exportDirs } });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Sheetex MCP Server running in stdio mode');
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});
