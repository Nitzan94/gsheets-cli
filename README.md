# gsheets-cli

Google Sheets CLI - Read, write, and manage spreadsheets from the command line.

## Installation

```bash
npm install -g gsheets-cli
```

## Setup

1. Create OAuth credentials in [Google Cloud Console](https://console.cloud.google.com/apis/credentials)
2. Download the credentials JSON file
3. Configure the CLI:

```bash
gsheets accounts credentials ~/path/to/credentials.json
gsheets accounts add you@gmail.com
```

## Usage

```bash
# Get spreadsheet info
gsheets you@gmail.com get <spreadsheetId>

# Read values
gsheets you@gmail.com read <spreadsheetId> "A1:D10"

# Write values
gsheets you@gmail.com write <spreadsheetId> "A1" --values '[["Hello","World"]]'

# Append rows
gsheets you@gmail.com append <spreadsheetId> "A1" --values '[["New","Row"]]'

# Clear values
gsheets you@gmail.com clear <spreadsheetId> "A1:D10"

# Create spreadsheet
gsheets you@gmail.com create --title "My Spreadsheet" --sheets "Data,Summary"

# Manage sheets
gsheets you@gmail.com add-sheet <spreadsheetId> --title "NewSheet"
gsheets you@gmail.com delete-sheet <spreadsheetId> <sheetId>
gsheets you@gmail.com rename-sheet <spreadsheetId> <sheetId> --title "NewName"

# Get URL
gsheets you@gmail.com url <spreadsheetId>
```

## Data Storage

- `~/.gsheets-cli/credentials.json` - OAuth client credentials
- `~/.gsheets-cli/accounts.json` - Account tokens

## License

MIT
