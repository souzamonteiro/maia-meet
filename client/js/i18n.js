import { catalog } from './catalog.js';

const messages = new Map(catalog.map(([en, pt, es]) => [en, { en, pt, es }]));
const storageKey = 'maiaMeetLanguage';
const bindings = new WeakMap();
let language = 'en';

export function resolveLanguage(saved, preferred = []) {
    const normalize = value => typeof value === 'string' ? value.toLowerCase().split(/[-_]/)[0] : '';
    const supported = value => ['en', 'pt', 'es'].includes(value);
    if (supported(normalize(saved))) return normalize(saved);
    for (const value of Array.isArray(preferred) ? preferred : [preferred]) {
        if (supported(normalize(value))) return normalize(value);
    }
    return 'en';
}

export function translate(source, locale = language, params = {}) {
    const template = messages.get(source)?.[locale] ?? source;
    // A callback keeps user-provided dollar signs and braces literal.
    return template.replace(/\{(\w+)\}/g, (match, key) => Object.hasOwn(params, key) ? String(params[key]) : match);
}

export function getLanguage() { return language; }

function render(element, binding) {
    for (const [attribute, { source, params }] of Object.entries(binding)) {
        const text = translate(source, language, typeof params === 'function' ? params(language) : params);
        if (attribute === 'text') (element.querySelector(':scope > .button-label') || element).textContent = text;
        else element.setAttribute(attribute, text);
    }
}

function bind(element, attribute, source, params = {}) {
    const binding = bindings.get(element) || {};
    binding[attribute] = { source, params };
    bindings.set(element, binding);
    element.dataset.meetI18n = '';
    render(element, binding);
    return element;
}

export const setText = (element, source, params) => bind(element, 'text', source, params);
export const setAttribute = (element, attribute, source, params) => bind(element, attribute, source, params);

export function setLanguage(value) {
    language = resolveLanguage(value);
    try { localStorage.setItem(storageKey, language); } catch { /* Preference remains in memory. */ }
    document.documentElement.lang = language;
    document.getElementById('language').value = language;
    document.querySelectorAll('[data-meet-i18n]').forEach(element => {
        const binding = bindings.get(element);
        if (binding) render(element, binding);
    });
}

export function initializeLanguage(root) {
    let saved;
    try { saved = localStorage.getItem(storageKey); } catch { /* Storage can be blocked. */ }
    language = resolveLanguage(saved, navigator.languages?.length ? navigator.languages : navigator.language);
    // Only bind the initial static interface, before any user content is rendered.
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
        const source = node.textContent.trim();
        if (!messages.has(source) || node.parentElement.closest('#language')) continue;
        const label = document.createElement('span');
        setText(label, source);
        node.replaceWith(node.textContent.match(/^\s*/)[0], label, node.textContent.match(/\s*$/)[0]);
    }
    for (const attribute of ['aria-label', 'title', 'placeholder']) {
        root.querySelectorAll(`[${attribute}]`).forEach(element => {
            const source = element.getAttribute(attribute);
            if (messages.has(source)) setAttribute(element, attribute, source);
        });
    }
    const select = document.getElementById('language');
    select.addEventListener('change', () => setLanguage(select.value));
    // Do not save a detected language until the user chooses a preference.
    document.documentElement.lang = language;
    select.value = language;
}

export function errorMessage(error) {
    const source = typeof error === 'string' ? error : error?.message || 'Failed to join room';
    if (messages.has(source)) return { source, params: {} };
    const nativeErrors = {
        NotAllowedError: 'Permission denied. Check your browser permissions.',
        SecurityError: 'Permission denied. Check your browser permissions.',
        NotFoundError: 'The requested device was not found.',
        OverconstrainedError: 'The requested device was not found.',
        NotReadableError: 'The device is unavailable or in use by another application.',
        NotSupportedError: 'This operation is not supported by your browser.'
    };
    return nativeErrors[error?.name]
        ? { source: nativeErrors[error.name], params: {} }
        : { source: 'Operation failed: {message}', params: { message: source } };
}
