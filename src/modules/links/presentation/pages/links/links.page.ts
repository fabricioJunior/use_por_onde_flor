import { CommonModule } from "@angular/common";
import { Component, OnInit, signal } from "@angular/core";
import { RouterLink } from "@angular/router";
import { firstValueFrom } from "rxjs";
import { LogoComponent } from "../../../../core/common_components/logo.component";
import { TracoComponent } from "../../../../core/common_components/traco/traco.component";
import { LinkDto } from "../../../data/link.dto";
import { LinksDataSource } from "../../../data/links.data.source";
import { tracosDoIcone } from "./links.icones";

// Página de links da loja (substitui o Linktree do Instagram). Público, sem login; botões,
// ordem, destino e ícone vêm do admin (vitrine > Links). O primeiro link ganha destaque.
@Component({
    selector: 'links-page',
    standalone: true,
    imports: [CommonModule, RouterLink, LogoComponent, TracoComponent],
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

    // mailto:/tel: e WhatsApp abrem o app direto; nova aba neles só gera uma aba em branco
    // no navegador do Instagram. Demais links externos abrem em nova aba.
    novaAba(link: LinkDto): boolean {
        const url = link.url.toLowerCase();
        return !(url.startsWith('mailto:') || url.startsWith('tel:') || url.includes('wa.me') || url.includes('whatsapp.com'));
    }
}
