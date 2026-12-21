import { AnuncioFreteGratis, mensagemFreteGratis } from './frete-gratis-mensagem';

const base: AnuncioFreteGratis = {
    ativo: true, modo: 'percentual_frete', valorMinimo: 269, freteReferencia: 26.9, percentual: 10,
    regiao: { cep: null, uf: 'SP', cidade: null }, motivo: null,
};
const sp = (m: string | null) => m?.replace(/\u00a0/g, ' ');

describe('mensagemFreteGratis', () => {
    it('anuncia valor e UF', () => expect(sp(mensagemFreteGratis(base))).toBe('Frete grátis para compras a partir de R$ 269,00 em SP'));
    it('usa cidade/UF quando houver', () =>
        expect(sp(mensagemFreteGratis({ ...base, regiao: { cep: null, uf: 'SP', cidade: 'Santos' } }))).toContain('em Santos/SP'));
    it('inativo ou nulo não mostra', () => {
        expect(mensagemFreteGratis({ ...base, ativo: false })).toBeNull();
        expect(mensagemFreteGratis(null)).toBeNull();
    });
    it('carrinho: falta e conquistado', () => {
        expect(sp(mensagemFreteGratis(base, 200))).toBe('Faltam R$ 69,00 para frete grátis');
        expect(mensagemFreteGratis(base, 269)).toBe('Você tem frete grátis!');
    });
    it('carrinho vazio mostra anúncio', () => expect(mensagemFreteGratis(base, 0)).toContain('a partir de'));
});
