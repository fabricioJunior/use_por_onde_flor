import { HttpClient } from "@angular/common/http";
import { Injectable } from "@angular/core";
import { Observable } from "rxjs";
import { RemoteDataSourceBase } from "../../core/http/remote.data.source.base";
import { environment } from "../../../environments/environment";
import { LinkDto } from "./link.dto";

@Injectable({ providedIn: 'root' })
export class LinksDataSource extends RemoteDataSourceBase<any> {
    path = 'v1/e-commerce/{ecommerceId}/links';

    constructor(http: HttpClient) {
        super(http);
    }

    listar(): Observable<LinkDto[]> {
        return this.getList({
            pathArguments: { ecommerceId: environment.ecommerceId.toString() },
            path: '/publico',
        });
    }
}
