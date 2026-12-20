import { TestBed } from '@angular/core/testing';
import { CampanhaService } from './campanha.service';

describe('CampanhaService', () => {
    let service: CampanhaService;
    let beacon: jasmine.Spy;

    beforeEach(() => {
        localStorage.clear();
        sessionStorage.clear();
        beacon = jasmine.createSpy('sendBeacon').and.returnValue(true);
        (navigator as any).sendBeacon = beacon;
        service = TestBed.inject(CampanhaService);
    });

    const corpo = async (i = 0) => JSON.parse(await (beacon.calls.argsFor(i)[1] as Blob).text());

    ['campanha', 'campaing', 'campaign'].forEach((p) =>
        it(`captura ?${p}`, () => {
            service.capturar(`/produto/1?${p}=abc_123`);
            expect(service.dadosParaPedido()?.campanhaToken).toBe('abc_123');
            expect(service.dadosParaPedido()?.dispositivoId).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
        }),
    );

    it('token novo substitui e mantém o dispositivo', () => {
        service.capturar('/?campanha=a');
        const id = service.dadosParaPedido()!.dispositivoId;
        service.capturar('/?campanha=b');
        expect(service.dadosParaPedido()).toEqual({ campanhaToken: 'b', dispositivoId: id });
    });

    it('token expira após 30 dias', () => {
        service.capturar('/?campanha=a');
        const c = JSON.parse(localStorage.getItem('campanha_rastreio')!);
        c.em = Date.now() - 31 * 24 * 60 * 60 * 1000;
        localStorage.setItem('campanha_rastreio', JSON.stringify(c));
        expect(service.dadosParaPedido()).toBeUndefined();
    });

    it('sem token não envia', () => {
        service.registrar({ evento: 'visita' });
        window.dispatchEvent(new Event('pagehide'));
        expect(beacon).not.toHaveBeenCalled();
    });

    it('envia eventos em lote no pagehide', async () => {
        service.capturar('/?campanha=a');
        service.registrar({ evento: 'visita' });
        service.registrar({ evento: 'carrinho_add', produtoId: 7, valor: 10 });
        window.dispatchEvent(new Event('pagehide'));
        expect(beacon).toHaveBeenCalledTimes(1);
        expect((await corpo()).eventos.length).toBe(2);
    });

    it('visita só uma vez por sessão, exceto sempre', () => {
        service.capturar('/?campanha=a');
        service.visita();
        service.visita();
        service.visita(true);
        window.dispatchEvent(new Event('pagehide'));
        return corpo().then((c) => expect(c.eventos.length).toBe(2));
    });
});
