<template>
  <div id="app">
    <header class="hero">
      <div>
        <p class="eyebrow">Self-managed config generation</p>
        <h1>Service Templates</h1>
        <p class="subhead">
          Pick a template, fill in the props, and download a ready-to-use config file. No backend, no Amplify.
        </p>
      </div>
      <div class="hero-card">
        <p class="hero-title">How it works</p>
        <ol>
          <li>Select a template</li>
          <li>Complete the form</li>
          <li>Preview + download the config</li>
        </ol>
      </div>
    </header>

    <main class="layout">
      <section class="panel panel-left">
        <div class="panel-header">
          <h2>1. Choose a template</h2>
          <p class="panel-hint">Templates load from `public/templates` as `*.tmpl` + `*.schema.json` pairs.</p>
        </div>

        <div v-if="isLoading" class="loading">Loading templates...</div>
        <div v-else-if="loadError" class="validation">{{ loadError }}</div>
        <div v-else class="template-grid">
          <button v-for="(template, index) in templates" :key="template.id" class="template-card"
            :class="{ active: template.id === selectedTemplateId }" :style="{ animationDelay: `${index * 0.05}s` }"
            type="button" @click="selectedTemplateId = template.id">
            <div class="template-meta">
              <h3>{{ template.name }}</h3>
              <p>{{ template.description }}</p>
            </div>
            <span class="template-pill">{{ template.fields.length }} fields</span>
          </button>
        </div>

        <div v-if="selectedTemplate" class="form-section">
          <div class="panel-header">
            <h2>2. Fill in props</h2>
            <p class="panel-hint">Required fields are marked with an asterisk.</p>
          </div>
          <form class="form-grid" @submit.prevent>
            <div v-for="field in selectedTemplate.fields" :key="field.key" class="field">
              <label :for="field.key">
                {{ field.label }}
                <span v-if="field.required" class="required">*</span>
              </label>
              <input v-if="field.type === 'text'" :id="field.key" v-model="values[field.key]" type="text"
                :placeholder="field.placeholder" class="field-input" />
              <input v-else-if="field.type === 'number'" :id="field.key" v-model.number="values[field.key]"
                type="number" :min="field.min" :max="field.max" :step="field.step || 1" :placeholder="field.placeholder"
                class="field-input" />
              <select v-else-if="field.type === 'select'" :id="field.key" v-model="values[field.key]"
                class="field-input">
                <option v-for="option in field.options" :key="option.value" :value="option.value">
                  {{ option.label }}
                </option>
              </select>
            </div>
          </form>
        </div>
      </section>

      <section class="panel panel-right">
        <div class="panel-header">
          <h2>3. Preview + export</h2>
          <p class="panel-hint">Config is generated client-side and saved to disk when you download.</p>
        </div>

        <div class="output-header">
          <div>
            <p class="output-label">Output file</p>
            <p class="output-file">{{ outputFileName }}</p>
          </div>
          <div class="actions">
            <button class="action-button" type="button" :disabled="!isValid" @click="copyConfig">
              Copy config
            </button>
            <button class="action-button action-primary" type="button" :disabled="!isValid" @click="downloadConfig">
              Download
            </button>
          </div>
        </div>

        <div class="output-card">
          <pre class="code-block">{{ formattedOutput }}</pre>
        </div>

        <p v-if="missingRequired.length" class="validation">
          Missing required fields: {{ missingRequired.join(', ') }}.
        </p>
        <p v-if="statusMessage" class="status">{{ statusMessage }}</p>
      </section>
    </main>
  </div>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'

const templates = ref([])
const selectedTemplateId = ref('')
const values = reactive({})
const statusMessage = ref('')
const isLoading = ref(true)
const loadError = ref('')
let statusTimerId = null
const STATUS_TIMEOUT_MS = 3000
const baseUrl = import.meta.env.BASE_URL || '/'
const normalizedBaseUrl = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`
const INLINE_TEMPLATE_GLOBAL = '__SERVICE_TEMPLATES__'

const withBaseUrl = (path) => `${normalizedBaseUrl}${path.replace(/^\//, '')}`

const getEmbeddedTemplates = () => {
  if (typeof window === 'undefined') {
    return []
  }

  const embeddedTemplates = window[INLINE_TEMPLATE_GLOBAL]
  return Array.isArray(embeddedTemplates) ? embeddedTemplates : []
}

const isEmptyValue = (value) =>
  value === null ||
  value === undefined ||
  Number.isNaN(value) ||
  (typeof value === 'string' && value.trim() === '') ||
  (Array.isArray(value) && value.length === 0)

const getInitialFieldValue = (field) => {
  if (field.default !== undefined) {
    return field.default
  }
  if (field.type === 'select' && field.options?.length) {
    return field.options[0].value
  }
  return field.type === 'number' ? null : ''
}

const resetValues = (template) => {
  Object.keys(values).forEach((key) => {
    delete values[key]
  })

  template.fields.forEach((field) => {
    values[field.key] = getInitialFieldValue(field)
  })
}

const fetchTemplateAsset = async (url, type, errorMessage) => {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(errorMessage)
  }
  return type === 'json' ? response.json() : response.text()
}

const loadTemplates = async () => {
  try {
    const embeddedTemplates = getEmbeddedTemplates()
    if (embeddedTemplates.length) {
      templates.value = embeddedTemplates
      selectedTemplateId.value = embeddedTemplates[0]?.id || ''
      return
    }

    const indexPayload = await fetchTemplateAsset(
      withBaseUrl('templates/index.json'),
      'json',
      'Template index not found.'
    )
    const templateBases = Array.isArray(indexPayload.templates) ? indexPayload.templates : []
    if (!templateBases.length) {
      throw new Error('No templates listed in the index.')
    }

    const loadedTemplates = await Promise.all(
      templateBases.map(async (baseName) => {
        const schema = await fetchTemplateAsset(
          withBaseUrl(`templates/${baseName}.schema.json`),
          'json',
          `Schema ${baseName}.schema.json failed to load.`
        )
        const templateBody = await fetchTemplateAsset(
          withBaseUrl(`templates/${baseName}.tmpl`),
          'text',
          `Template ${baseName}.tmpl failed to load.`
        )
        return {
          ...schema,
          id: schema.id || baseName,
          fields: Array.isArray(schema.fields) ? schema.fields : [],
          templateBody,
        }
      })
    )

    templates.value = loadedTemplates
    selectedTemplateId.value = loadedTemplates[0]?.id || ''
  } catch (error) {
    loadError.value = error.message || 'Failed to load templates.'
  } finally {
    isLoading.value = false
  }
}

const selectedTemplate = computed(() =>
  templates.value.find((template) => template.id === selectedTemplateId.value)
)

onMounted(() => {
  loadTemplates()
})

watch(selectedTemplate, (template) => {
  if (template) {
    resetValues(template)
  }
})

const missingRequired = computed(() => {
  if (!selectedTemplate.value) {
    return []
  }

  return selectedTemplate.value.fields
    .filter((field) => field.required && isEmptyValue(values[field.key]))
    .map((field) => field.label)
})

const isValid = computed(
  () => Boolean(selectedTemplate.value) && missingRequired.value.length === 0 && !isLoading.value && !loadError.value
)

const applyTemplate = (templateText, templateValues) => {
  const conditionalPattern = /{{#if\s+([\w-]+)}}([\s\S]*?){{\/if}}/g
  const withConditionals = templateText.replace(conditionalPattern, (match, key, content) => {
    const value = templateValues[key]
    return isEmptyValue(value) ? '' : content
  })

  return withConditionals.replace(/{{\s*([\w-]+)\s*}}/g, (match, key) => {
    const value = templateValues[key]
    return isEmptyValue(value) ? '' : String(value)
  })
}

const formattedOutput = computed(() => {
  if (!selectedTemplate.value) {
    return ''
  }
  return applyTemplate(selectedTemplate.value.templateBody || '', values)
})

const slugify = (value) =>
  value
    .toString()
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)+/g, '')

const outputFileName = computed(() => {
  if (!selectedTemplate.value) {
    return 'config.txt'
  }
  const baseName = selectedTemplate.value.fileName || selectedTemplate.value.id
  const fieldKey = selectedTemplate.value.fileNameField
  const rawValue = fieldKey ? values[fieldKey] : ''
  const suffix = rawValue ? slugify(rawValue) || 'config' : 'config'
  const extension = selectedTemplate.value.fileExtension || 'txt'
  return `${baseName}-${suffix}.${extension}`
})

const setStatus = (message) => {
  statusMessage.value = message
  if (statusTimerId) {
    clearTimeout(statusTimerId)
    statusTimerId = null
  }
  statusTimerId = setTimeout(() => {
    statusMessage.value = ''
    statusTimerId = null
  }, STATUS_TIMEOUT_MS)
}

onBeforeUnmount(() => {
  if (statusTimerId) {
    clearTimeout(statusTimerId)
    statusTimerId = null
  }
})

const ensureValid = (actionLabel) => {
  if (!isValid.value) {
    setStatus(`Please complete required fields before ${actionLabel}.`)
    return false
  }
  return true
}

const downloadConfig = () => {
  if (!ensureValid('downloading')) {
    return
  }

  const blob = new Blob([formattedOutput.value], { type: 'text/plain' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = outputFileName.value
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
  setStatus(`Downloaded ${outputFileName.value}.`)
}

const copyConfig = async () => {
  if (!ensureValid('copying')) {
    return
  }

  try {
    await navigator.clipboard.writeText(formattedOutput.value)
    setStatus('Config copied to clipboard.')
  } catch (error) {
    setStatus('Clipboard copy failed. Try downloading instead.')
  }
}
</script>

<style>
@import url('https://fonts.googleapis.com/css2?family=Fira+Sans:wght@400;600;700&family=Fira+Mono:wght@400;600&display=swap');

:root {
  --ink: #1b1a17;
  --muted: #5a4f43;
  --accent: #e07a3f;
  --accent-strong: #cb5c1c;
  --accent-soft: #f7d9c4;
  --teal: #2f7f6b;
  --surface: #fff6ef;
  --surface-strong: #fffaf6;
  --border: #e5d1bf;
  --shadow: 0 18px 40px rgba(41, 29, 21, 0.12);
  --font-sans: 'Fira Sans', 'Segoe UI', sans-serif;
  --font-mono: 'Fira Mono', 'Courier New', monospace;
}

*,
*::before,
*::after {
  box-sizing: border-box;
}

body {
  margin: 0;
  background: #f5eee6;
  color: var(--ink);
  font-family: var(--font-sans);
}

body::before {
  content: '';
  position: fixed;
  inset: 0;
  background: radial-gradient(circle at 10% 10%, rgba(47, 127, 107, 0.18), transparent 45%),
    radial-gradient(circle at 80% 0%, rgba(224, 122, 63, 0.2), transparent 40%),
    linear-gradient(180deg, #f9f3ed 0%, #efe4d8 100%);
  z-index: -1;
}

#app {
  min-height: 100vh;
  padding: 2.5rem clamp(1.5rem, 3vw, 3.5rem) 3.5rem;
  display: flex;
  flex-direction: column;
  gap: 2rem;
}

.hero {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 1.5rem;
  align-items: center;
  background: var(--surface-strong);
  border-radius: 24px;
  padding: 2rem clamp(1.5rem, 3vw, 2.75rem);
  box-shadow: var(--shadow);
  border: 1px solid rgba(229, 209, 191, 0.6);
  animation: rise 0.6s ease forwards;
}

.eyebrow {
  text-transform: uppercase;
  letter-spacing: 0.18em;
  font-size: 0.74rem;
  color: var(--teal);
  margin: 0 0 0.5rem;
  font-weight: 600;
}

h1 {
  margin: 0 0 0.75rem;
  font-size: clamp(2rem, 4vw, 2.9rem);
}

.subhead {
  margin: 0;
  font-size: 1.05rem;
  color: var(--muted);
  max-width: 36rem;
}

.hero-card {
  background: var(--surface);
  border-radius: 18px;
  padding: 1.5rem;
  border: 1px solid var(--border);
}

.hero-title {
  font-weight: 700;
  margin: 0 0 0.75rem;
}

.hero-card ol {
  margin: 0;
  padding-left: 1.2rem;
  color: var(--muted);
  display: grid;
  gap: 0.45rem;
}

.layout {
  display: grid;
  grid-template-columns: minmax(0, 1.1fr) minmax(0, 0.9fr);
  gap: 2rem;
}

.panel {
  background: var(--surface-strong);
  border-radius: 24px;
  padding: 1.8rem;
  border: 1px solid rgba(229, 209, 191, 0.6);
  box-shadow: var(--shadow);
  animation: fadeIn 0.6s ease forwards;
}

.panel-left {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
}

.panel-right {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.panel-header h2 {
  margin: 0 0 0.4rem;
  font-size: 1.4rem;
}

.panel-hint {
  margin: 0;
  color: var(--muted);
}

.template-grid {
  display: grid;
  gap: 0.9rem;
}

.template-card {
  border: 1px solid var(--border);
  border-radius: 16px;
  background: #fff;
  padding: 1.1rem 1.2rem;
  text-align: left;
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  cursor: pointer;
  transition: transform 0.2s ease, border 0.2s ease, box-shadow 0.2s ease;
  animation: rise 0.45s ease backwards;
}

.template-card h3 {
  margin: 0 0 0.4rem;
  font-size: 1.05rem;
}

.template-card p {
  margin: 0;
  color: var(--muted);
  font-size: 0.95rem;
}

.template-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 12px 20px rgba(60, 36, 20, 0.12);
}

.template-card.active {
  border-color: var(--accent);
  box-shadow: 0 12px 28px rgba(224, 122, 63, 0.2);
}

.template-pill {
  background: var(--accent-soft);
  color: var(--accent-strong);
  font-weight: 600;
  border-radius: 999px;
  padding: 0.35rem 0.75rem;
  font-size: 0.78rem;
  align-self: flex-start;
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.form-grid {
  display: grid;
  gap: 1rem;
}

.field {
  display: grid;
  gap: 0.4rem;
}

.field label {
  font-weight: 600;
}

.required {
  color: var(--accent-strong);
  margin-left: 0.2rem;
}

.field-input {
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 0.7rem 0.8rem;
  font-size: 0.95rem;
  font-family: var(--font-sans);
  background: #fff;
}

.field-input:focus {
  outline: 2px solid rgba(224, 122, 63, 0.3);
  border-color: var(--accent);
}


.output-header {
  display: flex;
  justify-content: space-between;
  gap: 1rem;
  flex-wrap: wrap;
}

.output-label {
  margin: 0;
  text-transform: uppercase;
  font-size: 0.7rem;
  letter-spacing: 0.18em;
  color: var(--muted);
}

.output-file {
  margin: 0.3rem 0 0;
  font-weight: 600;
}

.actions {
  display: flex;
  gap: 0.75rem;
  align-items: center;
}

.action-button {
  border: 1px solid var(--border);
  border-radius: 999px;
  padding: 0.6rem 1.2rem;
  background: #fff;
  cursor: pointer;
  font-weight: 600;
  transition: transform 0.2s ease, border 0.2s ease, box-shadow 0.2s ease;
}

.action-button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
  box-shadow: none;
}

.action-button:not(:disabled):hover {
  transform: translateY(-1px);
  border-color: var(--accent);
}

.action-primary {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}

.output-card {
  border-radius: 16px;
  background: #101a1e;
  color: #f5f5f2;
  padding: 1rem;
  border: 1px solid rgba(16, 26, 30, 0.6);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.04);
}

.code-block {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.85rem;
  line-height: 1.5;
  white-space: pre-wrap;
  word-break: break-word;
}

.validation {
  margin: 0;
  color: var(--accent-strong);
  font-weight: 600;
}

.status {
  margin: 0;
  color: var(--teal);
  font-weight: 600;
}

.loading {
  padding: 1.2rem;
  border-radius: 12px;
  background: #fff;
  border: 1px solid var(--border);
  color: var(--muted);
}

@keyframes rise {
  from {
    opacity: 0;
    transform: translateY(10px);
  }

  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes fadeIn {
  from {
    opacity: 0;
  }

  to {
    opacity: 1;
  }
}

@media (max-width: 960px) {
  .layout {
    grid-template-columns: 1fr;
  }

  .actions {
    width: 100%;
    justify-content: flex-start;
    flex-wrap: wrap;
  }
}
</style>
