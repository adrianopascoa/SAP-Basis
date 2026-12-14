import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluatePasswordStrength,
  isAllowedCorporateEmail,
  isValidEmail,
} from './authValidation';

test('isValidEmail and isAllowedCorporateEmail validate general format and @softtek.com restriction', () => {
  assert.equal(isValidEmail('francisco.bezerra@softtek.com'), true);
  assert.equal(isValidEmail('usuario@empresa.com.br'), true);
  assert.equal(isValidEmail('invalido-sem-arroba'), false);
  assert.equal(isValidEmail('invalido@sem-dominio'), false);
  assert.equal(isValidEmail(''), false);

  assert.equal(isAllowedCorporateEmail('francisco.bezerra@softtek.com'), true);
  assert.equal(isAllowedCorporateEmail('  Adriano.Pascoa@SOFTTEK.COM  '), true);
  assert.equal(isAllowedCorporateEmail('usuario@gmail.com'), false);
  assert.equal(isAllowedCorporateEmail('usuario@softtek.com.br'), false);
  assert.equal(isAllowedCorporateEmail('usuario@sub.softtek.com'), false);
  assert.equal(isAllowedCorporateEmail('usuario@notsofttek.com'), false);
  assert.equal(isAllowedCorporateEmail('@softtek.com'), false);
  assert.equal(isAllowedCorporateEmail(''), false);
});

test('evaluatePasswordStrength evaluates empty, weak, medium, and strong passwords', () => {
  const emptyEval = evaluatePasswordStrength('');
  assert.equal(emptyEval.strength, 'vazia');

  const weakEval = evaluatePasswordStrength('12345');
  assert.equal(weakEval.strength, 'fraca');

  const mediumEval = evaluatePasswordStrength('Senha123');
  assert.equal(mediumEval.strength, 'media');

  const strongEval = evaluatePasswordStrength('Senha@Forte2026!');
  assert.equal(strongEval.strength, 'forte');
  assert.equal(strongEval.hasMinLength, true);
  assert.equal(strongEval.hasNumber, true);
  assert.equal(strongEval.hasSpecialChar, true);
});
