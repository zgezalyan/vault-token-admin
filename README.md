# Vault Token Admin

Desktop app for HashiCorp Vault token administration.

## Features

- Create profiles with a name and Vault address
- Create folders inside a profile and store tokens in those folders
- Add a token by shown name; the app calls `GET /v1/auth/token/lookup-self` with `X-Vault-Token` and saves the returned properties
- View saved token properties, with `expire_time` shown first
- Highlight tokens by remaining lifetime:
  - green: 2 weeks or more, or never expires
  - orange: less than 2 weeks
  - red: expired
- Update properties with lookup-self
- Renew a token with `POST /v1/auth/token/renew-self`, then refresh properties

Tokens are encrypted with the operating system credential store before they are written to disk. Lookup responses are stored without the token `id` field.

## Run

```bash
npm install
npm start
```

## Build Windows .exe

```bash
npm install
npm run dist
```

This writes both Windows x64 artifacts to `dist/`:

- `Vault Token Admin-Setup-1.0.0.exe` — NSIS installer
- `Vault Token Admin-Portable-1.0.0.exe` — portable executable

Other build commands:

```bash
npm run dist:installer
npm run dist:portable
npm run pack
```

`npm run pack` creates an unpacked app folder in `dist/win-unpacked` for a local smoke check without producing an installer.

## Test

```bash
npm test
```

Optional local mock Vault for UI checks:

```bash
node scripts/mock-vault.js
```

Then create a profile with address `http://127.0.0.1:8200` and add tokens `healthy-token`, `soon-token`, or `expired-token`.

## Safety notes

- The token value is hidden by default and can be shown or copied on demand
- Profile option **Skip TLS certificate verification** is available for Vault servers that use a private certificate
- Stored properties omit the raw token identifier returned by lookup-self
