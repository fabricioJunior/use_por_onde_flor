// Espelha OpcaoFrete do apollo-api (frete-integracao/contracts/frete-provider.interface.ts).
export interface OpcaoFreteDto {
    provider: string;
    serviceId: string;
    service: string;
    carrier: string;
    carrierPicture?: string;
    price: number;
    customPrice?: number;
    deliveryTime: number;
    customDeliveryTime?: number;
    raw?: unknown;
    // Só quando há regra de frete grátis pro canal e-commerce (o servidor decide e recalcula; reenviar a opção exata).
    freteGratis?: boolean;
    precoOriginal?: number;
    falta?: number;
}

export interface CotarFreteItemDto {
    produtoId: number;
    quantidade: number;
}

export interface CotarFreteRequestDto {
    itens: CotarFreteItemDto[];
    cepDestino: string;
    bairro?: string;
    cidade?: string;
    uf?: string;
    retornoEntregador?: boolean;
    formaDePagamentoId?: number;
    codigosCupom?: string[];
    documento?: string;
}
