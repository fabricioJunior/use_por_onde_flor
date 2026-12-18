import { CommonModule } from "@angular/common";
import { Component, OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { LogoComponent } from "../../../../core/common_components/logo.component";
import { LinkDto } from "../../../data/link.dto";
import { LinksDataSource } from "../../../data/links.data.source";
import { tracosDoIcone } from "./links.icones";

// Página de links da loja (substitui o Linktree do Instagram). Público, sem login; botões,
// ordem, destino e ícone vêm do admin (vitrine > Links).
@Component({
    selector: 'links-page',
    standalone: true,
    imports: [CommonModule, RouterLink, LogoComponent],
    templateUrl: './links.page.html',
    styleUrl: './links.page.css',
})
export class LinksPage implements OnInit {
    carregando = signal(true);
    erro = signal(false);
    links = signal<LinkDto[]>([]);

    readonly tracos = tracosDoIcone;

    constructor(private dataSource: LinksDataSource) { }

    async ngOnInit(): Promise<void> {
        try {
            this.links.set(await firstValueFrom(this.dataSource.listar()));
        } catch {
            this.erro.set(true);
        } finally {
            this.carregando.set(false);
        }
    }

    interno(link: LinkDto): boolean {
        return link.url.startsWith('/');
    }
}
