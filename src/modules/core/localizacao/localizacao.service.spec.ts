import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { AutenticacaoService } from '../../autenticacao/services/autenticacao.service';
import { EnderecoDataSource } from '../../checkout/data/endereco.data.source';
import { LocalizacaoService } from './localizacao.service';

const anuncio = { ativo: true, modo: 'valor_fixo', valorMinimo: 200, freteReferencia: null, percentual: null,
    regiao: { cep: null, uf: 'SP', cidade: null }, motivo: null };

describe('LocalizacaoService', () => {
    let http: HttpTestingController;
    let logado: boolean;
    let enderecos: jasmine.Spy;
    let ip: jasmine.Spy;

    const criar = () => {
        const s = TestBed.inject(LocalizacaoService);
        http = TestBed.inject(HttpTestingController);
        return s;
    };
    const flush = async (s: LocalizacaoService, esperado: string | null) => {
        const p = s.iniciar();
        await new Promise((r) => setTimeout(r, 10));
        if (esperado) http.expectOne((r) => r.url.includes('frete-gratis/anuncio?' + esperado)).flush(anuncio);
        await p;
    };

    beforeEach(() => {
        localStorage.clear();
        logado = false;
        enderecos = jasmine.createSpy().and.returnValue(of([]));
        ip = spyOn(window, 'fetch').and.resolveTo({ json: async () => ({ success: true, country_code: 'BR', region_code: 'SP', postal: '01310-100' }) } as Response);
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting(),
                { provide: AutenticacaoService, useValue: { estaAutenticado: () => logado } },
                { provide: EnderecoDataSource, useValue: { listar: enderecos } }],
        });
    });

    it('logado: usa CEP do endereço principal, sem IP', async () => {
        logado = true;
        enderecos.and.returnValue(of([{ principal: false, cep: '11111-111' }, { principal: true, cep: '64202-020' }]));
        const s = criar();
        await flush(s, 'cep=64202020');
        expect(ip).not.toHaveBeenCalled();
        expect(s.anuncio()?.valorMinimo).toBe(200);
    });

    it('CEP salvo vem antes do IP', async () => {
        localStorage.setItem('localizacao_visitante', JSON.stringify({ cep: '22222222', origem: 'cep', em: Date.now() }));
        const s = criar();
        await flush(s, 'cep=22222222');
        expect(ip).not.toHaveBeenCalled();
    });

    it('CEP salvo vencido (>90 dias) é ignorado', async () => {
        localStorage.setItem('localizacao_visitante', JSON.stringify({ cep: '22222222', origem: 'cep', em: Date.now() - 91 * 86400000 }));
        const s = criar();
        await flush(s, 'cep=01310100');
        expect(ip).toHaveBeenCalled();
    });

    it('IP falhando: pede CEP e não mostra anúncio', async () => {
        ip.and.rejectWith(new Error('timeout'));
        const s = criar();
        await flush(s, null);
        expect(s.precisaCep()).toBeTrue();
        expect(s.anuncio()).toBeNull();
    });

    it('erro da API: sem anúncio; segunda região reaproveita cache', async () => {
        const s = criar();
        const p = s.iniciar();
        await new Promise((r) => setTimeout(r, 10));
        http.expectOne((r) => r.url.includes('cep=01310100')).error(new ProgressEvent('x'));
        await p;
        expect(s.anuncio()).toBeNull();
        await s.iniciar();
        http.expectNone(() => true);
    });

    it('endereço com erro cai pro próximo', async () => {
        logado = true;
        enderecos.and.returnValue(throwError(() => new Error('401')));
        const s = criar();
        await flush(s, 'cep=01310100');
        expect(ip).toHaveBeenCalled();
    });
});
