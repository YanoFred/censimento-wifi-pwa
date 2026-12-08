import { describe, expect, it } from 'vitest';
import {
  hashPin,
  isValidPinFormat,
  sha256Hex,
  verifyPin,
} from '../../src/domain/security';

describe('security — SHA-256 e PIN locale opzionale', () => {
  it('calcola correttamente vettori noti SHA-256', async () => {
    await expect(sha256Hex('')).resolves.toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
    await expect(sha256Hex('abc')).resolves.toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('valida il formato del PIN (solo 4-6 cifre numeriche)', () => {
    expect(isValidPinFormat('1234')).toBe(true);
    expect(isValidPinFormat('123456')).toBe(true);
    expect(isValidPinFormat('123')).toBe(false);
    expect(isValidPinFormat('1234567')).toBe(false);
    expect(isValidPinFormat('12ab')).toBe(false);
  });

  it('genera hash salato mai in chiaro e verifica correttamente il PIN', async () => {
    const stored = await hashPin('2468');
    expect(stored.startsWith('v1:')).toBe(true);
    expect(stored).not.toContain('2468');

    await expect(verifyPin('2468', stored)).resolves.toBe(true);
    await expect(verifyPin('0000', stored)).resolves.toBe(false);
    await expect(verifyPin('2468', null)).resolves.toBe(false);
  });
});
