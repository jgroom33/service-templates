# Repository Guidelines

## Project Structure & Module Organization
- `index.html` is the Vite entry point; it mounts the Vue app.
- `src/App.vue` is the single-page UI; it renders the template picker, form, and config preview/export.
- `public/templates/` stores template pairs (`*.schema.json` + `*.tmpl`) and the `index.json` registry.
- `public/` holds static assets (e.g., `public/favicon.ico`).
- `vite.config.mjs` controls the Vite build configuration.

## Build, Test, and Development Commands
- `yarn install` installs frontend dependencies.
- `yarn dev` runs the Vite dev server at `http://localhost:5173/`.
- `yarn build` creates a production build via Vite.
- `yarn preview` serves the production build locally.
- `yarn lint` runs ESLint for code quality checks.
- No backend dependencies are required; all config generation runs client-side.

## Coding Style & Naming Conventions
- Follow ESLint (`plugin:vue/vue3-essential`, `eslint:recommended`) and fix issues with `yarn lint`.
- Use `<script setup>` and keep UI logic in `src/App.vue` unless the view grows.
- Template IDs are `kebab-case` (e.g., `evc-service`) and fields use `camelCase` keys.

## Testing Guidelines
- There is no dedicated test runner configured in `package.json`. Use `yarn lint` and manual UI verification through `yarn serve`.
- If you add tests, document the framework and naming pattern in this file.

## Commit & Pull Request Guidelines
- Commit history favors short, direct messages (e.g., `Release 0.4.0`, `schema`). Keep messages concise and action-oriented; use `Release x.y.z` for version bumps.
- PRs should be small, include a clear description, and link relevant issues. For UI changes, add screenshots or a short clip and include an example generated config.
