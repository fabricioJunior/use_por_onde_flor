import { normalizarTelefoneBr } from './telefone-br';

describe('normalizarTelefoneBr', () => {
    it('normaliza máscara, DDI 55 e celular sem o 9', () => {
        expect(normalizarTelefoneBr('(86) 99999-0000')).toBe('86999990000');
        expect(normalizarTelefoneBr('+55 86 99999-0000')).toBe('86999990000');
        expect(normalizarTelefoneBr('8699990000')).toBe('86999990000');
        expect(normalizarTelefoneBr('(86) 3222-1234')).toBe('8632221234');
    });

    it('rejeita vazio, DDD inexistente e DDI de outro país', () => {
        expect(normalizarTelefoneBr('')).toBeNull();
        expect(normalizarTelefoneBr('(00) 99999-0000')).toBeNull();
        expect(normalizarTelefoneBr('+1 415 555 2671')).toBeNull();
        expect(normalizarTelefoneBr('99999-0000')).toBeNull();
    });
});
