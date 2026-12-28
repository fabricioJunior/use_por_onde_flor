import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { RemoteDataSourceBase } from "../../core/http/remote.data.source.base";
import { environment } from "../../../environments/environment";
import { EcommerceReferenciaDto, EcommerceReferenciaProdutoDto, PaginationDto } from "./dtos/ecommerce-referencia.dto";
import { PromocaoDto } from "./dtos/promocao.dto";
import { CategoriaDto } from "./dtos/categoria.dto";
import { ListaDetalheDto, VitrineHomeItemDto, VitrineMenuItemDto } from "./dtos/vitrine.dto";

// Base fixa 'e-commerce/{ecommerceId}' -- cada método completa com o sufixo do endpoint via
// `options.path` (RemoteDataSourceBase concatena path + pathArguments + suffix).
@Injectable({ providedIn: 'root' })
export class LojaDataSource extends RemoteDataSourceBase<any> {
    path = 'v1/e-commerce/{ecommerceId}';

    constructor(http: HttpClient) {
        super(http);
    }

    private ecommerceArgs(): Record<string, string> {
        return { ecommerceId: environment.ecommerceId.toString() };
    }

    // Só categorias com referência publicada e saldo disponível -- ver
    // EcommerceCatalogoService.findCategorias (apollo-api). Diferente de CategoriaDataSource.listar(),
    // que traz todas as categorias cadastradas (usado só pra telas administrativas).
    listarCategorias(): Observable<CategoriaDto[]> {
        return this.getList({
            pathArguments: this.ecommerceArgs(),
            path: '/catalogos/categorias',
        });
    }

    // Menu do site na ordem definida no admin (itens `lista` são link direto, `grupo` abre
    // mega-menu com as `listas` dele). Cache de 30s no backend.
    vitrineMenu(): Observable<VitrineMenuItemDto[]> {
        return this.getList({
            pathArguments: this.ecommerceArgs(),
            path: '/catalogos/vitrine/menu',
        });
    }

    // Vitrines da home, já com as referências de cada uma (lista sem referência não vem).
    vitrineHome(limite: number): Observable<VitrineHomeItemDto[]> {
        return this.getList({
            pathArguments: this.ecommerceArgs(),
            path: '/catalogos/vitrine/home',
            queryParameters: { limite },
        });
    }

    listaDetalhe(listaId: number | string): Observable<ListaDetalheDto> {
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: `/catalogos/listas/${listaId}`,
        });
    }

    listaReferencias(
        listaId: number | string, page: number, limit: number, search?: string, ordenacao?: string,
    ): Observable<PaginationDto<EcommerceReferenciaDto>> {
        const queryParameters: Record<string, string | number> = { page, limit };
        if (ordenacao) {
            queryParameters['ordenacao'] = ordenacao;
        }
        if (search) {
            queryParameters['search'] = search;
        }
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: `/catalogos/listas/${listaId}/referencias`,
            queryParameters,
        });
    }

    listarReferencias(
        page: number, limit: number, search?: string, categoriaIds?: number[], referenciaIds?: number[],
        ordenacao?: string,
    ): Observable<PaginationDto<EcommerceReferenciaDto>> {
        const queryParameters: Record<string, string | number> = { page, limit };
        if (ordenacao) {
            queryParameters['ordenacao'] = ordenacao;
        }
        if (search) {
            queryParameters['search'] = search;
        }
        if (categoriaIds?.length) {
            queryParameters['categoriaIds'] = categoriaIds.join(',');
        }
        if (referenciaIds?.length) {
            queryParameters['referenciaIds'] = referenciaIds.join(',');
        }
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: '/catalogos/referencias',
            queryParameters,
        });
    }

    buscarReferencia(id: string): Observable<EcommerceReferenciaDto> {
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: `/catalogos/referencias/${id}`,
        });
    }

    listarProdutos(referenciaId: string): Observable<EcommerceReferenciaProdutoDto[]> {
        return this.getList({
            pathArguments: this.ecommerceArgs(),
            path: `/catalogos/referencias/${referenciaId}/produtos`,
        });
    }

    status(): Observable<{ aberto: boolean }> {
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: '/status',
        });
    }

    // Promoções ativas/vigentes da empresa do e-commerce -- usado pra calcular preço com desconto
    // no catálogo (ver PromocaoPrecoService, aplica o cálculo client-side).
    promocoesAtivas(): Observable<{ items: PromocaoDto[]; total: number }> {
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: '/promocoes',
        });
    }

    // Enriquece item de carrinho de convidado (que só tem produtoId+quantidade no localStorage).
    produto(produtoId: number): Observable<{
        produtoId: number;
        referenciaId?: number;
        nome?: string;
        corNome?: string;
        tamanhoNome?: string;
        estampaNome?: string;
        valor?: number;
        imagemUrl?: string;
        saldo?: number;
        quantidadeDisponivel?: number;
        statusDisponibilidade?: 'disponivel' | 'esgotado' | 'em_pagamento';
    }> {
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: `/produtos/${produtoId}`,
        });
    }

    formaPagamento(): Observable<{ formaDePagamentoId: number; descricao: string; provider?: string }[]> {
        return this.getList({
            pathArguments: this.ecommerceArgs(),
            path: '/forma-pagamento',
        });
    }

    // Título/logo/banner e endereço da loja -- endereço é usado no checkout quando o cliente
    // escolhe "retirar na loja" (ver apollo-api EcommerceService.findBrandingPublico).
    branding(): Observable<{
        titulo?: string;
        subtitulo?: string;
        descricao?: string;
        icone?: string;
        bannerImagem?: string;
        // Ponto único da flag: loja aceita pedido de entrega sem opção de frete (ausente = false).
        aceitaEntregaSemFrete?: boolean;
        ordenacaoPadrao?: string;
        endereco: {
            logradouro?: string;
            numero?: string;
            bairro?: string;
            municipio?: string;
            uf?: string;
            cep?: string;
        };
    }> {
        return this.get({
            pathArguments: this.ecommerceArgs(),
            path: '/branding',
        });
    }

    // "Avise-me quando voltar ao estoque" (produto esgotado/em pagamento no checkout).
    avisarDisponibilidade(dto: { produtoId: number; ecommerceReferenciaId?: number; email: string }): Observable<void> {
        return this.post({
            pathArguments: this.ecommerceArgs(),
            path: '/avisos-disponibilidade',
            body: dto,
        }) as unknown as Observable<void>;
    }
}
