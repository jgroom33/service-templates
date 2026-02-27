import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

const INLINE_TEMPLATE_GLOBAL = '__SERVICE_TEMPLATES__'
const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url))

const normalizeBundlePath = (assetPath) =>
  assetPath.split('?')[0].split('#')[0].replace(/^\.?\//, '').replace(/^\/+/, '')

const escapeInlineTag = (source, tagName) => source.replace(new RegExp(`</${tagName}`, 'gi'), `<\\/${tagName}`)

const loadTemplateData = (rootDir) => {
  const templatesDir = path.join(rootDir, 'public', 'templates')
  const indexPath = path.join(templatesDir, 'index.json')
  const indexPayload = JSON.parse(fs.readFileSync(indexPath, 'utf8'))
  const templateBases = Array.isArray(indexPayload.templates) ? indexPayload.templates : []

  return templateBases.map((baseName) => {
    const schema = JSON.parse(fs.readFileSync(path.join(templatesDir, `${baseName}.schema.json`), 'utf8'))
    const templateBody = fs.readFileSync(path.join(templatesDir, `${baseName}.tmpl`), 'utf8')
    return {
      ...schema,
      id: schema.id || baseName,
      fields: Array.isArray(schema.fields) ? schema.fields : [],
      templateBody,
    }
  })
}

const inlineStaticBuildPlugin = (rootDir) => {
  const embeddedTemplates = loadTemplateData(rootDir)
  const embeddedTemplatesScript = `<script>window.${INLINE_TEMPLATE_GLOBAL} = ${escapeInlineTag(JSON.stringify(embeddedTemplates), 'script')};</script>`

  const inlineScriptAsset = (tag, bundle) => {
    const sourceMatch = tag.match(/\bsrc="([^"]+)"/)
    if (!sourceMatch) {
      return tag
    }

    const assetKey = normalizeBundlePath(sourceMatch[1])
    const asset = bundle[assetKey]
    if (!asset) {
      return tag
    }

    const source = asset.type === 'chunk' ? asset.code : asset.source
    const isModuleScript = /\btype="module"/.test(tag)
    const scriptType = isModuleScript ? ' type="module"' : ''
    return `<script${scriptType}>${escapeInlineTag(String(source), 'script')}</script>`
  }

  const inlineStyleAsset = (tag, bundle) => {
    const hrefMatch = tag.match(/\bhref="([^"]+)"/)
    if (!hrefMatch) {
      return tag
    }

    const assetKey = normalizeBundlePath(hrefMatch[1])
    const asset = bundle[assetKey]
    if (!asset || asset.type !== 'asset') {
      return tag
    }

    return `<style>${escapeInlineTag(String(asset.source), 'style')}</style>`
  }

  return {
    name: 'inline-static-build',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const bundle = ctx.bundle || {}

        let transformed = html.replace(/<script\b[^>]*\bsrc="[^"]+"[^>]*><\/script>/g, (tag) =>
          inlineScriptAsset(tag, bundle)
        )

        transformed = transformed.replace(/<link\b[^>]*rel="stylesheet"[^>]*>/g, (tag) =>
          inlineStyleAsset(tag, bundle)
        )

        return transformed.replace('</head>', `    ${embeddedTemplatesScript}\n  </head>`)
      },
    },
  }
}

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? './' : '/',
  plugins: [vue(), inlineStaticBuildPlugin(ROOT_DIR)],
  build: {
    outDir: 'docs',
  },
}))
