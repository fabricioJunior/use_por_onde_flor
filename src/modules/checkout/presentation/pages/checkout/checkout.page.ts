import { FreteGratisAvisoComponent } from "../../../../core/localizacao/frete-gratis-aviso.component";
import { CommonModule } from "@angular/common";
import { Component, OnDestroy, OnInit, ViewChild, computed, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { ClipboardModule } from "@angular/cdk/clipboard";
import { NgxMaskDirective, provideNgxMask } from "ngx-mask";
import { cpf } from "cpf-cnpj-validator";
import { debounceTime, distinctUntilChanged, map, firstValueFrom } from "rxjs";
import { CarrinhoFacadeService } from "../../../../carrinho/services/carrinho.facade.service";
import { CarrinhoDataSource } from "../../../../carrinho/data/carrinho.data.source";
import { CarrinhoItemViewDto } from "../../../../carrinho/data/dtos/carrinho-item-view.dto";
import { AutenticacaoService } from "../../../../autenticacao/services/autenticacao.service";
import { LocalStorageService } from "../../../../core/local_storage/local-storage.service";
import { UsuarioDto } from "../../../../autenticacao/data/dto/usuario.dto";
import { LojaDataSource } from "../../../../loja/data/loja.data.source";
import { CheckoutDataSource } from "../../../data/checkout.data.source";
import { EnderecoDataSource } from "../../../data/endereco.data.source";
import { EnderecoDto } from "../../../data/dtos/endereco.dto";
import { CheckoutCobrancaDto, ModalidadeEntregaPedido } from "../../../data/dtos/checkout.dto";
import { CepLocalService } from "../../../../core/cep/cep-local.service";
import { OpcaoFreteDto } from "../../../data/dtos/frete.dto";
import { aplicarFreteAlterado, ehMotoboy, entregaACombinar, interpretarFreteAlterado, mensagemFreteAlterado, prazoFrete, precoFrete, tituloFrete } from "../../../data/dtos/frete.util";
import { Coordenadas, GeolocalizacaoService } from "../../../../core/geolocalizacao/geolocalizacao.service";
import { ButtonComponent } from "../../../../loja/presentation/components/ui/button/button.component";
import { HeaderComponent } from "../../../../loja/presentation/components/header/header.component";
import { PedidosService } from "../../../../pedidos/services/pedidos.service";
import { descricaoVariacao } from "../../../../loja/presentation/utils/variacao-apresentacao.util";
import { FilledButtonComponent } from "../../../../core/common_components/filled.button.component";
import { PofLoaderComponent } from "../../../../core/common_components/pof_loader/pof.loader.component";
import { CampanhaService } from "../../../../core/campanha/campanha.service";
import { MetaPixelService } from "../../../../core/meta-pixel/meta-pixel.service";
import { ConfirmarContatoComponent, FonteContato } from "../../../../core/common_components/confirmar_contato/confirmar-contato.component";
import { telefoneBrValidator } from "../../../../core/telefone-br";
import { ContatoDataSource } from "../../../data/contato.data.source";

const CEP_VALIDO = /^\d{5}-?\d{3}$/;
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cpfValidator(control: { value: string }) {
    if (!control.value) {
        return null;
    }
    return cpf.isValid(control.value) ? null : { cpfInvalido: true };
}

@Component({
    selector: 'checkout-page',
    standalone: true,
    imports: [FreteGratisAvisoComponent, CommonModule, RouterLink, ReactiveFormsModule, FormsModule, NgxMaskDirective, ClipboardModule, ButtonComponent, HeaderComponent, FilledButtonComponent, PofLoaderComponent, ConfirmarContatoComponent],
    templateUrl: './checkout.page.html',
    styleUrl: './checkout.page.css',
    providers: [provideNgxMask()],
})
export class CheckoutPage implements OnInit, OnDestroy {
    descricaoVariacao = descricaoVariacao;
    loading = signal(true);
    finalizando = signal(false);
    erro = signal('');
    lojaFechada = signal(false);
    itens = signal<CarrinhoItemViewDto[]>([]);
    // Regras/condições de troca das promoções ativas nos itens da sacola, uma por promoção
    // distinta (dedupe por texto -- 2 itens na mesma promoção não duplicam o aviso).
    avisosPromocao = computed(() => {
        const vistos = new Set<string>();
        const avisos: string[] = [];
        for (const item of this.itens()) {
            const regra = item.promocaoRegras?.trim();
            if (regra && !vistos.has(regra)) {
                vistos.add(regra);
                avisos.push(regra);
            }
        }
        return avisos;
    });
    // Presente quando veio do botão "Comprar agora" (ver LojaReferenciaPage/ProdutoCardComponent) --
    // nesse caso `itens` não vem do carrinho persistido, é só esse produto, e o carrinho salvo da
    // pessoa não deve ser tocado (nem lido, nem limpo) no finalizar().
    private compraDireta: { produtoId: number; quantidade: number } | null = null;
    enderecos = signal<EnderecoDto[]>([]);
    enderecoSelecionadoId = signal<number | null>(null);
    mostrarNovoEndereco = signal(false);
    resposta = signal<{ pedidoId: number; cobranca?: CheckoutCobrancaDto; tokenAcesso?: string; expiraReservaEm?: string } | null>(null);
    // Contagem regressiva pro Pix (RESERVA_ESTOQUE_TTL_MINUTOS, ver resposta.expiraReservaEm) --
    // atualizada a cada segundo por um único setInterval (this.timerPagamento) que também dispara
    // o polling de confirmação de pagamento e, ao zerar, cancela o pedido e volta pra sacola.
    segundosRestantes = signal<number | null>(null);
    private timerPagamento?: ReturnType<typeof setInterval>;
    private expiraEmMs?: number;
    private expirandoPedido = false;
    private pedirLocalizacaoPorWhats = false;
    // Referência da popup de checkout hospedado (InfinityPay/cartão, ver finalizar()) -- fechamos
    // nós mesmos quando o pagamento confirma ou o timer expira, "noopener" não impede isso porque
    // a referência é nossa (do lado que abriu), só bloqueia a popup de nos acessar de volta.
    private popupPagamento: Window | null = null;
    // Preenchido só quando o checkout falha por estoque indisponível E é compra de 1 produto só
    // (compraDireta ou carrinho com 1 item) -- mensagem específica (esgotado x em pagamento) em vez
    // do erro genérico, ver finalizar().
    itemIndisponivel = signal<{ produtoId: number; status: 'esgotado' | 'em_pagamento' } | null>(null);
    avisoEmail = signal('');
    avisoEnviando = signal(false);
    avisoEnviado = signal(false);
    verificandoPagamento = signal(false);
    pagamentoNaoConfirmado = signal(false);
    cotandoPreco = signal(false);
    // Cupons: só viram "aplicados" depois que /cotar confirma desconto (ver aplicarCupom); os mesmos códigos
    // vão no finalizar e o backend revalida. Vários só somam se forem cumulativos (backend decide).
    codigoCupomDigitado = '';
    cuponsAplicados = signal<{ codigo: string; desconto?: number }[]>([]);
    cupomMensagem = signal('');
    // Cupons que a loja quer oferecer e que dão desconto a este cliente (o backend decide).
    cuponsDisponiveis = signal<{ codigo: string; desconto?: number }[]>([]);
    // Só feedback visual do botão "Copiar código" (cdkCopyToClipboard já faz a cópia de verdade) --
    // volta ao texto original depois de um tempo pra não ficar "Código copiado" pra sempre.
    codigoPixCopiado = signal(false);

    autenticado: boolean;
    // Cadastro feito pelo proprio site sempre exige e-mail (ver InformacoesContatoComponent) --
    // conta autenticada sem e-mail valido so acontece por dado vindo de outra origem (loja
    // fisica/PDV, sem essa validacao). Backend ignora `cliente` do payload quando autenticado
    // (usa sempre a pessoa do token, ver EcommerceCheckoutService.checkout), entao a unica forma
    // de garantir e-mail valido pro gateway de pagamento e' bloquear aqui antes de seguir --
    // mudar o e-mail da conta exige o fluxo de verificacao (fora do escopo do checkout).
    emailContaAusente = false;
    // Cliente logado: dados de contato conferidos (telefone/e-mail válidos) na tela -- sem isso o código da InfinityPay não chega.
    contatoConfirmado = signal(false);
    @ViewChild(ConfirmarContatoComponent) contato?: ConfirmarContatoComponent;
    fonteContato: FonteContato = {
        carregar: () => firstValueFrom(this.contatoDataSource.buscar()),
        salvar: async (dados) => {
            const salvo = await firstValueFrom(this.contatoDataSource.atualizar(dados));
            this.atualizarUsuarioDaSessao(dados.nome, dados.email, dados.telefone);
            return salvo;
        },
    };

    opcoesFrete = signal<OpcaoFreteDto[]>([]);
    freteSelecionado = signal<OpcaoFreteDto | null>(null);
    aceitaEntregaSemFrete = signal(false);
    carregandoFrete = signal(false);
    erroFrete = signal('');
    private ultimaCotacao = '';
    prazoFrete = prazoFrete;
    tituloFrete = tituloFrete;
    precoFrete = precoFrete;
    ehMotoboy = ehMotoboy;
    retornoEntregador = signal(false);
    localizacao = signal<Coordenadas | null>(null);
    // true depois de tentar e não conseguir (negado/indisponível) -- mostra a orientação do WhatsApp.
    localizacaoFalhou = signal(false);
    obtendoLocalizacao = signal(false);

    freteACombinar = computed(() => entregaACombinar(this.aceitaEntregaSemFrete(), this.freteSelecionado()));

    valorFrete = computed(() => {
        const frete = this.freteSelecionado();
        return frete ? precoFrete(frete) : 0;
    });

    subtotalItens = computed(() =>
        this.itens().reduce((soma, item) => soma + (item.valorPromocional ?? item.valor ?? 0) * (item.quantidade ?? 0), 0),
    );

    total = computed(() => this.subtotalItens() + this.valorFrete());

    clienteForm: ReturnType<FormBuilder['group']>;
    enderecoForm: ReturnType<FormBuilder['group']>;

    entregaDisponivel = true;

    modalidadeEntrega = signal<ModalidadeEntregaPedido>('retirada');
    // Exibido abaixo do seletor de modalidade quando "Retirar na loja" está selecionado (ver
    // apollo-api EcommerceService.findBrandingPublico).
    enderecoLoja = signal<{ logradouro?: string; numero?: string; bairro?: string; municipio?: string; uf?: string; cep?: string } | null>(null);
    enderecoLojaFormatado = computed(() => {
        const e = this.enderecoLoja();
        if (!e) {
            return '';
        }
        const linha1 = [e.logradouro, e.numero].filter(Boolean).join(', ');
        const linha2 = [e.bairro, e.municipio && e.uf ? `${e.municipio}/${e.uf}` : e.municipio].filter(Boolean).join(' - ');
        return [linha1, linha2].filter(Boolean).join(' - ');
    });

    formasPagamento = signal<{ formaDePagamentoId: number; descricao: string; provider?: string }[]>([]);
    formaPagamentoSelecionadaId = signal<number | null>(null);

    constructor(
        private formBuilder: FormBuilder,
        private carrinhoFacadeService: CarrinhoFacadeService,
        private carrinhoDataSource: CarrinhoDataSource,
        private autenticacaoService: AutenticacaoService,
        private localStorageService: LocalStorageService,
        private lojaDataSource: LojaDataSource,
        private checkoutDataSource: CheckoutDataSource,
        private enderecoDataSource: EnderecoDataSource,
        private pedidosService: PedidosService,
        private http: HttpClient,
        public router: Router,
        private metaPixel: MetaPixelService,
        private campanha: CampanhaService,
        private cepLocal: CepLocalService,
        private contatoDataSource: ContatoDataSource,
        private geolocalizacao: GeolocalizacaoService,
    ) {
        this.autenticado = this.autenticacaoService.estaAutenticado();
        if (this.autenticado) {
            const pessoa = this.localStorageService.get<UsuarioDto>('usuario_da_sessao') as UsuarioDto | null;
            this.emailContaAusente = !EMAIL_VALIDO.test(pessoa?.email ?? '');
        }

        // getCurrentNavigation() só existe durante a navegação em si -- precisa ler aqui no
        // constructor, no ngOnInit já voltaria null.
        const state = this.router.getCurrentNavigation()?.extras?.state as { produtoId?: number; quantidade?: number } | undefined;
        if (state?.produtoId != null && state.quantidade != null) {
            this.compraDireta = { produtoId: state.produtoId, quantidade: state.quantidade };
        }

        this.clienteForm = this.formBuilder.group({
            nome: ['', Validators.required],
            documento: ['', [Validators.required, cpfValidator]],
            email: ['', [Validators.required, Validators.email]],
            telefone: ['', [Validators.required, telefoneBrValidator]],
        });

        this.enderecoForm = this.formBuilder.group({
            cep: [''],
            logradouro: ['', Validators.required],
            numero: ['', Validators.required],
            complemento: [''],
            bairro: ['', Validators.required],
            municipio: ['', Validators.required],
            uf: ['', Validators.required],
        });

        // Cupom de primeira compra depende do CPF: digitou ou trocou o CPF, revalida os cupons.
        this.clienteForm.get('documento')!.valueChanges
            .pipe(debounceTime(600), map(() => this.documentoVisitante()), distinctUntilChanged())
            .subscribe(() => void this.atualizarPrecosPorFormaPagamento(this.formaPagamentoSelecionadaId() ?? undefined));

        // Só recalcula quando o CEP muda de verdade (não em toda tecla de logradouro/número/etc) --
        // evita chamada à toa a cada alteração irrelevante do formulário.
        // Cotação também depende de bairro/cidade/UF (motoboy); a chave em calcularFrete evita
        // recotar (e loop) quando nada relevante mudou.
        this.enderecoForm.valueChanges
            .pipe(debounceTime(600))
            .subscribe(() => this.calcularFrete());

        this.enderecoForm.get('cep')!.valueChanges
            .pipe(debounceTime(600), distinctUntilChanged())
            .subscribe((cep) => this.preencherEnderecoPorCep(cep));
    }

    // ViaCEP -- direto do browser (sem passar pela nossa API), mesmo padrão de urls externas já
    // aceito pelo ApiBaseUrlInterceptor (bypassa quando a url contém "http"). Só preenche
    // logradouro/bairro/município/UF -- número/complemento continuam livres pro cliente digitar.
    // Silencioso em qualquer falha (CEP incompleto, não encontrado, API fora do ar): cliente
    // sempre pode preencher manualmente, isso é só uma ajuda.
    private async preencherEnderecoPorCep(cepBruto: string | null | undefined): Promise<void> {
        const cep = (cepBruto ?? '').replace(/\D/g, '');
        if (cep.length !== 8) {
            return;
        }

        try {
            const resultado = await firstValueFrom(this.http.get<{
                erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string;
            }>(`https://viacep.com.br/ws/${cep}/json/`));

            if (resultado.erro) {
                return;
            }

            this.enderecoForm.patchValue({
                logradouro: resultado.logradouro || this.enderecoForm.get('logradouro')!.value,
                bairro: resultado.bairro || this.enderecoForm.get('bairro')!.value,
                municipio: resultado.localidade || this.enderecoForm.get('municipio')!.value,
                uf: resultado.uf || this.enderecoForm.get('uf')!.value,
            });
        } catch (error) {
            console.error('Erro ao buscar endereço pelo CEP', error);
        }
    }

    async ngOnInit(): Promise<void> {
        if (typeof document !== 'undefined') {
            document.addEventListener('visibilitychange', this.onVisibilityChange);
        }

        this.loading.set(true);
        try {
            // Chamadas separadas: falha em status() (ex: loja sem caixa configurado) não pode
            // esconder os itens da sacola, que vêm de uma fonte totalmente independente.
            let itens = this.compraDireta
                ? await this.carregarItemCompraDireta(this.compraDireta)
                : await this.carrinhoFacadeService.listar();

            // Carrinho persistido (logado) pode ter item que ficou sem saldo desde que foi
            // adicionado -- valida e remove antes de deixar seguir pro pagamento, em vez de só
            // descobrir no 400 do POST /checkout.
            // Não remove mais sozinho (ver CarrinhoService.validar no apollo-api) -- se tem item
            // indisponível, manda de volta pra sacola (já mostra linha vermelha + motivo lá, ver
            // CarrinhoPage) em vez de deixar seguir pro pagamento com a sacola desatualizada.
            if (this.autenticado && !this.compraDireta) {
                const { itensIndisponiveis } = await firstValueFrom(this.carrinhoDataSource.validar());
                if (itensIndisponiveis.length > 0) {
                    this.router.navigate(['/carrinho']);
                    return;
                }
            }

            this.itens.set(itens);

            // InitiateCheckout: o cliente chegou ao checkout com itens. (Não é compra: Purchase só sai depois
            // que o backend confirma o pagamento.)
            this.campanha.registrar({
                evento: 'checkout_iniciado',
                valor: itens.reduce((soma, item) => soma + (item.valorPromocional ?? item.valor ?? 0) * (item.quantidade ?? 0), 0),
            });
            void this.metaPixel.initiateCheckout(
                itens.map((item) => ({ produtoId: item.produtoId!, quantidade: item.quantidade ?? 0, valor: item.valorPromocional ?? item.valor ?? 0 })),
            );

            try {
                const status = await firstValueFrom(this.lojaDataSource.status());
                this.lojaFechada.set(!status.aberto);
            } catch (statusError) {
                console.error('Erro ao consultar status da loja', statusError);
                this.lojaFechada.set(false);
            }

            try {
                const formas = await firstValueFrom(this.lojaDataSource.formaPagamento());
                this.formasPagamento.set(formas);
                if (formas.length === 1) {
                    this.formaPagamentoSelecionadaId.set(formas[0].formaDePagamentoId);
                }
                // Cota já na entrada: é a cotação que traz os cupons disponíveis.
                await this.atualizarPrecosPorFormaPagamento(this.formaPagamentoSelecionadaId() ?? undefined);
            } catch (formaPagamentoError) {
                console.error('Erro ao consultar formas de pagamento', formaPagamentoError);
                this.formasPagamento.set([]);
            }

            try {
                const branding = await firstValueFrom(this.lojaDataSource.branding());
                this.enderecoLoja.set(branding.endereco ?? null);
                this.aceitaEntregaSemFrete.set(branding.aceitaEntregaSemFrete === true);
            } catch (brandingError) {
                console.error('Erro ao consultar endereço da loja', brandingError);
                this.enderecoLoja.set(null);
            }

            if (this.autenticado) {
                const pessoa = this.localStorageService.get<UsuarioDto>('usuario_da_sessao') as UsuarioDto | null;
                if (pessoa?.id) {
                    const enderecos = await firstValueFrom(this.enderecoDataSource.listar());
                    this.enderecos.set(enderecos);
                    const principal = enderecos.find((endereco) => endereco.principal) ?? enderecos[0];
                    if (principal?.id) {
                        this.enderecoSelecionadoId.set(principal.id);
                    } else {
                        this.mostrarNovoEndereco.set(true);
                    }
                }
            }
        } catch (error) {
            console.error('Erro ao preparar checkout', error);
            this.erro.set('Não foi possível carregar os dados do checkout.');
        } finally {
            this.loading.set(false);
        }
    }

    private async carregarItemCompraDireta(compra: { produtoId: number; quantidade: number }): Promise<CarrinhoItemViewDto[]> {
        const detalhe = await firstValueFrom(this.lojaDataSource.produto(compra.produtoId));
        return [{ ...detalhe, quantidade: compra.quantidade }];
    }

    selecionarModalidade(modalidade: ModalidadeEntregaPedido): void {
        this.modalidadeEntrega.set(modalidade);

        if (modalidade === 'retirada') {
            this.opcoesFrete.set([]);
            this.freteSelecionado.set(null);
            this.erroFrete.set('');
            return;
        }

        const salvo = this.cepLocal.cep();
        if (this.mostrarNovoEndereco() && salvo && !this.enderecoForm.get('cep')!.value) {
            this.enderecoForm.get('cep')!.setValue(`${salvo.slice(0, 5)}-${salvo.slice(5)}`);
        }

        this.calcularFrete();
    }

    selecionarEndereco(endereco: EnderecoDto): void {
        this.enderecoSelecionadoId.set(endereco.id!);
        this.calcularFrete();
    }

    selecionarFrete(opcao: OpcaoFreteDto): void {
        this.freteSelecionado.set(opcao);
    }

    // Marcar/desmarcar muda o adicional de retorno -> recota (a opção selecionada é refeita).
    alternarRetorno(marcado: boolean): void {
        this.retornoEntregador.set(marcado);
        this.calcularFrete();
    }

    async compartilharLocalizacao(): Promise<void> {
        this.obtendoLocalizacao.set(true);
        const coords = await this.geolocalizacao.obter();
        this.localizacao.set(coords);
        this.localizacaoFalhou.set(!coords);
        this.obtendoLocalizacao.set(false);
    }

    /** Só dígitos, no formato 00000-000 (mesma máscara da página do produto). */
    mascararCep(evento: Event): void {
        const digitos = (evento.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 8);
        this.enderecoForm.get('cep')!.setValue(digitos.length > 5 ? `${digitos.slice(0, 5)}-${digitos.slice(5)}` : digitos);
    }

    // Endereço em uso: formulário (guest/novo endereço) ou endereço salvo selecionado.
    private enderecoAtual(): { cep?: string; bairro?: string; municipio?: string; uf?: string } {
        if (this.mostrarNovoEndereco() || !this.autenticado) {
            return this.enderecoForm.getRawValue();
        }
        return this.enderecos().find((endereco) => endereco.id === this.enderecoSelecionadoId()) ?? {};
    }

    private async calcularFrete(): Promise<void> {
        if (this.modalidadeEntrega() !== 'entrega') {
            return;
        }
        const endereco = this.enderecoAtual();
        const cep = (endereco.cep ?? '').trim();
        const bairro = (endereco.bairro ?? '').trim() || undefined;
        const cidade = (endereco.municipio ?? '').trim() || undefined;
        const uf = (endereco.uf ?? '').trim() || undefined;
        const retornoEntregador = this.retornoEntregador();
        this.erroFrete.set('');

        if (!CEP_VALIDO.test(cep)) {
            // Sem isto, voltar ao último CEP cotado cai no "mesmo CEP" abaixo e o frete nunca reaparece.
            this.ultimaCotacao = '';
            this.opcoesFrete.set([]);
            this.freteSelecionado.set(null);
            return;
        }

        this.cepLocal.salvar(cep);

        // Forma de pagamento e cupom mudam o subtotal, e com ele o frete grátis.
        const formaDePagamentoId = this.formaPagamentoSelecionadaId() ?? undefined;
        const codigosCupom = this.codigosAplicados();
        const documento = codigosCupom ? this.documentoVisitante() : undefined;
        const chave = [cep, bairro, cidade, uf, retornoEntregador, formaDePagamentoId, codigosCupom, documento].join('|');
        if (chave === this.ultimaCotacao) {
            return;
        }
        this.ultimaCotacao = chave;

        if (this.itens().length === 0) {
            return;
        }

        this.carregandoFrete.set(true);
        const anterior = this.freteSelecionado()?.serviceId;
        this.freteSelecionado.set(null);
        try {
            const opcoes = await firstValueFrom(this.checkoutDataSource.cotarFrete({
                itens: this.itens().map((item) => ({ produtoId: item.produtoId!, quantidade: item.quantidade! })),
                cepDestino: cep,
                bairro,
                cidade,
                uf,
                retornoEntregador: retornoEntregador || undefined,
                formaDePagamentoId,
                codigosCupom,
                documento,
            }));
            // Resposta de uma cotação já substituída (troca rápida de forma/cupom): descarta.
            if (chave !== this.ultimaCotacao) {
                return;
            }
            this.opcoesFrete.set(opcoes);
            if (!opcoes.some(ehMotoboy)) {
                this.retornoEntregador.set(false);
                this.ultimaCotacao = '';
            }
            const mantida = opcoes.find((o) => o.serviceId === anterior);
            if (mantida) {
                this.freteSelecionado.set(mantida);
            } else if (opcoes.length === 1) {
                this.freteSelecionado.set(opcoes[0]);
            } else if (opcoes.length === 0) {
                this.erroFrete.set('Nenhuma opção de entrega para esse CEP. Fale com a gente pelo WhatsApp.');
            }
        } catch (error) {
            console.error('Erro ao cotar frete', error);
            this.opcoesFrete.set([]);
            this.erroFrete.set('Não foi possível calcular o frete pra esse CEP. Tente novamente.');
        } finally {
            this.carregandoFrete.set(false);
        }
    }

    formatarPreco(valor: number | undefined): string {
        return (valor ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    }

    marcarCodigoPixCopiado(): void {
        this.codigoPixCopiado.set(true);
        setTimeout(() => this.codigoPixCopiado.set(false), 3000);
    }

    formatarTempoRestante(segundos: number): string {
        const minutos = Math.floor(segundos / 60);
        const resto = segundos % 60;
        return `${minutos}:${resto.toString().padStart(2, '0')}`;
    }

    private montarEnderecoInline() {
        const valores = this.enderecoForm.getRawValue();
        return {
            principal: true,
            tipoEndereco: 'Residencial' as const,
            cep: valores.cep ?? undefined,
            logradouro: valores.logradouro ?? undefined,
            numero: valores.numero ?? undefined,
            complemento: valores.complemento ?? undefined,
            bairro: valores.bairro ?? undefined,
            municipio: valores.municipio ?? undefined,
            uf: (valores.uf as any) ?? undefined,
        };
    }

    podeFinalizar(): boolean {
        return this.pendencias().length === 0 && !this.cotandoPreco();
    }

    private static readonly LABEL_CAMPO: Record<string, string> = {
        nome: 'Nome completo',
        documento: 'CPF',
        email: 'E-mail',
        telefone: 'Telefone',
        logradouro: 'Logradouro',
        numero: 'Número',
        bairro: 'Bairro',
        municipio: 'Cidade',
        uf: 'UF',
    };

    // Reaproveitada pelo botão (desabilita) e pela lista de avisos (explica o que falta) -- mesma
    // regra em um lugar só, senão os dois podem divergir silenciosamente.
    private atualizarUsuarioDaSessao(nome: string, email: string, telefone: string) {
        const usuario = this.localStorageService.get<UsuarioDto>('usuario_da_sessao') as UsuarioDto | null;
        if (usuario) {
            this.localStorageService.set('usuario_da_sessao', { ...usuario, nome, email, telefone });
        }
        this.emailContaAusente = false;
    }

    pendencias(): string[] {
        if (this.itens().length === 0 || this.lojaFechada()) {
            return [];
        }

        const pendencias: string[] = [];

        if (!this.autenticado) {
            pendencias.push(...this.camposInvalidos(this.clienteForm));
        } else if (!this.contatoConfirmado()) {
            pendencias.push('Confira seus dados de contato (telefone com DDD e e-mail válidos) para continuar.');
        }

        if (this.modalidadeEntrega() === 'entrega') {
            if (this.mostrarNovoEndereco() || !this.autenticado) {
                pendencias.push(...this.camposInvalidos(this.enderecoForm));
            } else if (this.enderecoSelecionadoId() == null) {
                pendencias.push('Selecione um endereço de entrega.');
            }
            if (!this.freteSelecionado() && !this.aceitaEntregaSemFrete()) {
                pendencias.push('Selecione uma opção de frete.');
            }
        }

        if (this.formasPagamento().length > 1 && this.formaPagamentoSelecionadaId() == null) {
            pendencias.push('Selecione uma forma de pagamento.');
        }

        return pendencias;
    }

    async selecionarFormaPagamento(formaDePagamentoId: number): Promise<void> {
        this.formaPagamentoSelecionadaId.set(formaDePagamentoId);
        await this.atualizarPrecosPorFormaPagamento(formaDePagamentoId);
    }

    // Desconto de promoção pode variar por forma de pagamento (restringirFormasPagamento/override
    // em promocao_forma_pagamento, ver EcommerceCheckoutService.montarItensComDesconto) -- recotar
    // sempre que a escolha mudar, senão o valor exibido não bate com o que o backend vai cobrar.
    private async atualizarPrecosPorFormaPagamento(formaDePagamentoId?: number): Promise<void> {
        if (this.itens().length === 0) {
            return;
        }
        this.cotandoPreco.set(true);
        try {
            const cotacao = await firstValueFrom(this.checkoutDataSource.cotar({
                itens: this.itens().map((item) => ({ produtoId: item.produtoId!, quantidade: item.quantidade! })),
                formaDePagamentoId,
                codigosCupom: this.codigosAplicados(),
                documento: this.documentoVisitante(),
            }));
            this.itens.set(this.itens().map((item) => {
                const precoItem = cotacao.itens.find((i) => i.produtoId === item.produtoId);
                return precoItem ? { ...item, valor: precoItem.valor, valorPromocional: precoItem.valorPromocional } : item;
            }));
            this.cuponsDisponiveis.set(cotacao.cuponsDisponiveis ?? []);
            // Cupom que deixou de valer (ex.: forma de pagamento com promoção maior) sai da lista com o motivo.
            const recusado = cotacao.cupons?.find((c) => !c.aplicado);
            if (recusado) {
                this.cuponsAplicados.set(this.cuponsAplicados().filter((c) => cotacao.cupons!.some((r) => r.aplicado && r.codigo === c.codigo)));
                this.cupomMensagem.set(this.motivoCupom(recusado));
            }
        } catch (error) {
            console.error('Erro ao recalcular preço pra forma de pagamento selecionada', error);
        } finally {
            this.cotandoPreco.set(false);
        }
        await this.calcularFrete();
    }

    // "Cupom X: motivo" -- o backend manda o motivo sem o código do cupom.
    private motivoCupom(cupom?: { codigo: string; motivo?: string }): string {
        return cupom ? `Cupom ${cupom.codigo}: ${cupom.motivo ?? 'não pôde ser aplicado'}.` : 'Cupom não pôde ser aplicado.';
    }

    // CPF do visitante (logado o backend já sabe quem é).
    private documentoVisitante(): string | undefined {
        const campo = this.clienteForm.get('documento')!;
        return !this.autenticado && campo.valid ? String(campo.value) : undefined;
    }

    private codigosAplicados(): string[] | undefined {
        const codigos = this.cuponsAplicados().map((c) => c.codigo);
        return codigos.length ? codigos : undefined;
    }

    async aplicarCupomDisponivel(codigo: string): Promise<void> {
        this.codigoCupomDigitado = codigo;
        await this.aplicarCupom();
    }

    async aplicarCupom(): Promise<void> {
        const codigo = this.codigoCupomDigitado.trim().toUpperCase();
        if (!codigo || this.cotandoPreco() || this.itens().length === 0) {
            return;
        }
        if (this.cuponsAplicados().some((c) => c.codigo === codigo)) {
            this.cupomMensagem.set('Esse cupom já foi aplicado.');
            return;
        }
        this.cotandoPreco.set(true);
        this.cupomMensagem.set('');
        try {
            const cotacao = await firstValueFrom(this.checkoutDataSource.cotar({
                itens: this.itens().map((item) => ({ produtoId: item.produtoId!, quantidade: item.quantidade! })),
                formaDePagamentoId: this.formaPagamentoSelecionadaId() ?? undefined,
                codigosCupom: [...this.cuponsAplicados().map((c) => c.codigo), codigo],
                documento: this.documentoVisitante(),
            }));
            const novo = cotacao.cupons?.find((c) => c.codigo === codigo);
            if (!novo?.aplicado) {
                this.cupomMensagem.set(this.motivoCupom(novo));
                return;
            }
            // Cupom já aplicado que o novo não deixa somar (ex.: não é cumulativo): não descarta em silêncio, explica e mantém o anterior.
            const barrado = cotacao.cupons?.find((c) => !c.aplicado && c.codigo !== codigo);
            if (barrado) {
                this.cupomMensagem.set(`Cupom ${codigo} não pôde ser somado: ${this.motivoCupom(barrado)}`);
                return;
            }
            this.itens.set(this.itens().map((item) => {
                const precoItem = cotacao.itens.find((i) => i.produtoId === item.produtoId);
                return precoItem ? { ...item, valor: precoItem.valor, valorPromocional: precoItem.valorPromocional } : item;
            }));
            this.cuponsAplicados.set(cotacao.cupons!.filter((c) => c.aplicado).map((c) => ({ codigo: c.codigo, desconto: c.desconto })));
            this.codigoCupomDigitado = '';
            this.cuponsDisponiveis.set(cotacao.cuponsDisponiveis ?? []);
            void this.calcularFrete();
        } catch (error) {
            console.error('Erro ao validar cupom', error);
            this.cupomMensagem.set('Não foi possível validar o cupom agora. Tente novamente.');
        } finally {
            this.cotandoPreco.set(false);
        }
    }

    async removerCupom(codigo: string): Promise<void> {
        this.cuponsAplicados.set(this.cuponsAplicados().filter((c) => c.codigo !== codigo));
        this.cupomMensagem.set('');
        await this.atualizarPrecosPorFormaPagamento(this.formaPagamentoSelecionadaId() ?? undefined);
    }

    private camposInvalidos(form: ReturnType<FormBuilder['group']>): string[] {
        return Object.entries(form.controls)
            .filter(([, controle]) => controle.invalid)
            .map(([nome]) => `Preencha: ${CheckoutPage.LABEL_CAMPO[nome] ?? nome}.`);
    }

    async finalizar(): Promise<void> {
        if (!this.podeFinalizar() || this.finalizando()) {
            return;
        }

        this.finalizando.set(true);
        this.erro.set('');
        this.itemIndisponivel.set(null);
        this.avisoEnviado.set(false);

        // Pix sempre mostra QR Code + copia-e-cola direto nesta tela (ver branch mais abaixo) --
        // NUNCA usa a popup, então nem reservamos uma. Reservar incondicionalmente fazia todo
        // pagamento (inclusive Pix) abrir uma aba em branco por baixo enquanto o checkout
        // processava -- no desktop passava quase despercebido (popup pequena fecha rápido), mas no
        // mobile o navegador ignora width/height e abre uma ABA CHEIA em branco, dando a impressão
        // de que o site travou.
        const formaSelecionada = this.formasPagamento().find(
            (forma) => forma.formaDePagamentoId === this.formaPagamentoSelecionadaId(),
        );
        const ehPix = (formaSelecionada?.descricao ?? '').toLowerCase().includes('pix');

        // Popup em branco aberto SÍNCRONO aqui, antes de qualquer await -- Safari (principalmente
        // iOS) só concede permissão de fechar via popup.close() pra janela aberta em resposta
        // DIRETA a um gesto do usuário. window.open() chamado depois de um await (ex: só depois da
        // resposta do checkout) ainda abre a janela, mas o Safari passa a ignorar close() nela
        // silenciosamente -- por isso reservamos a popup aqui e só navegamos/fechamos ela depois
        // que soubermos qual gateway veio na resposta.
        const popupReservado = typeof window !== 'undefined' && !ehPix
            ? window.open('', 'pagamento', 'width=480,height=760')
            : null;
        // about:blank fica em branco até navegarmos pra urlDePagamento (InfinityPay demora pra
        // responder) -- escreve uma tela de loading na popup enquanto isso, em vez de deixar o
        // cliente vendo branco achando que travou.
        popupReservado?.document.write(
            '<!doctype html><html><head><meta charset="utf-8"><title>Processando pagamento</title>' +
            '<style>body{margin:0;height:100vh;display:flex;align-items:center;justify-content:center;' +
            'font-family:system-ui,-apple-system,sans-serif;background:#fafafa;color:#333}' +
            '.spinner{width:32px;height:32px;border:3px solid #ddd;border-top-color:#333;border-radius:50%;' +
            'animation:spin 0.8s linear infinite;margin-right:12px}' +
            '@keyframes spin{to{transform:rotate(360deg)}}</style></head>' +
            '<body><div class="spinner"></div><p>Processando seu pagamento…</p></body></html>',
        );

        try {
            let enderecoEntregaId: number | undefined;
            let enderecoEntrega: ReturnType<typeof this.montarEnderecoInline> | undefined;

            if (this.modalidadeEntrega() === 'entrega') {
                if (!this.autenticado) {
                    // Guest nunca tem pessoa antes do checkout -- não dá pra pré-criar endereço
                    // (exige pessoaId existente). Manda os dados brutos, o backend cria pessoa +
                    // endereço antes do pedido (ver EcommerceCheckoutService.checkout).
                    enderecoEntrega = this.montarEnderecoInline();
                } else if (this.mostrarNovoEndereco()) {
                    const valores = this.enderecoForm.getRawValue();
                    const novoEndereco = await firstValueFrom(this.enderecoDataSource.criar({
                        principal: this.enderecos().length === 0,
                        tipoEndereco: 'Residencial',
                        cep: valores.cep ?? undefined,
                        logradouro: valores.logradouro ?? undefined,
                        numero: valores.numero ?? undefined,
                        complemento: valores.complemento ?? undefined,
                        bairro: valores.bairro ?? undefined,
                        municipio: valores.municipio ?? undefined,
                        uf: (valores.uf as any) ?? undefined,
                    }));
                    enderecoEntregaId = novoEndereco.id;
                } else {
                    enderecoEntregaId = this.enderecoSelecionadoId() ?? undefined;
                }
            }

            // itens explícito sempre que guest OU "comprar agora" (mesmo logado, pra não
            // sobrescrever/limpar o carrinho salvo -- ver EcommerceCheckoutService.checkout no
            // apollo-api). Só omite (backend usa o carrinho persistido) no checkout normal logado.
            const enviarItensExplicitos = !this.autenticado || !!this.compraDireta;

            const motoboy = this.modalidadeEntrega() === 'entrega' && ehMotoboy(this.freteSelecionado());
            // Motoboy sem coordenadas: confirmação do pedido oferece enviar a localização por WhatsApp.
            this.pedirLocalizacaoPorWhats = motoboy && !this.localizacao();

            const resposta = await firstValueFrom(this.checkoutDataSource.finalizar({
                itens: enviarItensExplicitos ? this.itens().map((item) => ({ produtoId: item.produtoId!, quantidade: item.quantidade! })) : undefined,
                cliente: this.autenticado ? undefined : this.clienteForm.getRawValue() as any,
                modalidadeEntrega: this.modalidadeEntrega(),
                enderecoEntregaId,
                enderecoEntrega,
                freteEscolhido: this.freteSelecionado() ?? undefined,
                codigosCupom: this.codigosAplicados(),
                ...(motoboy ? {
                    retornoEntregador: this.retornoEntregador(),
                    entregaLatitude: this.localizacao()?.latitude,
                    entregaLongitude: this.localizacao()?.longitude,
                } : {}),
                formaDePagamentoId: this.formaPagamentoSelecionadaId() ?? undefined,
                // cookies do Pixel (_fbp/_fbc): ajudam a Meta a casar o Purchase do servidor com o do navegador
                rastreio: this.metaPixel.dadosDeRastreio(),
                ...this.campanha.dadosParaPedido(),
            }));

            this.carrinhoFacadeService.limparLocal();

            // Pix (Mercado Pago): mostra QR Code + copia-e-cola direto nesta tela (sem abrir aba/
            // redirecionar) -- cliente paga usando o app do banco, a gente fica verificando a
            // confirmação em background até o timer (expiraReservaEm) zerar.
            if (resposta.cobranca?.qrCodePix || resposta.cobranca?.chavePixCopiaECola) {
                popupReservado?.close();
                this.resposta.set(resposta);
                this.iniciarTimerPagamento(resposta.expiraReservaEm);
                return;
            }

            // Outros gateways com checkout hospedado (ex: InfinityPay, cartão) -- reaproveita a
            // popup reservada no início do método (navega ela pra URL de pagamento em vez de abrir
            // uma nova), preservando a permissão de fechar concedida pelo Safari. Mesmo
            // timer/polling do Pix: expira -> fecha a popup e cancela; confirma -> fecha a popup e
            // navega pro pedido.
            if (resposta.cobranca?.urlDePagamento && typeof window !== 'undefined') {
                this.resposta.set(resposta);
                if (popupReservado) {
                    popupReservado.location.href = resposta.cobranca.urlDePagamento;
                    this.popupPagamento = popupReservado;
                } else {
                    // Popup bloqueada mesmo com o open síncrono (ex: usuário desabilitou popups) --
                    // tenta de novo como melhor esforço, mesmo sabendo que o close() pode não
                    // funcionar depois.
                    this.popupPagamento = window.open(resposta.cobranca.urlDePagamento, 'pagamento', 'width=480,height=760');
                }
                this.iniciarTimerPagamento(resposta.expiraReservaEm);
                return;
            }

            popupReservado?.close();
            this.router.navigate(['/pagamento'], { queryParams: { pedidoId: resposta.pedidoId } });
        } catch (error) {
            popupReservado?.close();
            console.error('Erro ao finalizar checkout', error);
            this.tratarErroFinalizar(error);
        } finally {
            this.finalizando.set(false);
        }
    }

    // itensIndisponiveis vem só na falha por estoque (ver EcommerceCheckoutService.
    // validarEstoqueVirtualDisponivel no apollo-api) -- compra de 1 produto só ganha mensagem
    // específica (esgotado x em pagamento, com opção de aviso por e-mail); carrinho com vários
    // itens cai no genérico (o carrinho já deveria ter marcado o item antes de chegar aqui).
    private tratarErroFinalizar(error: unknown): void {
        const freteAlterado = interpretarFreteAlterado(error);
        const frete = this.freteSelecionado();
        if (freteAlterado && frete) {
            this.freteSelecionado.set(aplicarFreteAlterado(frete, freteAlterado));
            this.erro.set(mensagemFreteAlterado(freteAlterado));
            return;
        }

        const corpo = (error as any)?.error;
        const itensIndisponiveis: { produtoId: number; status: 'esgotado' | 'em_pagamento' }[] | undefined = corpo?.itensIndisponiveis;

        if (itensIndisponiveis?.length && this.itens().length === 1) {
            this.itemIndisponivel.set(itensIndisponiveis[0]);
            if (this.autenticado) {
                const pessoa = this.localStorageService.get<UsuarioDto>('usuario_da_sessao') as UsuarioDto | null;
                this.avisoEmail.set(pessoa?.email ?? '');
            }
            this.erro.set(
                itensIndisponiveis[0].status === 'esgotado'
                    ? 'Poxa! Esse produto foi comprado por outra pessoa há pouco e não está mais disponível.'
                    : 'Alguém está comprando esse produto agora. Ele pode voltar ao estoque em alguns instantes, se o pagamento não for confirmado.',
            );
            return;
        }

        // API recusou gerar o pagamento: telefone do cadastro ausente/inválido (a InfinityPay envia o código por SMS para ele).
        if (typeof corpo?.message === 'string' && corpo.message.includes('TELEFONE_INVALIDO')) {
            this.contatoConfirmado.set(false);
            this.contato?.editar('Não conseguimos gerar o pagamento: seu telefone está ausente ou inválido. Corrija abaixo (DDD + número) e finalize novamente.');
            this.erro.set('Atualize seu telefone em "Confira seus dados" para gerar o pagamento. O código de confirmação chega por SMS nesse número.');
            document.getElementById('confira-dados')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        const mensagemApi = corpo?.message;
        this.erro.set(typeof mensagemApi === 'string' ? mensagemApi : 'Não foi possível finalizar seu pedido. Tente novamente.');
    }

    async avisarQuandoDisponivel(): Promise<void> {
        const item = this.itemIndisponivel();
        if (!item || !this.avisoEmail() || this.avisoEnviando()) {
            return;
        }

        this.avisoEnviando.set(true);
        try {
            await firstValueFrom(this.lojaDataSource.avisarDisponibilidade({ produtoId: item.produtoId, email: this.avisoEmail() }));
            this.avisoEnviado.set(true);
        } catch (error) {
            console.error('Erro ao pedir aviso de disponibilidade', error);
        } finally {
            this.avisoEnviando.set(false);
        }
    }

    async verificarPagamento(): Promise<void> {
        const resposta = this.resposta();
        if (!resposta || this.verificandoPagamento()) {
            return;
        }

        this.verificandoPagamento.set(true);
        this.pagamentoNaoConfirmado.set(false);
        try {
            const pedido = this.autenticado
                ? await this.pedidosService.buscar(resposta.pedidoId)
                : resposta.tokenAcesso
                    ? await this.pedidosService.buscarPublico(resposta.pedidoId, resposta.tokenAcesso)
                    : null;

            const pago = pedido?.pagamentos?.some((p) => !!p.confirmadoEm) ?? false;

            if (pago) {
                this.pararTimerPagamento();
                this.fecharPopupPagamento();
                this.router.navigate(['/pedidos', resposta.pedidoId], {
                    queryParams: {
                        pago: '1',
                        ...(resposta.tokenAcesso ? { token: resposta.tokenAcesso } : {}),
                        ...(this.pedirLocalizacaoPorWhats ? { loc: '1' } : {}),
                    },
                });
                return;
            }

            this.pagamentoNaoConfirmado.set(true);
        } catch (error) {
            console.error('Erro ao verificar pagamento', error);
            this.pagamentoNaoConfirmado.set(true);
        } finally {
            this.verificandoPagamento.set(false);
        }
    }

    // 1 setInterval de 1s faz tudo: atualiza o mostrador de segundosRestantes, verifica o
    // pagamento a cada 5s (sem bater na API todo segundo) e, ao zerar, cancela o pedido e volta
    // pra sacola. expiraReservaEm vem de RESERVA_ESTOQUE_TTL_MINUTOS (configurável por e-commerce,
    // ver EcommerceCheckoutService.calcularExpiracaoReserva). expiraEmMs fica em campo (não closure
    // local) pra onVisibilityChange conseguir recalcular na hora que a aba volta a ficar visível.
    private iniciarTimerPagamento(expiraReservaEm?: string): void {
        this.pararTimerPagamento();
        if (!expiraReservaEm) {
            return;
        }

        this.expiraEmMs = new Date(expiraReservaEm).getTime();
        let ticks = 0;

        if (this.atualizarSegundosRestantes() <= 0) {
            this.expirarPagamento();
            return;
        }

        this.timerPagamento = setInterval(() => {
            const restante = this.atualizarSegundosRestantes();
            if (restante <= 0) {
                this.pararTimerPagamento();
                this.expirarPagamento();
                return;
            }
            ticks++;
            if (ticks % 5 === 0) {
                this.verificarPagamento();
            }
        }, 1000);
    }

    private atualizarSegundosRestantes(): number {
        if (this.expiraEmMs == null) {
            return 0;
        }
        const restante = Math.max(0, Math.round((this.expiraEmMs - Date.now()) / 1000));
        this.segundosRestantes.set(restante);
        return restante;
    }

    private pararTimerPagamento(): void {
        if (this.timerPagamento) {
            clearInterval(this.timerPagamento);
            this.timerPagamento = undefined;
        }
        this.expiraEmMs = undefined;
    }

    // Volta de outro app/aba em background: o setInterval do timer pode ter atrasado ou parado de
    // rodar de vez (iOS Safari suspende JS de aba em background pra economizar bateria) -- sem
    // isso, a popup do gateway podia ficar aberta minutos depois do timeout real, só fechando no
    // próximo tick (se é que ele roda). Recalcula na hora que a aba recupera o foco, e aproveita
    // pra já checar se o pagamento foi confirmado enquanto o usuário estava fora.
    private readonly onVisibilityChange = (): void => {
        if (typeof document === 'undefined' || document.visibilityState !== 'visible' || this.expiraEmMs == null) {
            return;
        }
        if (this.atualizarSegundosRestantes() <= 0) {
            this.pararTimerPagamento();
            this.expirarPagamento();
            return;
        }
        this.verificarPagamento();
    };

    private async expirarPagamento(): Promise<void> {
        if (this.expirandoPedido) {
            return;
        }
        this.expirandoPedido = true;
        this.fecharPopupPagamento();

        const resposta = this.resposta();
        if (resposta) {
            try {
                await firstValueFrom(this.checkoutDataSource.cancelarSeExpirado(resposta.pedidoId, resposta.tokenAcesso ?? ''));
            } catch (error) {
                console.error('Erro ao cancelar pedido expirado', error);
            }
        }

        this.router.navigate(['/carrinho']);
    }

    // `.closed` evita erro se o cliente já fechou a popup na mão antes do timer/confirmação.
    private fecharPopupPagamento(): void {
        if (this.popupPagamento && !this.popupPagamento.closed) {
            this.popupPagamento.close();
        }
        this.popupPagamento = null;
    }

    ngOnDestroy(): void {
        this.pararTimerPagamento();
        if (typeof document !== 'undefined') {
            document.removeEventListener('visibilitychange', this.onVisibilityChange);
        }
    }
}
