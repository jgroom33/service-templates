# service-designer

## Overview
Service Designer is now a self-managed, single-page app for generating configuration files. It runs entirely in the browser and stores configs locally via download.

## Project setup
Node 20+ is required.

```bash
yarn install
```

## Development

```bash
yarn dev
```

Visit `http://localhost:5173/` to use the app.

## Build

```bash
yarn build
```

## Template updates
- Templates live in `public/templates/`.
- Update `public/templates/index.json` to register new template base names.
- For each template, add:
  - `public/templates/<name>.schema.json` for fields and file metadata.
  - `public/templates/<name>.tmpl` for the output config body.
- Template files support `{{fieldName}}` tokens and optional blocks like `{{#if description}}...{{/if}}`.
