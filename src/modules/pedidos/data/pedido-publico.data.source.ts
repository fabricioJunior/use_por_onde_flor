import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { RemoteDataSourceBase } from "../../core/http/remote.data.source.base";
import { OpcoesPagamentoPublicoDto, PagamentoEscolhidoDto, PedidoDetalheDto } from "./dto/pedido-detalhe.dto";
import { ContatoCliente } from "../../core/common_components/confirmar_contato/confirmar-contato.component";

// Acesso ao pedido sem login, via link com token (ver PedidoEntity.tokenAcesso no apollo-api) --
// usado no redirect pós-pagamento e em links compartilháveis, diferente de PedidosDataSource
// (que exige pessoa autenticada, "meus pedidos").
@Injectable()
export class PedidoPublicoDataSource extends RemoteDataSourceBase<any> {
    path = 'v1/pedidos/publico';

    constructor(http: HttpClient) {
        super(http);
    }

    buscar(id: number, token: string): Observable<PedidoDetalheDto> {
        return this.get({ path: '/' + id, queryParameters: { token } });
    }

    opcoesPagamento(id: number, token: string): Observable<OpcoesPagamentoPublicoDto> {
        return this.get({ path: `/${id}/opcoes-pagamento`, queryParameters: { token } });
    }

    escolherPagamento(id: number, token: string, formaDePagamentoId: number): Observable<PagamentoEscolhidoDto> {
        return this.post({ path: `/${id}/pagamento`, queryParameters: { token }, body: { formaDePagamentoId } });
    }

    reenviarEmail(id: number, token: string): Observable<void> {
        return this.post({ path: `/${id}/reenviar-email`, queryParameters: { token } }) as unknown as Observable<void>;
    }

    // Cliente confere/corrige o contato no link do pedido antes de pagar (o telefone recebe o código da InfinityPay).
    cliente(id: number, token: string): Observable<ContatoCliente> {
        return this.get({ path: `/${id}/cliente`, queryParameters: { token } }) as unknown as Observable<ContatoCliente>;
    }

    atualizarCliente(id: number, token: string, dados: { nome?: string; email?: string; telefone?: string }): Observable<ContatoCliente> {
        return this.put({ path: `/${id}/cliente`, queryParameters: { token }, body: dados }) as unknown as Observable<ContatoCliente>;
    }
}
