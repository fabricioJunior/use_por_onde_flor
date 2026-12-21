import { HttpClient } from '@angular/common/http';
import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { firstValueFrom, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AutenticacaoService } from '../../autenticacao/services/autenticacao.service';
import { EnderecoDataSource } from '../../checkout/data/endereco.data.source';
import { CepLocalService } from '../cep/cep-local.service';
import { LocalStorageService } from '../local_storage/local-storage.service';
import { AnuncioFreteGratis } from './frete-gratis-mensagem';

const CHAVE = 'localizacao_visitante';
const VALIDADE_MS = 90 * 24 * 60 * 60 * 1000;

interface Local { cep?: string; uf?: string; origem: 'cep' | 'ip'; em: number }

// Descobre onde o visitante está (endereço da conta > CEP já informado > IP) e busca o anúncio de frete
// grátis da região. Nunca usa GPS/permissão do navegador. Falhas são silenciosas: sem anúncio, sem aviso.
@Injectable({ providedIn: 'root' })
export class LocalizacaoService {
    private http = inject(HttpClient);
    private storage = inject(LocalStorageService);
    private cepLocal = inject(CepLocalService);
    private auth = inject(AutenticacaoService);
    private enderecos = inject(EnderecoDataSource);
    private navegador = isPlatformBrowser(inject(PLATFORM_ID));
    private cache = new Map<string, AnuncioFreteGratis | null>();
    private iniciado?: Promise<void>;

    readonly anuncio = signal<AnuncioFreteGratis | null>(null);
    /** Nenhuma fonte automática deu resultado: o aviso pede o CEP. */
    readonly precisaCep = signal(false);

    // Idempotente: a primeira chamada resolve a localização, as outras reaproveitam.
    iniciar(): Promise<void> {
        if (!this.navegador) return Promise.resolve();
        return (this.iniciado ??= this.resolver());
    }

    async definirCep(cep: string): Promise<void> {
        const digitos = cep.replace(/\D/g, '');
        if (digitos.length !== 8) return;
        this.cepLocal.salvar(digitos);
        this.guardar({ cep: digitos, origem: 'cep', em: Date.now() });
        this.precisaCep.set(false);
        await this.buscar({ cep: digitos });
    }

    private async resolver(): Promise<void> {
        try {
            const local = (await this.doEndereco()) ?? this.doCepSalvo() ?? (await this.doIp());
            if (!local) {
                this.precisaCep.set(true);
                return;
            }
            await this.buscar(local);
        } catch {
            // sem aviso
        }
    }

    private async doEndereco(): Promise<Pick<Local, 'cep' | 'uf'> | null> {
        try {
            if (!this.auth.estaAutenticado()) return null;
            const lista = await firstValueFrom(this.enderecos.listar());
            const e = lista.find((x) => x.principal) ?? lista[0];
            const cep = (e?.cep ?? '').replace(/\D/g, '');
            return cep.length === 8 ? { cep } : e?.uf ? { uf: e.uf } : null;
        } catch {
            return null;
        }
    }

    private doCepSalvo(): Pick<Local, 'cep' | 'uf'> | null {
        const l = this.lerSalvo();
        if (l) return { cep: l.cep, uf: l.uf };
        const cep = this.cepLocal.cep();
        return cep ? { cep } : null;
    }

    // Único ponto que envia o IP do visitante a um terceiro (ipwho.is) -- LGPD. Roda uma vez por
    // navegador (resultado fica em localStorage: só CEP/UF, nunca o IP). Trocar de provedor = mexer só aqui.
    // Resposta: { success, country_code, region_code: 'SP', city, postal: '01310-100' }.
    private async doIp(): Promise<Pick<Local, 'cep' | 'uf'> | null> {
        try {
            const r = await fetch('https://ipwho.is/?fields=success,country_code,region_code,postal', {
                signal: AbortSignal.timeout(3000),
            });
            const d = await r.json();
            if (!d?.success || d.country_code !== 'BR') return null;
            const cep = String(d.postal ?? '').replace(/\D/g, '');
            const uf = /^[A-Z]{2}$/.test(d.region_code ?? '') ? (d.region_code as string) : undefined;
            const local = { cep: cep.length === 8 ? cep : undefined, uf };
            if (!local.cep && !uf) return null;
            this.guardar({ ...local, origem: 'ip', em: Date.now() });
            return local;
        } catch {
            return null;
        }
    }

    private async buscar(local: Pick<Local, 'cep' | 'uf'>): Promise<void> {
        const chave = local.cep ?? local.uf ?? '';
        if (!this.cache.has(chave)) {
            this.cache.set(chave, await this.consultar(local));
        }
        this.anuncio.set(this.cache.get(chave) ?? null);
    }

    private async consultar(local: Pick<Local, 'cep' | 'uf'>): Promise<AnuncioFreteGratis | null> {
        try {
            const q = local.cep ? `cep=${local.cep}` : `uf=${local.uf}`;
            const url = `${environment.serverUrl}/v1/e-commerce/${environment.ecommerceId}/frete-gratis/anuncio?${q}`;
            return await firstValueFrom(this.http.get<AnuncioFreteGratis>(url).pipe(timeout(5000)));
        } catch {
            return null;
        }
    }

    private lerSalvo(): Local | null {
        try {
            const l = this.storage.get<Local>(CHAVE);
            return l && Date.now() - l.em < VALIDADE_MS && (l.cep || l.uf) ? l : null;
        } catch {
            return null;
        }
    }

    private guardar(l: Local): void {
        void this.storage.set(CHAVE, l);
    }
}
