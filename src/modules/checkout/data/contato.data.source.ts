import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { RemoteDataSourceBase } from "../../core/http/remote.data.source.base";
import { ContatoCliente } from "../../core/common_components/confirmar_contato/confirmar-contato.component";

// Contato (nome/e-mail/telefone) do cliente logado, o mesmo cadastro que o pagamento usa.
@Injectable({ providedIn: 'root' })
export class ContatoDataSource extends RemoteDataSourceBase<ContatoCliente> {
    path = 'v1/pessoas-usuarios/perfil/contato';

    constructor(http: HttpClient) {
        super(http);
    }

    buscar(): Observable<ContatoCliente> {
        return this.get();
    }

    atualizar(dados: { nome?: string; email?: string; telefone?: string }): Observable<ContatoCliente> {
        return this.put({ body: dados });
    }
}
