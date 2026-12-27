import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ECHO_DEFS, SYMBOL_ORDER, createProgress, collectEcho, optionalEchoCount,
  totalOptionalEchoes, hasEcho, setForm, activateSymbol, addDiscovery,
  serializeProgress, restoreProgress
} from '../src/ecos/logic/progress.js';

test('ecos são únicos e contam opcionais', () => {
  const p = createProgress();
  assert.equal(collectEcho(p, 'patio').added, true);
  assert.equal(collectEcho(p, 'patio').added, false);
  assert.equal(hasEcho(p, 'patio'), true);
  assert.equal(p.echoes.length, 1);
  assert.equal(optionalEchoCount(p), 0);
  collectEcho(p, 'mirante');
  collectEcho(p, 'ambar');
  assert.equal(optionalEchoCount(p), 2);
  assert.equal(totalOptionalEchoes(), 2);
  assert.equal(ECHO_DEFS.length, 3);
});

test('eco do mirante desbloqueia Âmbar', () => {
  const p = createProgress();
  assert.equal(p.amber, false);
  const result = collectEcho(p, 'mirante');
  assert.equal(result.unlocked, 'ambar');
  assert.equal(p.amber, true);
  assert.equal(p.form, 'ambar');
  assert.equal(setForm(p, 'aurora'), true);
  assert.equal(setForm(p, 'ambar'), true);
});

test('forma Âmbar não pode ser escolhida antes do eco', () => {
  const p = createProgress();
  assert.equal(setForm(p, 'ambar'), false);
  assert.equal(p.form, 'aurora');
  assert.equal(setForm(p, 'mare'), false);
});

test('enigma exige a ordem e reseta fora dela', () => {
  const p = createProgress();
  const wrong = activateSymbol(p, 'espiral');
  assert.equal(wrong.ok, false);
  assert.equal(wrong.reset, true);
  assert.deepEqual(p.symbols, []);

  const first = activateSymbol(p, SYMBOL_ORDER[0]);
  assert.equal(first.ok, true);
  assert.equal(first.solved, false);
  activateSymbol(p, SYMBOL_ORDER[1]);
  const last = activateSymbol(p, SYMBOL_ORDER[2]);
  assert.equal(last.ok, true);
  assert.equal(last.solved, true);
  assert.equal(p.solved, true);
  assert.equal(p.symbols.length, 3);

  const again = activateSymbol(p, SYMBOL_ORDER[0]);
  assert.equal(again.solved, true);
  assert.deepEqual(p.symbols, [...SYMBOL_ORDER]);
});

test('erro no meio apaga o progresso parcial', () => {
  const p = createProgress();
  activateSymbol(p, SYMBOL_ORDER[0]);
  const fail = activateSymbol(p, SYMBOL_ORDER[2]);
  assert.equal(fail.reset, true);
  assert.deepEqual(p.symbols, []);
  assert.equal(p.solved, false);
});

test('descobertas são únicas e validadas', () => {
  const p = createProgress();
  assert.equal(addDiscovery(p, 'arvore').added, true);
  assert.equal(addDiscovery(p, 'arvore').added, false);
  assert.equal(addDiscovery(p, 'inexistente').added, false);
  assert.deepEqual(p.discoveries, ['arvore']);
});

test('serialização preserva progresso e restaura prefixo válido', () => {
  const p = createProgress();
  collectEcho(p, 'patio');
  collectEcho(p, 'mirante');
  activateSymbol(p, SYMBOL_ORDER[0]);
  addDiscovery(p, 'mirante');
  const raw = JSON.parse(JSON.stringify(serializeProgress(p)));
  const restored = restoreProgress(raw);
  assert.deepEqual(restored.echoes, ['patio', 'mirante']);
  assert.equal(restored.amber, true);
  assert.equal(restored.form, 'ambar');
  assert.deepEqual(restored.symbols, [SYMBOL_ORDER[0]]);
  assert.deepEqual(restored.discoveries, ['mirante']);

  const dirty = restoreProgress({
    echoes: ['patio', 'falso'], discoveries: ['x', 'sino'],
    symbols: [SYMBOL_ORDER[1], SYMBOL_ORDER[0]], solved: false, amber: false
  });
  assert.deepEqual(dirty.echoes, ['patio']);
  assert.deepEqual(dirty.discoveries, ['sino']);
  assert.deepEqual(dirty.symbols, []);
});

test('progresso corrompido volta ao início', () => {
  const p = restoreProgress(null);
  assert.deepEqual(p.echoes, []);
  assert.equal(p.amber, false);
  assert.equal(p.solved, false);
  assert.equal(p.form, 'aurora');
});
