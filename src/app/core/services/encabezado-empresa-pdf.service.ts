import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { CompanyDTO } from '../../models/request/company-dto';
import { CompanyService } from './company.service';

@Injectable({ providedIn: 'root' })
export class EncabezadoEmpresaPdfService {
  private readonly companyService = inject(CompanyService);

  async obtener(companyId: number): Promise<{ empresa: CompanyDTO | null; logoDataUrl: string | null }> {
    const empresa = companyId
      ? await firstValueFrom(this.companyService.getById(companyId)).then(r => r.data).catch(() => null)
      : null;
    const logoDataUrl = empresa?.logoUrl ? await this.descargarComoDataUrl(empresa.logoUrl) : null;
    return { empresa, logoDataUrl };
  }

  private async descargarComoDataUrl(url: string): Promise<string | null> {
    try {
      const blob = await fetch(url).then(r => r.blob());
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
}
