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
