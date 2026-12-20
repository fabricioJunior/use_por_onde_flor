import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { environment } from '../../../environments/environment';

export interface EventoCampanha {
    evento: 'visita' | 'produto_visto' | 'carrinho_add' | 'checkout_iniciado';
    referenciaId?: number;
    produtoId?: number;
    valor?: number;
}

const CHAVE = 'campanha_rastreio';
const JANELA_MS = 30 * 24 * 60 * 60 * 1000;
const ESPERA_MS = 2500;
const MAX_POR_LOTE = 20;
const PARAMETROS = ['campanha', 'campaing', 'campaign'];

// Rastreio de campanhas (influenciadores/Meta/Google Ads): links com ?campanha=<token> associam o dispositivo ao
// token e os eventos de navegação vão em lote ao backend. Tudo silencioso: falha nunca afeta a página; SSR não faz nada.
// Consentimento: o site não tem banner/estado de consentimento (o Meta Pixel também carrega sem), então não há gate
// além de existir token de campanha. Se um banner for criado, condicione `registrar` ao aceite.
@Injectable({ providedIn: 'root' })
export class CampanhaService {
    private readonly navegador: boolean;
    private fila: EventoCampanha[] = [];
    private timer?: ReturnType<typeof setTimeout>;
    private ouvindo = false;

    constructor(@Inject(PLATFORM_ID) platformId: object) {
        this.navegador = isPlatformBrowser(platformId);
    }

    // Chamar a cada navegação com a URL (ou query string) atual. Um token novo substitui o antigo.
    capturar(url: string): void {
        if (!this.navegador) return;
        try {
            const busca = new URLSearchParams(url.includes('?') ? url.split('?')[1].split('#')[0] : '');
            const token = PARAMETROS.map((p) => busca.get(p)).find((t) => !!t && /^[A-Za-z0-9_-]{1,64}$/.test(t));
            if (!token) return;
            const atual = this.ler();
            if (atual?.token === token) return;
            localStorage.setItem(CHAVE, JSON.stringify({ token, dispositivoId: atual?.dispositivoId ?? novoId(), em: Date.now() }));
            sessionStorage.removeItem(CHAVE);
        } catch {
            // storage bloqueado: sem rastreio
        }
    }

    // Dados pro `finalizar` do checkout; undefined sem token válido.
    dadosParaPedido(): { campanhaToken: string; dispositivoId: string } | undefined {
        const c = this.ler();
        return c ? { campanhaToken: c.token, dispositivoId: c.dispositivoId } : undefined;
    }

    // `visita` só uma vez por sessão do navegador (e sempre que `sempre` = página /links).
    visita(sempre = false): void {
        try {
            if (!this.ler()) return;
            if (!sempre) {
                if (sessionStorage.getItem(CHAVE)) return;
                sessionStorage.setItem(CHAVE, '1');
            }
            this.registrar({ evento: 'visita' });
        } catch {
            // ignora
        }
    }

    registrar(evento: EventoCampanha): void {
        if (!this.navegador || !this.ler()) return;
        this.fila.push(evento);
        if (!this.ouvindo) {
            this.ouvindo = true;
            document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && this.enviar());
            window.addEventListener('pagehide', () => this.enviar());
        }
        clearTimeout(this.timer);
        this.timer = setTimeout(() => this.enviar(), ESPERA_MS);
    }

    private enviar(): void {
        clearTimeout(this.timer);
        const campanha = this.ler();
        if (!campanha || !this.fila.length) return;
        const url = `${environment.serverUrl}/v1/e-commerce/${environment.ecommerceId}/campanhas/eventos`;
        while (this.fila.length) {
            const corpo = JSON.stringify({ token: campanha.token, dispositivoId: campanha.dispositivoId, eventos: this.fila.splice(0, MAX_POR_LOTE) });
            try {
                const blob = new Blob([corpo], { type: 'application/json' });
                if (!navigator.sendBeacon?.(url, blob)) {
                    void fetch(url, { method: 'POST', body: corpo, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => undefined);
                }
            } catch {
                // descartado em silêncio
            }
        }
    }

    private ler(): { token: string; dispositivoId: string; em: number } | undefined {
        if (!this.navegador) return undefined;
        try {
            const c = JSON.parse(localStorage.getItem(CHAVE) ?? 'null');
            return c?.token && Date.now() - c.em < JANELA_MS ? c : undefined;
        } catch {
            return undefined;
        }
    }
}

function novoId(): string {
    const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
    return id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64).padEnd(8, '0');
}
