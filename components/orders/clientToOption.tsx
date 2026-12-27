import type { Client } from '@/app/types/orders';
import type { SearchOption } from '@/components/general/SearchSelect';

/** Пункт списка клиентов: ищем и по краткому, и по полному названию. */
export function clientToOption(client: Client): SearchOption {
  return {
    value: client.id,
    label: client.name,
    search: `${client.name} ${client.fullName ?? ''}`,
    content: (
      <div className="flex flex-col">
        <span>{client.name}</span>
        {client.priceAccess && (
          <span className="text-xs text-muted-foreground">
            Тип цены: {client.priceAccess.name}
          </span>
        )}
      </div>
    ),
  };
}
