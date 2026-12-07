import { ContatoCliente } from "../../core/common_components/confirmar_contato/confirmar-contato.component";
import { Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { PedidosDataSource } from "../data/pedidos.data.source";
import { PedidoPublicoDataSource } from "../data/pedido-publico.data.source";
import { PedidosListaDto } from "../data/dto/pedidos-lista.dto";
import { OpcoesPagamentoPublicoDto, PagamentoEscolhidoDto, PedidoDetalheDto } from "../data/dto/pedido-detalhe.dto";

@Injectable()
export class PedidosService {

    constructor(
        private pedidosDataSource: PedidosDataSource,
        private pedidoPublicoDataSource: PedidoPublicoDataSource,
    ) { }

    listar(pagina: number, itensPorPagina: number): Promise<PedidosListaDto> {
        return firstValueFrom(this.pedidosDataSource.listar(pagina, itensPorPagina));
    }

    buscar(id: number): Promise<PedidoDetalheDto> {
        return firstValueFrom(this.pedidosDataSource.buscar(id));
    }

    buscarPublico(id: number, token: string): Promise<PedidoDetalheDto> {
        return firstValueFrom(this.pedidoPublicoDataSource.buscar(id, token));
    }

    opcoesPagamento(id: number, token: string): Promise<OpcoesPagamentoPublicoDto> {
        return firstValueFrom(this.pedidoPublicoDataSource.opcoesPagamento(id, token));
    }

    contatoDoCliente(id: number, token: string): Promise<ContatoCliente> {
        return firstValueFrom(this.pedidoPublicoDataSource.cliente(id, token));
    }

    atualizarContatoDoCliente(id: number, token: string, dados: { nome?: string; email?: string; telefone?: string }): Promise<ContatoCliente> {
        return firstValueFrom(this.pedidoPublicoDataSource.atualizarCliente(id, token, dados));
    }

    escolherPagamento(id: number, token: string, formaDePagamentoId: number): Promise<PagamentoEscolhidoDto> {
        return firstValueFrom(this.pedidoPublicoDataSource.escolherPagamento(id, token, formaDePagamentoId));
    }

    reenviarEmail(id: number, token: string | null): Promise<void> {
        return firstValueFrom(
            token ? this.pedidoPublicoDataSource.reenviarEmail(id, token) : this.pedidosDataSource.reenviarEmail(id),
        );
    }
}
