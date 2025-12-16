#!/usr/bin/env node
// ABOUTME: Main CLI entry point for gsheets-cli
// ABOUTME: Google Sheets operations from the command line

import * as fs from "fs";
import { parseArgs } from "util";
import { AccountStorage } from "./account-storage.js";
import { OAuthFlow } from "./oauth-flow.js";
import { SheetsService, CellValue } from "./services/sheets.js";

const accountStorage = new AccountStorage();
const sheetsService = new SheetsService(accountStorage);

function usage(): void {
  console.error(`
gsheets - Google Sheets CLI

USAGE

  gsheets accounts <action>                    Account management
  gsheets <email> <command> [options]          Sheets operations

ACCOUNT COMMANDS

  gsheets accounts credentials <file.json>     Set OAuth credentials (once)
  gsheets accounts list                        List configured accounts
  gsheets accounts add <email> [--manual]      Add account
  gsheets accounts remove <email>              Remove account

SPREADSHEET COMMANDS

  gsheets <email> get <spreadsheetId>
      Get spreadsheet info and list of sheets.

  gsheets <email> read <spreadsheetId> <range>
      Read values from a range (e.g., "Sheet1!A1:D10").

  gsheets <email> write <spreadsheetId> <range> --values <json>
      Write values to a range.
      Values format: [["A1","B1"],["A2","B2"]]

  gsheets <email> append <spreadsheetId> <range> --values <json>
      Append rows to a range.

  gsheets <email> clear <spreadsheetId> <range>
      Clear values from a range.

  gsheets <email> create --title <title> [--sheets S1,S2,S3]
      Create a new spreadsheet.

  gsheets <email> add-sheet <spreadsheetId> --title <title>
      Add a new sheet to spreadsheet.

  gsheets <email> delete-sheet <spreadsheetId> <sheetId>
      Delete a sheet from spreadsheet.

  gsheets <email> rename-sheet <spreadsheetId> <sheetId> --title <newTitle>
      Rename a sheet.

  gsheets <email> url <spreadsheetId>
      Get the web URL for a spreadsheet.

EXAMPLES

  gsheets accounts credentials ~/credentials.json
  gsheets accounts add you@gmail.com

  gsheets you@gmail.com get 1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms
  gsheets you@gmail.com read 1Bxi... "Sheet1!A1:D10"
  gsheets you@gmail.com write 1Bxi... "Sheet1!A1" --values '[["Hello","World"]]'
  gsheets you@gmail.com append 1Bxi... "Sheet1!A1" --values '[["New","Row"]]'
  gsheets you@gmail.com create --title "My Spreadsheet" --sheets "Data,Summary"

DATA STORAGE

  ~/.gsheets-cli/credentials.json   OAuth client credentials
  ~/.gsheets-cli/accounts.json      Account tokens
`);
}

function formatValues(values: CellValue[][]): string {
  if (values.length === 0) return "(empty)";

  // Calculate column widths
  const colWidths: number[] = [];
  for (const row of values) {
    for (let i = 0; i < row.length; i++) {
      const cellStr = String(row[i] ?? "");
      colWidths[i] = Math.max(colWidths[i] || 0, cellStr.length, 3);
    }
  }

  // Format rows
  const lines: string[] = [];
  for (const row of values) {
    const cells = row.map((cell, i) => {
      const str = String(cell ?? "");
      return str.padEnd(colWidths[i]);
    });
    lines.push(cells.join("\t"));
  }

  return lines.join("\n");
}

async function handleAccounts(args: string[]): Promise<void> {
  const action = args[0];

  if (action === "credentials") {
    const filePath = args[1];
    if (!filePath) {
      console.error("Error: Missing credentials file path");
      process.exit(1);
    }
    const content = fs.readFileSync(filePath, "utf8");
    const data = JSON.parse(content);
    const clientId = data.installed?.client_id || data.clientId;
    const clientSecret = data.installed?.client_secret || data.clientSecret;
    if (!clientId || !clientSecret) {
      console.error("Error: Invalid credentials file");
      process.exit(1);
    }
    accountStorage.setCredentials(clientId, clientSecret);
    console.log("Credentials saved");
    return;
  }

  if (action === "list") {
    const accounts = accountStorage.getAllAccounts();
    if (accounts.length === 0) {
      console.log("No accounts configured");
    } else {
      for (const acc of accounts) {
        console.log(acc.email);
      }
    }
    return;
  }

  if (action === "add") {
    const email = args[1];
    const manual = args.includes("--manual");
    if (!email) {
      console.error("Error: Missing email address");
      process.exit(1);
    }
    if (accountStorage.hasAccount(email)) {
      console.error(`Error: Account '${email}' already exists`);
      process.exit(1);
    }
    const creds = accountStorage.getCredentials();
    if (!creds) {
      console.error("Error: No credentials configured. Run: gsheets accounts credentials <file.json>");
      process.exit(1);
    }
    const oauthFlow = new OAuthFlow(creds.clientId, creds.clientSecret);
    const refreshToken = await oauthFlow.authorize(manual);
    accountStorage.addAccount({
      email,
      oauth2: { clientId: creds.clientId, clientSecret: creds.clientSecret, refreshToken },
    });
    console.log(`Account '${email}' added`);
    return;
  }

  if (action === "remove") {
    const email = args[1];
    if (!email) {
      console.error("Error: Missing email address");
      process.exit(1);
    }
    if (accountStorage.deleteAccount(email)) {
      console.log(`Account '${email}' removed`);
    } else {
      console.error(`Error: Account '${email}' not found`);
      process.exit(1);
    }
    return;
  }

  console.error(`Error: Unknown accounts action: ${action}`);
  process.exit(1);
}

async function handleSheets(email: string, args: string[]): Promise<void> {
  const command = args[0];

  if (command === "get") {
    const spreadsheetId = args[1];
    if (!spreadsheetId) {
      console.error("Error: Missing spreadsheet ID");
      process.exit(1);
    }
    const info = await sheetsService.getSpreadsheet(email, spreadsheetId);
    console.log(`Title: ${info.title}`);
    console.log(`ID: ${info.id}`);
    if (info.locale) console.log(`Locale: ${info.locale}`);
    if (info.timeZone) console.log(`TimeZone: ${info.timeZone}`);
    console.log(`URL: ${info.url}`);
    console.log(`\nSheets:`);
    console.log("ID\tINDEX\tTITLE\tROWS\tCOLS");
    for (const sheet of info.sheets) {
      console.log(`${sheet.id}\t${sheet.index}\t${sheet.title}\t${sheet.rowCount || "-"}\t${sheet.columnCount || "-"}`);
    }
    return;
  }

  if (command === "read") {
    const spreadsheetId = args[1];
    const range = args[2];
    if (!spreadsheetId || !range) {
      console.error("Error: Missing spreadsheet ID or range");
      process.exit(1);
    }
    const values = await sheetsService.readValues(email, spreadsheetId, range);
    console.log(formatValues(values));
    return;
  }

  if (command === "write") {
    const spreadsheetId = args[1];
    const range = args[2];
    if (!spreadsheetId || !range) {
      console.error("Error: Missing spreadsheet ID or range");
      process.exit(1);
    }
    const { values: opts } = parseArgs({
      args: args.slice(3),
      options: { values: { type: "string" } },
      allowPositionals: true,
    });
    if (!opts.values) {
      console.error("Error: --values is required");
      process.exit(1);
    }
    const values = JSON.parse(opts.values) as CellValue[][];
    const result = await sheetsService.writeValues(email, spreadsheetId, range, values);
    console.log(`Updated: ${result.updatedRange}`);
    console.log(`Cells: ${result.updatedCells}, Rows: ${result.updatedRows}, Cols: ${result.updatedColumns}`);
    return;
  }

  if (command === "append") {
    const spreadsheetId = args[1];
    const range = args[2];
    if (!spreadsheetId || !range) {
      console.error("Error: Missing spreadsheet ID or range");
      process.exit(1);
    }
    const { values: opts } = parseArgs({
      args: args.slice(3),
      options: { values: { type: "string" } },
      allowPositionals: true,
    });
    if (!opts.values) {
      console.error("Error: --values is required");
      process.exit(1);
    }
    const values = JSON.parse(opts.values) as CellValue[][];
    const result = await sheetsService.appendValues(email, spreadsheetId, range, values);
    console.log(`Appended to: ${result.updatedRange}`);
    console.log(`Rows: ${result.updatedRows}, Cells: ${result.updatedCells}`);
    return;
  }

  if (command === "clear") {
    const spreadsheetId = args[1];
    const range = args[2];
    if (!spreadsheetId || !range) {
      console.error("Error: Missing spreadsheet ID or range");
      process.exit(1);
    }
    const cleared = await sheetsService.clearValues(email, spreadsheetId, range);
    console.log(`Cleared: ${cleared}`);
    return;
  }

  if (command === "create") {
    const { values: opts } = parseArgs({
      args: args.slice(1),
      options: {
        title: { type: "string" },
        sheets: { type: "string" },
      },
      allowPositionals: true,
    });
    if (!opts.title) {
      console.error("Error: --title is required");
      process.exit(1);
    }
    const sheetTitles = opts.sheets?.split(",").map((s) => s.trim());
    const info = await sheetsService.createSpreadsheet(email, opts.title, sheetTitles);
    console.log(`Created: ${info.id}`);
    console.log(`Title: ${info.title}`);
    console.log(`URL: ${info.url}`);
    console.log(`Sheets: ${info.sheets.map((s) => s.title).join(", ")}`);
    return;
  }

  if (command === "add-sheet") {
    const spreadsheetId = args[1];
    if (!spreadsheetId) {
      console.error("Error: Missing spreadsheet ID");
      process.exit(1);
    }
    const { values: opts } = parseArgs({
      args: args.slice(2),
      options: { title: { type: "string" } },
      allowPositionals: true,
    });
    if (!opts.title) {
      console.error("Error: --title is required");
      process.exit(1);
    }
    const sheet = await sheetsService.addSheet(email, spreadsheetId, opts.title);
    console.log(`Added sheet: ${sheet.title} (ID: ${sheet.id})`);
    return;
  }

  if (command === "delete-sheet") {
    const spreadsheetId = args[1];
    const sheetId = args[2];
    if (!spreadsheetId || !sheetId) {
      console.error("Error: Missing spreadsheet ID or sheet ID");
      process.exit(1);
    }
    await sheetsService.deleteSheet(email, spreadsheetId, parseInt(sheetId));
    console.log("Sheet deleted");
    return;
  }

  if (command === "rename-sheet") {
    const spreadsheetId = args[1];
    const sheetId = args[2];
    if (!spreadsheetId || !sheetId) {
      console.error("Error: Missing spreadsheet ID or sheet ID");
      process.exit(1);
    }
    const { values: opts } = parseArgs({
      args: args.slice(3),
      options: { title: { type: "string" } },
      allowPositionals: true,
    });
    if (!opts.title) {
      console.error("Error: --title is required");
      process.exit(1);
    }
    await sheetsService.renameSheet(email, spreadsheetId, parseInt(sheetId), opts.title);
    console.log(`Sheet renamed to: ${opts.title}`);
    return;
  }

  if (command === "url") {
    const spreadsheetId = args[1];
    if (!spreadsheetId) {
      console.error("Error: Missing spreadsheet ID");
      process.exit(1);
    }
    console.log(sheetsService.getSpreadsheetUrl(spreadsheetId));
    return;
  }

  console.error(`Error: Unknown command: ${command}`);
  process.exit(1);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    usage();
    process.exit(0);
  }

  try {
    if (args[0] === "accounts") {
      await handleAccounts(args.slice(1));
      return;
    }

    const email = args[0];
    const serviceArgs = args.slice(1);

    if (!email.includes("@")) {
      console.error(`Error: Invalid email address: ${email}`);
      process.exit(1);
    }

    if (!accountStorage.hasAccount(email)) {
      console.error(`Error: Account '${email}' not found. Run: gsheets accounts add ${email}`);
      process.exit(1);
    }

    await handleSheets(email, serviceArgs);
  } catch (e) {
    console.error(`Error: ${e instanceof Error ? e.message : e}`);
    process.exit(1);
  }
}

main();
