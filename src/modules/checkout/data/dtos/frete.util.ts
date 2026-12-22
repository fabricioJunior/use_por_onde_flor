import { OpcaoFreteDto } from "./frete.dto";

export const ehMotoboy = (opcao: OpcaoFreteDto | null | undefined): boolean => opcao?.provider === 'motoboy';

/** Valor cobrado: grátis vem com price 0 do servidor (customPrice não vale). */
export const precoFrete = (opcao: OpcaoFreteDto): number => (opcao.freteGratis ? 0 : opcao.customPrice ?? opcao.price);

/** Motoboy entrega no mesmo dia (deliveryTime 0); demais vêm em dias úteis. */
export function prazoFrete(opcao: OpcaoFreteDto): string {
    const dias = opcao.customDeliveryTime ?? opcao.deliveryTime;
    return dias === 0 ? 'mesmo dia' : `${dias} dias úteis`;
}

export const tituloFrete = (opcao: OpcaoFreteDto): string =>
    ehMotoboy(opcao) ? 'Entrega por motoboy' : `${opcao.carrier} - ${opcao.service}`;

/** Loja que aceita entrega sem frete (`aceitaEntregaSemFrete`): sem opção escolhida, frete a combinar. */
export const entregaACombinar = (aceitaSemFrete: boolean, escolhido: OpcaoFreteDto | null | undefined): boolean => aceitaSemFrete && !escolhido;

export interface FreteAlteradoDto {
    freteAtual: number;
    freteInformado: number;
    freteGratis: boolean;
    precoOriginal: number | null;
}

/** Único ponto que interpreta o 409 do checkout: `FRETE_ALTERADO` (servidor recotou e o frete difere do exibido). */
export function interpretarFreteAlterado(error: unknown): FreteAlteradoDto | null {
    const e = error as { status?: number; error?: Partial<FreteAlteradoDto> & { code?: string } } | null;
    const c = e?.error;
    if (e?.status !== 409 || c?.code !== 'FRETE_ALTERADO' || typeof c.freteAtual !== 'number') {
        return null;
    }
    return { freteAtual: c.freteAtual, freteInformado: Number(c.freteInformado ?? 0), freteGratis: !!c.freteGratis, precoOriginal: c.precoOriginal ?? null };
}

const brl = (v: number): string => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export function mensagemFreteAlterado(a: FreteAlteradoDto): string {
    if (a.freteGratis) {
        return 'Boa notícia: agora você tem frete grátis!';
    }
    if (a.freteInformado === 0) {
        return `O frete grátis não vale mais para este pedido: o frete agora é ${brl(a.freteAtual)}.`;
    }
    return `O frete mudou de ${brl(a.freteInformado)} para ${brl(a.freteAtual)}. Confira o novo total e finalize novamente.`;
}

/** Opção com o valor recotado pelo servidor; é essa que o próximo finalizar reenvia. */
export const aplicarFreteAlterado = (opcao: OpcaoFreteDto, a: FreteAlteradoDto): OpcaoFreteDto => ({
    ...opcao,
    price: a.freteAtual,
    customPrice: undefined,
    freteGratis: a.freteGratis,
    precoOriginal: a.precoOriginal ?? undefined,
});
