// Espelha CheckoutEcommerceDto / CheckoutEcommerceResponse do apollo-api
// (apps/api/src/modules/ecommerce/ecommerce-checkout/dto/*.ts).
import { OpcaoFreteDto } from "./frete.dto";

export type ModalidadeEntregaPedido = 'retirada' | 'entrega';

export interface CheckoutItemDto {
    produtoId: number;
    quantidade: number;
}

export interface CheckoutClienteDto {
    nome: string;
    documento: string;
    email: string;
    telefone: string;
}

// Espelha CreatePessoaEnderecoDto do apollo-api -- usado só quando guest escolhe "entrega" (sem
// pessoa/endereço salvo ainda, ver EcommerceCheckoutService.checkout).
export interface CheckoutEnderecoInlineDto {
    principal: boolean;
    tipoEndereco: 'Residencial' | 'Comercial';
    cep?: string;
    logradouro?: string;
    numero?: string;
    complemento?: string;
    bairro?: string;
    municipio?: string;
    uf?: string;
}

export interface CheckoutRequestDto {
    itens?: CheckoutItemDto[];
    cliente?: CheckoutClienteDto;
    modalidadeEntrega: ModalidadeEntregaPedido;
    enderecoEntregaId?: number;
    enderecoEntrega?: CheckoutEnderecoInlineDto;
    freteEscolhido?: OpcaoFreteDto;
    // Só motoboy: entregador precisa voltar (adicional) e localização opcional do cliente.
    retornoEntregador?: boolean;
    entregaLatitude?: number;
    entregaLongitude?: number;
    formaDePagamentoId?: number;
    codigosCupom?: string[];
    // Cookies do Pixel da Meta (_fbp/_fbc), só se o Pixel está ativo -- ver MetaPixelService.dadosDeRastreio().
    rastreio?: { fbp?: string; fbc?: string };
    // Atribuição de campanha (ver CampanhaService); o servidor grava a venda.
    campanhaToken?: string;
    dispositivoId?: string;
}

export interface CheckoutCobrancaDto {
    qrCodePix?: string;
    chavePixCopiaECola?: string;
    urlDePagamento?: string;
}

export interface CheckoutResponseDto {
    pedidoId: number;
    cobranca?: CheckoutCobrancaDto;
    // Presente só pra checkout guest -- permite consultar o status do pedido sem login
    // (GET /pedidos/publico/:id?token=).
    tokenAcesso?: string;
    // Momento em que a reserva de estoque virtual expira -- Pix não confirmado até lá cancela o
    // pedido automaticamente (ver CheckoutDataSource.cancelarSeExpirado).
    expiraReservaEm?: string;
}
