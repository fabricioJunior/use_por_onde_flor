import { Injectable } from '@angular/core';

export interface Coordenadas {
    latitude: number;
    longitude: number;
}

// Localização do cliente via navegador. Só pede permissão quando chamado (gesto do usuário);
// qualquer falha (negado, indisponível, timeout) devolve null -- o chamador cai no fallback.
@Injectable({ providedIn: 'root' })
export class GeolocalizacaoService {
    async obter(): Promise<Coordenadas | null> {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            return null;
        }
        try {
            const pos = await new Promise<GeolocationPosition>((ok, erro) =>
                navigator.geolocation.getCurrentPosition(ok, erro, { timeout: 10000, maximumAge: 60000 }),
            );
            return { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        } catch {
            return null;
        }
    }
}
