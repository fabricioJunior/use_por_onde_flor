import { OpcaoFreteDto } from './frete.dto';
import { ehMotoboy, prazoFrete, tituloFrete } from './frete.util';

const motoboy: OpcaoFreteDto = { provider: 'motoboy', serviceId: 'motoboy', service: 'Entrega por motoboy', carrier: 'Motoboy', price: 13, deliveryTime: 0 };
const correios: OpcaoFreteDto = { provider: 'melhor-envio', serviceId: '1', service: 'PAC', carrier: 'Correios', price: 20, deliveryTime: 5 };

describe('frete.util', () => {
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
