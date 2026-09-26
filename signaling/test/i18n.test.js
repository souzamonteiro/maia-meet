import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { catalog } from '../../client/js/catalog.js';
import { resolveLanguage, translate, errorMessage } from '../../client/js/i18n.js';

test('language selection prioritizes valid preference, supports regional locales and falls back to English', () => {
    assert.equal(resolveLanguage('es', ['pt-BR', 'en-US']), 'es');
    assert.equal(resolveLanguage(null, ['pt-BR']), 'pt');
    assert.equal(resolveLanguage('invalid', ['fr-FR', 'es-MX']), 'es');
    assert.equal(resolveLanguage(null, 'en-GB'), 'en');
    assert.equal(resolveLanguage(null, ['ja-JP']), 'en');
    assert.equal(resolveLanguage(null, []), 'en');
});

test('all messages have unique keys and matching named parameters in three languages', () => {
    const keys = new Set();
    const placeholders = text => [...text.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
    for (const [en, pt, es] of catalog) {
        assert.ok(!keys.has(en), en);
        keys.add(en);
        assert.ok(en && pt && es, en);
        assert.deepEqual(placeholders(pt), placeholders(en), en);
        assert.deepEqual(placeholders(es), placeholders(en), en);
    }
});

test('user names, literal markup, dollar signs and braces remain unchanged', () => {
    const name = '<b>Camera</b> $& {room}';
    assert.equal(translate('{name} (You)', 'pt', {name}), `${name} (Você)`);
    assert.equal(translate('{name} joined', 'es', {name}), `${name} se ha unido`);
    assert.equal(translate('An unknown diagnostic', 'pt'), 'An unknown diagnostic');
    assert.equal(translate('Camera', 'unsupported'), 'Camera');
});

test('known server errors and browser permission failures have localized explanations', async () => {
    const server = await readFile(new URL('../src/server.js', import.meta.url), 'utf8');
    for (const [, source] of server.matchAll(/fail\(\d+, '([^']+)'\)/g)) {
        assert.notEqual(translate(source, 'pt'), source);
        assert.notEqual(translate(source, 'es'), source);
    }
    assert.equal(errorMessage(new DOMException('Permission denied', 'NotAllowedError')).source,
        'Permission denied. Check your browser permissions.');
    const unknown = errorMessage(new Error('Diagnostic 123'));
    assert.equal(translate(unknown.source, 'pt', unknown.params), 'A operação falhou: Diagnostic 123');
});
