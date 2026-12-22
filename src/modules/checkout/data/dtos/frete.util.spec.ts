import { OpcaoFreteDto } from './frete.dto';
import { aplicarFreteAlterado, interpretarFreteAlterado, mensagemFreteAlterado, ehMotoboy, entregaACombinar, prazoFrete, precoFrete, tituloFrete } from './frete.util';

const motoboy: OpcaoFreteDto = { provider: 'motoboy', serviceId: 'motoboy', service: 'Entrega por motoboy', carrier: 'Motoboy', price: 13, deliveryTime: 0 };
const correios: OpcaoFreteDto = { provider: 'melhor-envio', serviceId: '1', service: 'PAC', carrier: 'Correios', price: 20, deliveryTime: 5 };

describe('frete.util', () => {
    it('entrega a combinar só com flag ligada e sem frete escolhido', () => {
        expect(entregaACombinar(true, null)).toBeTrue();
        expect(entregaACombinar(true, correios)).toBeFalse();
        expect(entregaACombinar(false, null)).toBeFalse();
    });

    it('identifica motoboy', () => {
        expect(ehMotoboy(motoboy)).toBeTrue();
        expect(ehMotoboy(correios)).toBeFalse();
        expect(ehMotoboy(null)).toBeFalse();
    });

    it('prazo 0 vira mesmo dia; demais em dias úteis', () => {
        expect(prazoFrete(motoboy)).toBe('mesmo dia');
        expect(prazoFrete(correios)).toBe('5 dias úteis');
        expect(prazoFrete({ ...correios, customDeliveryTime: 2 })).toBe('2 dias úteis');
    });

    it('título', () => {
        expect(tituloFrete(motoboy)).toBe('Entrega por motoboy');
        expect(tituloFrete(correios)).toBe('Correios - PAC');
    });
});

describe('precoFrete', () => {
    const base = { provider: 'x', serviceId: '1', service: 's', carrier: 'c', price: 0, deliveryTime: 1 };
    it('grátis cobra 0 mesmo com customPrice', () => {
        expect(precoFrete({ ...base, freteGratis: true, precoOriginal: 20, customPrice: 20 })).toBe(0);
    });
    it('pago usa customPrice ?? price', () => {
        expect(precoFrete({ ...base, price: 10 })).toBe(10);
        expect(precoFrete({ ...base, price: 10, customPrice: 8 })).toBe(8);
    });

    describe('frete alterado (409)', () => {
        const corpo = { code: 'FRETE_ALTERADO', freteAtual: 25, freteInformado: 20, freteGratis: false, precoOriginal: null };

        it('interpreta só 409 FRETE_ALTERADO', () => {
            expect(interpretarFreteAlterado({ status: 409, error: corpo })).toEqual({ freteAtual: 25, freteInformado: 20, freteGratis: false, precoOriginal: null });
            expect(interpretarFreteAlterado({ status: 409, error: { ...corpo, code: 'OUTRO' } })).toBeNull();
            expect(interpretarFreteAlterado({ status: 400, error: corpo })).toBeNull();
        });

        it('mensagem dos 3 casos', () => {
            const a = interpretarFreteAlterado({ status: 409, error: corpo })!;
            expect(mensagemFreteAlterado(a)).toContain('mudou de');
            expect(mensagemFreteAlterado({ ...a, freteAtual: 0, freteGratis: true })).toContain('frete grátis!');
            expect(mensagemFreteAlterado({ ...a, freteInformado: 0 })).toContain('não vale mais');
        });

        it('opção atualizada reenvia preço novo', () => {
            const a = interpretarFreteAlterado({ status: 409, error: corpo })!;
            expect(precoFrete(aplicarFreteAlterado({ ...correios, customPrice: 18 }, a))).toBe(25);
            expect(aplicarFreteAlterado(correios, a).price).toBe(25);
        });
    });
});
