import { GeolocalizacaoService } from './geolocalizacao.service';

describe('GeolocalizacaoService', () => {
    const service = new GeolocalizacaoService();
    const original = Object.getOwnPropertyDescriptor(navigator, 'geolocation');

    function mockGeo(geo: unknown) {
        Object.defineProperty(navigator, 'geolocation', { value: geo, configurable: true });
    }

    afterEach(() => {
        if (original) {
            Object.defineProperty(navigator, 'geolocation', original);
        } else {
            delete (navigator as any).geolocation;
        }
    });

    it('devolve as coordenadas quando concedida', async () => {
        mockGeo({ getCurrentPosition: (ok: Function) => ok({ coords: { latitude: -3.1, longitude: -41.7 } }) });
        expect(await service.obter()).toEqual({ latitude: -3.1, longitude: -41.7 });
    });

    it('devolve null quando negada', async () => {
        mockGeo({ getCurrentPosition: (_: Function, erro: Function) => erro({ code: 1 }) });
        expect(await service.obter()).toBeNull();
    });

    it('devolve null quando indisponível', async () => {
        mockGeo(undefined);
        expect(await service.obter()).toBeNull();
    });
});
