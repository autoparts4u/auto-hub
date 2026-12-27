'use client';

import {
  useState,
  useRef,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import { toast } from 'sonner';
import { handleFormKeyDown } from '@/lib/utils/formKeyboard';
import { useActivity } from '@/components/activity/ActivityProvider';
import { AutopartWithStock, AutopartFormData } from '@/app/types/autoparts';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Tooltip,
  TooltipTrigger,
  TooltipContent,
  TooltipProvider,
} from '@/components/ui/tooltip';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { AutopartModal } from './AutopartModal';
import { MovePartModal } from './MovePartModal';
import { LogsModal } from './LogsModal';
import { ReservationModal } from '@/components/reservations/ReservationModal';
import { MyReservationsModal } from '@/components/reservations/MyReservationsModal';
import { MyOrdersModal } from '@/components/orders/MyOrdersModal';
import {
  BulkReservationModal,
  CartItem,
} from '@/components/reservations/BulkReservationModal';
import {
  Plus,
  Minus,
  Pencil,
  Trash,
  ArrowRightLeft,
  Tags,
  ArrowUpAZ,
  ArrowDownAZ,
  Check,
  RotateCcw,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  Filter,
  ShoppingCart,
  Copy,
  X,
  BookMarked,
  BookmarkCheck,
  ClipboardList,
  Search,
  ScanSearch,
} from 'lucide-react';
import { PriceEditModal } from './PriceEditModal';
import {
  Auto,
  Categories,
  TextForAuthopartsSearch,
  EngineVolume,
  FuelType,
} from '@prisma/client';
import ImportAutopartsButton from './ImportAutopartsButton';
import VinSearchPanel from './VinSearchPanel';
import { normalizeVin, isValidVin } from '@/lib/utils/vin';
import type { VinFilterMatch } from '@/lib/utils/vinFilterMatch';

interface Props {
  parts: AutopartWithStock[];
  brands: { id: number; name: string }[];
  warehouses: { id: number; name: string }[];
  categories: Categories[];
  autos: Auto[];
  engineVolumes: EngineVolume[];
  textsForSearch: TextForAuthopartsSearch[];
  fuelTypes?: FuelType[];
  onlyView?: boolean;
  priceAccessId?: number | null;
  warehouseAccessId?: number | null;
  clientId?: string | null;
}

type SortKey =
  | 'article'
  | 'description'
  | 'brand'
  | 'category'
  | 'totalQuantity'
  | 'auto';

const RE_NORM = /[/,.\-\s]/g;

type IndexedPart = AutopartWithStock & {
  _searchStr: string;
  _analogueStr: string;
};

interface FilterCriteria {
  query: string;
  brands: string[];
  warehouses: string[];
  categories: string[];
  autos: string[];
  engineVolumes: string[];
  fuelTypes: string[];
  year: string;
  textsForSearch: string[];
  onlyInStock: boolean;
}

/**
 * Предикат фильтрации вынесен из компонента, чтобы одним и тем же кодом
 * строить таблицу и заранее считать, сколько деталей останется при
 * подстановке данных из VIN (до того, как пользователь нажмёт «Применить»).
 */
function partMatchesFilters(p: IndexedPart, c: FilterCriteria): boolean {
  const matchesSelf = !c.query || p._searchStr.includes(c.query);
  const matchesAnalogue = !c.query || p._analogueStr.includes(c.query);

  const matchesBrand =
    !p.brand || c.brands.length === 0 || c.brands.includes(p.brand.name);

  const matchesWarehouse =
    c.warehouses.length === 0 ||
    p.warehouses.some((w) => c.warehouses.includes(w.warehouseName));

  const matchesCategory =
    !p.category ||
    c.categories.length === 0 ||
    c.categories.includes(p.category.name);

  const matchesAuto =
    c.autos.length === 0 || p.autos.some((auto) => c.autos.includes(auto.name));

  const matchesEngineVolume =
    c.engineVolumes.length === 0 ||
    p.engineVolumes.some((ev) => c.engineVolumes.includes(ev.name));

  const matchesFuelType =
    c.fuelTypes.length === 0 ||
    Boolean(p.fuelType && c.fuelTypes.includes(p.fuelType.name));

  const matchesYear =
    !c.year ||
    ((p.year_from == null ||
      (typeof p.year_from === 'number' && p.year_from <= Number(c.year))) &&
      (p.year_to == null ||
        (typeof p.year_to === 'number' && p.year_to >= Number(c.year))));

  const matchesTextsForSearch =
    c.textsForSearch.length === 0 ||
    Boolean(p.textForSearch && c.textsForSearch.includes(p.textForSearch.text));

  const isInStock = c.onlyInStock ? p.totalQuantity > 0 : true;

  return (
    (matchesSelf || matchesAnalogue) &&
    matchesBrand &&
    matchesWarehouse &&
    matchesCategory &&
    matchesAuto &&
    matchesEngineVolume &&
    matchesFuelType &&
    matchesYear &&
    matchesTextsForSearch &&
    isInStock
  );
}

function AdminCardExpander({
  article,
  description,
  quantityBadge,
  details,
}: {
  article: string;
  description: string | null;
  quantityBadge: React.ReactNode;
  details: React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <div
        className="flex justify-between items-start gap-3 cursor-pointer select-none"
        onPointerDown={() => setExpanded((v) => !v)}
      >
        <div className="flex-1 min-w-0 space-y-1">
          <h3 className="font-mono font-semibold text-sm" title={article}>{article}</h3>
          {description && (
            <p className="text-sm text-muted-foreground line-clamp-2" title={description}>{description}</p>
          )}
        </div>
        <div className="flex-shrink-0 flex flex-col items-center gap-0.5">
          {quantityBadge}
          <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform flex-shrink-0 mt-1 ${expanded ? 'rotate-180' : ''}`} />
        </div>
      </div>
      <div className={`grid transition-[grid-template-rows] duration-200 ease-out ${expanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">{details}</div>
      </div>
    </>
  );
}

// Сворачиваемая секция фильтра (мобильная модалка фильтров).
// Состояние раскрытия хранится локально — иначе тап по заголовку перерисовывал
// бы всю таблицу целиком и список появлялся бы с задержкой.
function MobileFilterSection({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border rounded-md overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left bg-muted/100 hover:bg-muted transition-colors"
      >
        <span className="flex items-center gap-2 text-sm font-medium">
          {title}
          {count > 0 && (
            <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-xs font-bold rounded-full bg-primary text-primary-foreground">
              {count}
            </span>
          )}
        </span>
        <ChevronDown
          className={`w-4 h-4 shrink-0 text-muted-foreground transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {open && <div className="border-t space-y-2 p-2">{children}</div>}
    </div>
  );
}

// Десктопная таблица и мобильный список — взаимоисключающие ветки дерева.
// Раньше обе рендерились всегда (одна пряталась через CSS), и каждый рендер
// стоил вдвое дороже. Через matchMedia рендерим только нужную.
// На сервере и во время гидрации значение null — тогда рендерятся обе ветки
// со старым CSS-скрытием, иначе разметка сервера и клиента разойдется.
const DESKTOP_QUERY = '(min-width: 768px)';
const subscribeIsDesktop = (onChange: () => void) => {
  const mq = window.matchMedia(DESKTOP_QUERY);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
};
const useIsDesktop = () =>
  useSyncExternalStore<boolean | null>(
    subscribeIsDesktop,
    () => window.matchMedia(DESKTOP_QUERY).matches,
    () => null,
  );

// Один TooltipProvider на всю таблицу вместо провайдера в каждой строке
export function AutopartsTable(props: Props) {
  return (
    <TooltipProvider>
      <AutopartsTableContent {...props} />
    </TooltipProvider>
  );
}

function AutopartsTableContent({
  parts,
  brands,
  warehouses,
  categories,
  autos,
  engineVolumes,
  textsForSearch,
  fuelTypes = [],
  onlyView,
  priceAccessId,
  warehouseAccessId,
  clientId,
}: Props) {
  const { logEvent } = useActivity();
  const isDesktop = useIsDesktop();
  const [localParts, setLocalParts] = useState<AutopartWithStock[]>(parts);
  const [reservationSummary, setReservationSummary] = useState<
    Record<string, { reservedCount: number; nearestExpiry: string | null }>
  >({});

  // Синхронизируем при обновлении пропа (например, при первой загрузке страницы)
  useEffect(() => {
    setLocalParts(parts);
  }, [parts]);

  // Для админа — загрузка сводки резерваций при монтировании и при возврате на вкладку
  useEffect(() => {
    if (onlyView) return;
    const fetchSummary = async () => {
      try {
        const res = await fetch('/api/reservations/public-summary');
        if (res.ok) setReservationSummary(await res.json());
      } catch {}
    };
    fetchSummary();
    const onVisible = () => {
      if (document.visibilityState === 'visible') fetchSummary();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [onlyView]);

  // Для пользователей (onlyView) — поллинг обновлений каждые 15 секунд + при возврате на вкладку
  useEffect(() => {
    if (!onlyView) return;
    const poll = async () => {
      try {
        const [partsRes, summaryRes] = await Promise.all([
          fetch('/api/autoparts/full'),
          fetch('/api/reservations/public-summary'),
        ]);
        if (partsRes.ok) {
          const data = await partsRes.json();
          if (Array.isArray(data.parts)) setLocalParts(data.parts);
        }
        if (summaryRes.ok) {
          const data = await summaryRes.json();
          setReservationSummary(data);
        }
      } catch {}
    };
    poll();
    const onVisible = () => {
      if (document.visibilityState === 'visible') poll();
    };
    document.addEventListener('visibilitychange', onVisible);
    const id = setInterval(poll, 15_000);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [onlyView]);

  const [selected, setSelected] = useState<AutopartWithStock | null>(null);
  const [movePart, setMovePart] = useState<AutopartWithStock | null>(null);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [logsPartId, setLogsPartId] = useState<string | null>(null);
  const [pricePartId, setPricePartId] = useState<string | null>(null);
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [reservingPart, setReservingPart] = useState<AutopartWithStock | null>(
    null,
  );
  const [cart, setCart] = useState<CartItem[]>([]);
  const [addingToCartPart, setAddingToCartPart] = useState<AutopartWithStock | null>(null);
  const [addingQty, setAddingQty] = useState('1');
  const [showBulkReservation, setShowBulkReservation] = useState(false);
  const [showMyReservations, setShowMyReservations] = useState(false);
  const [showMyOrders, setShowMyOrders] = useState(false);
  const [searchFilter, setSearchFilter] = useState('');
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedWarehouses, setSelectedWarehouses] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [selectedAutos, setSelectedAutos] = useState<string[]>([]);
  const [selectedEngineVolumes, setSelectedEngineVolumes] = useState<string[]>(
    [],
  );
  const [selectedFuelTypes, setSelectedFuelTypes] = useState<string[]>([]);
  const [filterYear, setFilterYear] = useState<string>('');
  const [selectedTextsForSearch, setSelectedTextsForSearch] = useState<
    string[]
  >([]);
  const [onlyInStock, setOnlyInStock] = useState<boolean | 'indeterminate'>(
    false,
  );
  const [sortKey, setSortKey] = useState<SortKey>('description');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [submitting, setSubmitting] = useState(false);
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  const [vinValue, setVinValue] = useState('');
  const [vinPopoverOpen, setVinPopoverOpen] = useState(false);
  const [usdRate, setUsdRate] = useState<number | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchModalInputRef = useRef<HTMLInputElement>(null);
  const searchMobileInputRef = useRef<HTMLInputElement>(null);
  const autopartModalRef = useRef<{ handleSubmit: () => Promise<void> }>(null);
  const filtersModalContentRef = useRef<HTMLDivElement>(null);
  const filtersModalTitleRef = useRef<HTMLDivElement>(null);

  // Загрузка курса USD от НБРБ + надбавка из настроек
  useEffect(() => {
    Promise.all([
      fetch('https://www.nbrb.by/api/exrates/rates/431').then((r) => r.json()),
      fetch('/api/settings').then((r) => r.json()),
    ])
      .then(([rateData, settings]) => {
        const base = rateData.Cur_OfficialRate ?? 0;
        const offset = settings.usdRateOffset ?? 0;
        setUsdRate(base + offset);
      })
      .catch(() => {});
  }, []);

  // Закрытие модального окна фильтров при изменении размера на десктоп
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 768 && showFiltersModal) {
        setShowFiltersModal(false);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [showFiltersModal]);

  // Прокрутка контента фильтров наверх при открытии
  useEffect(() => {
    if (showFiltersModal) {
      // Множественные попытки сброса прокрутки для надежности
      const scrollToTop = () => {
        if (filtersModalContentRef.current) {
          filtersModalContentRef.current.scrollTop = 0;
        }
      };

      // Сразу
      scrollToTop();

      // Через requestAnimationFrame
      const rafId = requestAnimationFrame(scrollToTop);

      // И через небольшие задержки
      const timers = [
        setTimeout(scrollToTop, 0),
        setTimeout(scrollToTop, 50),
        setTimeout(scrollToTop, 100),
        setTimeout(scrollToTop, 200),
      ];

      return () => {
        cancelAnimationFrame(rafId);
        timers.forEach((timer) => clearTimeout(timer));
      };
    }
  }, [showFiltersModal]);

  const handleConfirmDelete = async (id: string) => {
    try {
      const res = await fetch(`/api/autoparts/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        toast.error(data.error ?? 'Не удалось удалить деталь');
        return;
      }
      toast.success('Деталь удалена');
      setDeletingId(null);
      setLocalParts((prev) => prev.filter((p) => p.id !== id));
    } catch (error) {
      toast.error('Не удалось удалить деталь');
      console.error(error);
    }
  };

  const handleSubmitForm = async (formData: AutopartFormData) => {
    setSubmitting(true);

    try {
      const res = await fetch(
        creating ? '/api/autoparts' : `/api/autoparts/${selected?.id}`,
        {
          method: creating ? 'POST' : 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(formData),
        },
      );

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Ошибка ${res.status}`);
      }

      const data = await res.json();

      // Собираем полный объект AutopartWithStock из данных формы + справочников
      const patchedPart: AutopartWithStock = {
        id: creating ? data.id : selected!.id,
        article: formData.article,
        description: formData.description,
        shortDescription: formData.shortDescription,
        maxNumberShown: formData.maxNumberShown,
        invisible: formData.invisible,
        year_from: formData.yearFrom ?? null,
        year_to: formData.yearTo ?? null,
        brand:
          (brands.find(
            (b) => b.id === formData.brandId,
          ) as AutopartWithStock['brand']) ?? null,
        category: categories.find((c) => c.id === formData.categoryId) ?? null,
        fuelType: fuelTypes?.find((f) => f.id === formData.fuelTypeId) ?? null,
        autos: autos.filter((a) => formData.autoIds.includes(a.id)),
        engineVolumes: engineVolumes.filter((ev) =>
          formData.engineVolumeIds.includes(ev.id),
        ),
        textForSearch:
          textsForSearch.find((t) => t.id === formData.textForSearchId) ?? null,
        totalQuantity: formData.stock.reduce((sum, s) => sum + s.quantity, 0),
        warehouses: formData.stock.map((s) => ({
          warehouseId: s.warehouseId,
          warehouseName:
            warehouses.find((w) => w.id === s.warehouseId)?.name ?? '',
          quantity: s.quantity,
        })),
        prices: creating ? [] : (selected?.prices ?? []),
        analogues: creating ? [] : (selected?.analogues ?? []),
      };

      if (creating) {
        setLocalParts((prev) => [...prev, patchedPart]);
      } else {
        setLocalParts((prev) =>
          prev.map((p) => (p.id === patchedPart.id ? patchedPart : p)),
        );
      }

      toast.success(selected ? 'Деталь обновлена' : 'Деталь добавлена');
      setSelected(null);
      setCreating(false);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Ошибка сохранения детали',
      );
      console.error(error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicate = async (part: AutopartWithStock) => {
    setDuplicatingId(part.id);
    try {
      const res = await fetch(`/api/autoparts/${part.id}/duplicate`, {
        method: 'POST',
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        toast.error(err.error || 'Ошибка копирования детали');
        return;
      }
      const raw = await res.json();
      // Привести ответ к AutopartWithStock
      const copy: AutopartWithStock = {
        id: raw.id,
        article: raw.article,
        description: raw.description,
        shortDescription: raw.shortDescription ?? null,
        maxNumberShown: raw.maxNumberShown,
        invisible: raw.invisible ?? false,
        year_from: raw.year_from ?? null,
        year_to: raw.year_to ?? null,
        brand: raw.brand ?? null,
        category: raw.category ?? null,
        fuelType: raw.fuelType ?? null,
        textForSearch: raw.textForSearch ?? null,
        autos: (raw.autos ?? []).map(
          (a: { auto: (typeof raw.autos)[0] }) => a.auto,
        ),
        engineVolumes: (raw.engineVolumes ?? []).map(
          (e: { engineVolume: (typeof raw.engineVolumes)[0] }) =>
            e.engineVolume,
        ),
        totalQuantity: 0,
        warehouses: [],
        prices: (raw.prices ?? []).map(
          (p: { priceType: { id: number; name: string }; price: number }) => ({
            priceType: p.priceType,
            price: p.price,
          }),
        ),
        analogues: [],
      };
      setLocalParts((prev) => [copy, ...prev]);
      toast.success('Копия создана — отредактируйте артикул');
      setSelected(copy);
    } catch {
      toast.error('Ошибка копирования детали');
    } finally {
      setDuplicatingId(null);
    }
  };

  // Pre-index строк поиска — вычисляется один раз при изменении parts
  const indexedParts = useMemo(
    () =>
      localParts.map((p) => ({
        ...p,
        _searchStr: (
          p.article +
          ' ' +
          p.description +
          ' ' +
          (p.textForSearch?.text ?? '')
        )
          .toLowerCase()
          .replace(RE_NORM, ''),
        _analogueStr: p.analogues
          .map((a) => a.article + ' ' + a.description)
          .join(' ')
          .toLowerCase()
          .replace(RE_NORM, ''),
      })),
    [localParts],
  );

  // Фильтрация и сортировка данных
  const filteredAndSortedParts = useMemo(() => {
    const criteria: FilterCriteria = {
      query: searchFilter.toLowerCase().replace(RE_NORM, ''),
      brands: selectedBrands,
      warehouses: selectedWarehouses,
      categories: selectedCategories,
      autos: selectedAutos,
      engineVolumes: selectedEngineVolumes,
      fuelTypes: selectedFuelTypes,
      year: filterYear,
      textsForSearch: selectedTextsForSearch,
      onlyInStock: Boolean(onlyInStock),
    };
    return indexedParts
      .filter((p) => partMatchesFilters(p, criteria))
      .sort((a, b) => {
        const getValue = (part: AutopartWithStock) => {
          switch (sortKey) {
            case 'article':
              return part.article.toLowerCase();
            case 'description':
              return part.description.toLowerCase();
            case 'brand':
              return part.brand?.name.toLowerCase();
            case 'category':
              return part.category?.name.toLowerCase();
            case 'auto':
              return part.autos
                .map((a) => a.name)
                .join(', ')
                .toLowerCase();
            case 'totalQuantity':
              return part.totalQuantity;
          }
        };
        const valA = getValue(a);
        const valB = getValue(b);

        if (!valA || !valB) return 0;

        if (valA < valB) return sortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return sortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [
    indexedParts,
    searchFilter,
    selectedBrands,
    selectedWarehouses,
    selectedCategories,
    selectedAutos,
    selectedEngineVolumes,
    selectedFuelTypes,
    filterYear,
    selectedTextsForSearch,
    onlyInStock,
    sortKey,
    sortOrder,
  ]);

  // Пагинация
  const totalItems = filteredAndSortedParts.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const filteredParts = filteredAndSortedParts.slice(startIndex, endIndex);

  // Сброс страницы при изменении фильтров
  const resetFilters = () => {
    if (searchInputRef.current) searchInputRef.current.value = '';
    if (searchModalInputRef.current) searchModalInputRef.current.value = '';
    if (searchMobileInputRef.current) searchMobileInputRef.current.value = '';
    setSearchFilter('');
    setSelectedBrands([]);
    setSelectedWarehouses([]);
    setSelectedCategories([]);
    setSelectedAutos([]);
    setSelectedEngineVolumes([]);
    setSelectedFuelTypes([]);
    setFilterYear('');
    setSelectedTextsForSearch([]);
    setVinValue('');
    setCurrentPage(1);
  };

  const toggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortOrder('asc');
    }
    setCurrentPage(1); // Сброс на первую страницу при изменении сортировки
  };

  // Функции для управления пагинацией
  const goToPage = (page: number) => {
    setCurrentPage(Math.max(1, Math.min(page, totalPages)));
  };

  const goToFirstPage = () => goToPage(1);
  const goToLastPage = () => goToPage(totalPages);
  const goToPreviousPage = () => goToPage(currentPage - 1);
  const goToNextPage = () => goToPage(currentPage + 1);

  // Обработчики для сброса страницы при изменении фильтров
  const handleSearchChange = (value: string) => {
    // Поля неуправляемые, поэтому держим их в синхроне вручную
    for (const ref of [searchInputRef, searchModalInputRef, searchMobileInputRef]) {
      if (ref.current && ref.current.value !== value) ref.current.value = value;
    }
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    searchDebounceRef.current = setTimeout(() => {
      setSearchFilter(value);
      setCurrentPage(1);
      if (value) logEvent('search', { query: value });
    }, 300);
  };

  // Подстановка расшифрованного VIN в фильтры «Авто»: заменяет текущий выбор
  const applyVinMatch = (match: VinFilterMatch) => {
    if (match.autos.length > 0) setSelectedAutos(match.autos);
    if (match.engineVolumes.length > 0) setSelectedEngineVolumes(match.engineVolumes);
    if (match.fuelTypes.length > 0) setSelectedFuelTypes(match.fuelTypes);
    if (match.year) setFilterYear(match.year);
    setCurrentPage(1);
    logEvent('filter', {
      type: 'vin',
      autos: match.autos,
      engineVolumes: match.engineVolumes,
      fuelTypes: match.fuelTypes,
      year: match.year,
    });
  };

  // Сколько деталей останется, если подставить этот набор значений из VIN.
  // Остальные активные фильтры учитываются — иначе число вводило бы в заблуждение.
  const countPartsForVin = (candidate: VinFilterMatch) =>
    indexedParts.filter((p) =>
      partMatchesFilters(p, {
        query: searchFilter.toLowerCase().replace(RE_NORM, ''),
        brands: selectedBrands,
        warehouses: selectedWarehouses,
        categories: selectedCategories,
        autos: candidate.autos,
        engineVolumes: candidate.engineVolumes,
        fuelTypes: candidate.fuelTypes,
        year: candidate.year,
        textsForSearch: selectedTextsForSearch,
        onlyInStock: Boolean(onlyInStock),
      }),
    ).length;

  // Пользователь вставил VIN в обычный поиск — предлагаем расшифровать его
  const searchLooksLikeVin = isValidVin(normalizeVin(searchFilter));

  // Переносит VIN из строки поиска в поле VIN (иначе поиск по описанию ничего не найдёт)
  const prefillVinFromSearch = () => {
    if (!searchLooksLikeVin) return;
    setVinValue(normalizeVin(searchFilter));
    handleSearchChange('');
  };

  const handleBrandChange = (brands: string[]) => {
    setSelectedBrands(brands);
    setCurrentPage(1);
    logEvent('filter', { type: 'brand', values: brands });
  };

  const handleWarehouseChange = (warehouses: string[]) => {
    setSelectedWarehouses(warehouses);
    setCurrentPage(1);
    logEvent('filter', { type: 'warehouse', values: warehouses });
  };

  const handleCategoryChange = (categories: string[]) => {
    setSelectedCategories(categories);
    setCurrentPage(1);
    logEvent('filter', { type: 'category', values: categories });
  };

  const handleAutoChange = (autos: string[]) => {
    setSelectedAutos(autos);
    setCurrentPage(1);
    logEvent('filter', { type: 'auto', values: autos });
  };

  const handleTextsForSearchChange = (texts: string[]) => {
    setSelectedTextsForSearch(texts);
    setCurrentPage(1);
    logEvent('filter', { type: 'textForSearch', values: texts });
  };

  const handleOnlyInStockChange = (value: boolean | 'indeterminate') => {
    setOnlyInStock(value);
    setCurrentPage(1);
    logEvent('filter', { type: 'onlyInStock', value });
  };

  // Подсчет активных фильтров
  const getActiveFiltersCount = () => {
    let count = 0;
    if (searchFilter) count++;
    if (selectedBrands.length > 0) count++;
    if (selectedWarehouses.length > 0) count++;
    if (selectedCategories.length > 0) count++;
    if (selectedAutos.length > 0) count++;
    if (selectedEngineVolumes.length > 0) count++;
    if (selectedFuelTypes.length > 0) count++;
    if (filterYear) count++;
    if (selectedTextsForSearch.length > 0) count++;
    if (onlyInStock) count++; // Считаем если фильтр "только в наличии" выключен
    return count;
  };

  const hasNoAutoParamsFilters =
    selectedAutos.length === 0 &&
    selectedEngineVolumes.length === 0 &&
    selectedFuelTypes.length === 0 &&
    !filterYear;
  const autoParamsFiltersCount =
    selectedAutos.length +
    selectedEngineVolumes.length +
    selectedFuelTypes.length +
    (filterYear ? 1 : 0);

  const getFilterHighlightClass = (hasActive: boolean) =>
    hasActive ? 'bg-green-200' : 'bg-blue-200';

  const getAvailableQty = (part: AutopartWithStock) => {
    const reserved = reservationSummary[part.id]?.reservedCount ?? 0;
    const total = warehouseAccessId
      ? part.warehouses
          .filter((w) => w.warehouseId === warehouseAccessId)
          .reduce((s, w) => s + w.quantity, 0)
      : part.totalQuantity;
    return Math.max(0, total - reserved);
  };

  const getReservationLabel = (partId: string) => {
    const entry = reservationSummary[partId];
    if (!entry || entry.reservedCount === 0) return null;
    if (!entry.nearestExpiry) return `${entry.reservedCount} в резерве`;
    const diff = new Date(entry.nearestExpiry).getTime() - Date.now();
    if (diff <= 0) return null;
    const mins = Math.ceil(diff / 60000);
    return `${entry.reservedCount} в резерве, через ${mins} мин.`;
  };

  const SortHeader = ({
    label,
    column,
  }: {
    label: string;
    column: SortKey;
  }) => (
    <button
      className="flex items-center justify-center w-full gap-1 font-semibold"
      onClick={() => toggleSort(column)}
    >
      {label}
      {sortKey === column ? (
        sortOrder === 'asc' ? (
          <ArrowUpAZ className="w-4 h-4" />
        ) : (
          <ArrowDownAZ className="w-4 h-4" />
        )
      ) : null}
    </button>
  );

  return (
    <div className="w-full max-w-full px-4 pb-24 md:pb-0">
      {!onlyView && (
        <div className="md:sticky md:top-0 z-20 bg-background flex items-center justify-between py-2 md:py-0">
          <h2 className="text-2xl font-semibold tracking-tight"></h2>
          <div className="flex gap-4">
            {!onlyView && <ImportAutopartsButton />}
            <Button onClick={() => setCreating(true)}>
              <Plus className="w-4 h-4 mr-2" /> Добавить
            </Button>
          </div>
        </div>
      )}

      {onlyView && clientId && (
        <div className="md:sticky md:top-0 z-20 bg-background flex items-center justify-end gap-2 py-2">
          {cart.length > 0 && (
            <Button
              size="sm"
              className="bg-amber-600 hover:bg-amber-700 text-white"
              onClick={() => { setShowBulkReservation(true); logEvent('modal_open', { modal: 'cart', itemCount: cart.length }); }}
            >
              <ShoppingCart className="w-4 h-4 mr-2" />
              Корзина
              <span className="ml-2 inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-xs font-bold rounded-full bg-white/25">
                {cart.length}
              </span>
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setShowMyOrders(true); logEvent('modal_open', { modal: 'my_orders' }); }}
          >
            <ClipboardList className="w-4 h-4 mr-2" />
            Заказы
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => { setShowMyReservations(true); logEvent('modal_open', { modal: 'my_reservations' }); }}
          >
            <BookmarkCheck className="w-4 h-4 mr-2" />
            Бронирования
          </Button>
        </div>
      )}

      {/* Панель фильтров (только десктоп/планшет) */}
      <div
        className={`hidden md:block md:sticky z-10 bg-[#FFD966] border-b mb-4 p-4 transition-all duration-300 ${!onlyView ? 'md:top-[40px]' : 'md:top-0'}`}
      >
        <div className="flex items-center justify-between mb-3 pb-2 md:border-0">
          <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground">
            <Filter className="w-4 h-4 text-primary" />
            Фильтры
            {getActiveFiltersCount() > 0 && (
              <span className="inline-flex items-center justify-center h-5 min-w-[20px] px-1.5 text-xs font-bold rounded-full bg-primary text-primary-foreground">
                {getActiveFiltersCount()}
              </span>
            )}
          </h3>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <Input
            ref={searchInputRef}
            placeholder="Поиск по описанию или артикулу"
            defaultValue=""
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full sm:max-w-xs bg-background"
          />
          <Popover open={vinPopoverOpen} onOpenChange={setVinPopoverOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="outline"
                onClick={() => {
                  if (!vinPopoverOpen) prefillVinFromSearch();
                }}
                className={`w-full sm:w-auto justify-start ${getFilterHighlightClass(searchLooksLikeVin || Boolean(vinValue))}`}
                title="Заполнить фильтры по VIN-коду автомобиля"
              >
                <ScanSearch className="w-4 h-4 mr-2" />
                {searchLooksLikeVin ? 'Это VIN — расшифровать' : 'По VIN'}
              </Button>
            </PopoverTrigger>
            <PopoverContent
              className="w-[380px] p-4"
              align="start"
              side="bottom"
              sideOffset={8}
              collisionPadding={20}
              style={{ maxWidth: 'calc(100vw - 40px)' }}
            >
              <VinSearchPanel
                autos={autos}
                engineVolumes={engineVolumes}
                fuelTypes={fuelTypes ?? []}
                vin={vinValue}
                onVinChange={setVinValue}
                onApply={applyVinMatch}
                countParts={countPartsForVin}
                onApplied={() => setVinPopoverOpen(false)}
              />
            </PopoverContent>
          </Popover>
          <div className="space-y-1 w-full sm:w-auto">
            <Label>Авто</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={`w-full sm:w-[240px] justify-between ${getFilterHighlightClass(!hasNoAutoParamsFilters)}`}
                >
                  {hasNoAutoParamsFilters
                    ? 'Все'
                    : `Фильтры (${autoParamsFiltersCount})`}
                </Button>
              </PopoverTrigger>
              <PopoverContent
                className="w-[320px] p-4 overflow-y-auto"
                align="start"
                side="bottom"
                sideOffset={8}
                avoidCollisions={true}
                collisionPadding={20}
                style={{
                  maxHeight: 'min(600px, calc(100vh - 120px))',
                  maxWidth: 'calc(100vw - 40px)',
                }}
              >
                <div className="space-y-4">
                  {/* Марки авто */}
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Марки авто</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={`w-full justify-between font-normal ${getFilterHighlightClass(selectedAutos.length > 0)}`}
                        >
                          {selectedAutos.length === 0
                            ? 'Все'
                            : `${selectedAutos.length} выбрано`}
                          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[260px] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Поиск марки..." />
                          <CommandList className="max-h-[220px]">
                            <CommandEmpty>Марка не найдена</CommandEmpty>
                            <CommandGroup>
                              {autos.map((auto) => {
                                const autoName = auto.name;
                                if (!autoName) return null;
                                const isSelected = selectedAutos.includes(autoName);
                                return (
                                  <CommandItem
                                    key={autoName}
                                    value={autoName}
                                    onSelect={() => {
                                      const newAutos = isSelected
                                        ? selectedAutos.filter(
                                            (name) => name !== autoName,
                                          )
                                        : [...selectedAutos, autoName];
                                      handleAutoChange(newAutos);
                                    }}
                                  >
                                    <div className="flex items-center gap-2">
                                      <Check
                                        className={`h-4 w-4 ${
                                          isSelected ? 'opacity-100' : 'opacity-0'
                                        }`}
                                      />
                                      {autoName}
                                    </div>
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Объемы двигателя */}
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Объемы двигателя</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className={`w-full justify-between font-normal ${getFilterHighlightClass(selectedEngineVolumes.length > 0)}`}
                        >
                          {selectedEngineVolumes.length === 0
                            ? 'Все'
                            : `${selectedEngineVolumes.length} выбрано`}
                          <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-[260px] p-0" align="start">
                        <Command>
                          <CommandInput placeholder="Поиск объема..." />
                          <CommandList className="max-h-[220px]">
                            <CommandEmpty>Объем не найден</CommandEmpty>
                            <CommandGroup>
                              {engineVolumes.map((ev) => {
                                const volumeName = ev.name;
                                if (!volumeName) return null;
                                const isSelected =
                                  selectedEngineVolumes.includes(volumeName);
                                return (
                                  <CommandItem
                                    key={ev.id}
                                    value={volumeName}
                                    onSelect={() => {
                                      const newVolumes = isSelected
                                        ? selectedEngineVolumes.filter(
                                            (name) => name !== volumeName,
                                          )
                                        : [...selectedEngineVolumes, volumeName];
                                      setSelectedEngineVolumes(newVolumes);
                                      setCurrentPage(1);
                                    }}
                                  >
                                    <div className="flex items-center gap-2">
                                      <Check
                                        className={`h-4 w-4 ${
                                          isSelected ? 'opacity-100' : 'opacity-0'
                                        }`}
                                      />
                                      {volumeName}
                                    </div>
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </CommandList>
                        </Command>
                      </PopoverContent>
                    </Popover>
                  </div>

                  {/* Виды топлива */}
                  {fuelTypes.length > 0 && (
                    <div className="space-y-2">
                      <Label className="text-xs text-muted-foreground">Виды топлива</Label>
                      <Popover>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            className={`w-full justify-between font-normal ${getFilterHighlightClass(selectedFuelTypes.length > 0)}`}
                          >
                            {selectedFuelTypes.length === 0
                              ? 'Все'
                              : `${selectedFuelTypes.length} выбрано`}
                            <ChevronDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-[260px] p-0" align="start">
                          <Command>
                            <CommandInput placeholder="Поиск вида топлива..." />
                            <CommandList className="max-h-[220px]">
                              <CommandEmpty>Вид топлива не найден</CommandEmpty>
                              <CommandGroup>
                                {fuelTypes.map((ft) => {
                                  const fuelTypeName = ft.name;
                                  if (!fuelTypeName) return null;
                                  const isSelected =
                                    selectedFuelTypes.includes(fuelTypeName);
                                  return (
                                    <CommandItem
                                      key={ft.id}
                                      value={fuelTypeName}
                                      onSelect={() => {
                                        const newFuelTypes = isSelected
                                          ? selectedFuelTypes.filter(
                                              (name) => name !== fuelTypeName,
                                            )
                                          : [...selectedFuelTypes, fuelTypeName];
                                        setSelectedFuelTypes(newFuelTypes);
                                        setCurrentPage(1);
                                      }}
                                    >
                                      <div className="flex items-center gap-2">
                                        <Check
                                          className={`h-4 w-4 ${
                                            isSelected ? 'opacity-100' : 'opacity-0'
                                          }`}
                                        />
                                        {fuelTypeName}
                                      </div>
                                    </CommandItem>
                                  );
                                })}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}

                  {/* Год */}
                  <div className="space-y-2">
                    <Label className="text-sm font-semibold">Год выпуска</Label>
                    <Input
                      type="number"
                      placeholder="Введите год"
                      value={filterYear}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => {
                        setFilterYear(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="h-9"
                      min="1900"
                      max="2100"
                    />
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1 w-full sm:w-auto">
            <Label>Группы</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={`w-full sm:w-[240px] justify-between ${getFilterHighlightClass(selectedCategories.length > 0)}`}
                >
                  {selectedCategories.length === 0
                    ? 'Все'
                    : `${selectedCategories.length} выбрано`}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[240px] p-0">
                <Command>
                  <CommandInput placeholder="Поиск группы..." />
                  <CommandList>
                    <CommandEmpty>Группа не найдена</CommandEmpty>
                    <CommandGroup>
                      {categories.map((category) => {
                        const categoryName = category.name;
                        const isSelected =
                          selectedCategories.includes(categoryName);
                        return (
                          <CommandItem
                            key={categoryName}
                            onSelect={() => {
                              const newCategories = isSelected
                                ? selectedCategories.filter(
                                    (name) => name !== categoryName,
                                  )
                                : [...selectedCategories, categoryName];
                              handleCategoryChange(newCategories);
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <Check
                                className={`h-4 w-4 ${
                                  isSelected ? 'opacity-100' : 'opacity-0'
                                }`}
                              />
                              {categoryName}
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          <div className="space-y-1 w-full sm:w-auto">
            <Label>Бренды</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button
                  variant="outline"
                  className={`w-full sm:w-[240px] justify-between ${getFilterHighlightClass(selectedBrands.length > 0)}`}
                >
                  {selectedBrands.length === 0
                    ? 'Все'
                    : `${selectedBrands.length} выбрано`}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[240px] p-0">
                <Command>
                  <CommandInput placeholder="Поиск бренда..." />
                  <CommandList>
                    <CommandEmpty>Бренд не найден</CommandEmpty>
                    <CommandGroup>
                      {brands.map((b) => {
                        const isSelected = selectedBrands.includes(b.name);
                        return (
                          <CommandItem
                            key={b.id}
                            onSelect={() => {
                              const newBrands = isSelected
                                ? selectedBrands.filter(
                                    (name) => name !== b.name,
                                  )
                                : [...selectedBrands, b.name];
                              handleBrandChange(newBrands);
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <Check
                                className={`h-4 w-4 ${
                                  isSelected ? 'opacity-100' : 'opacity-0'
                                }`}
                              />
                              {b.name}
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>
          {!onlyView && (
            <div className="space-y-1 w-full sm:w-auto">
              <Label>Базы</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={`w-full sm:w-[240px] justify-between ${getFilterHighlightClass(selectedWarehouses.length > 0)}`}
                  >
                    {selectedWarehouses.length === 0
                      ? 'Все'
                      : `${selectedWarehouses.length} выбрано`}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[240px] p-0">
                  <Command>
                    <CommandInput placeholder="Поиск базы..." />
                    <CommandList>
                      <CommandEmpty>База не найдена</CommandEmpty>
                      <CommandGroup>
                        {warehouses.map((w) => {
                          const isSelected = selectedWarehouses.includes(
                            w.name,
                          );
                          return (
                            <CommandItem
                              key={w.id}
                              onSelect={() => {
                                const newWarehouses = isSelected
                                  ? selectedWarehouses.filter(
                                      (name) => name !== w.name,
                                    )
                                  : [...selectedWarehouses, w.name];
                                handleWarehouseChange(newWarehouses);
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <Check
                                  className={`h-4 w-4 ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                                {w.name}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          )}
          {!onlyView && (
            <div className="space-y-1 w-full sm:w-auto">
              <Label>Текст для поиска</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={`w-full sm:w-[240px] justify-between ${getFilterHighlightClass(selectedTextsForSearch.length > 0)}`}
                  >
                    {selectedTextsForSearch.length === 0
                      ? 'Все'
                      : `${selectedTextsForSearch.length} выбрано`}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[240px] p-0">
                  <Command>
                    <CommandInput placeholder="Поиск текста..." />
                    <CommandList>
                      <CommandEmpty>Текст не найдено</CommandEmpty>
                      <CommandGroup>
                        {textsForSearch.map((textForSearch) => {
                          const text = textForSearch.text;

                          if (!text) return;

                          const isSelected =
                            selectedTextsForSearch.includes(text);
                          return (
                            <CommandItem
                              key={text}
                              onSelect={() => {
                                const newTexts = isSelected
                                  ? selectedTextsForSearch.filter(
                                      (textContent) => textContent !== text,
                                    )
                                  : [...selectedTextsForSearch, text];
                                handleTextsForSearchChange(newTexts);
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <Check
                                  className={`h-4 w-4 ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                                {text}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
            </div>
          )}
          <div className="flex gap-3 w-full sm:w-auto">
            <Button
              onClick={() => resetFilters()}
              className="flex-shrink-0"
              title="Сбросить фильтры"
            >
              <RotateCcw className="w-4 h-4" />
            </Button>
            <Label className="hover:bg-accent/50 flex items-center gap-3 rounded-lg border px-3 py-2 flex-1 sm:flex-initial bg-background has-[[aria-checked=true]]:border-blue-600 has-[[aria-checked=true]]:bg-blue-50 dark:has-[[aria-checked=true]]:border-blue-900 dark:has-[[aria-checked=true]]:bg-blue-950">
              <Checkbox
                id="inStock"
                checked={onlyInStock}
                onCheckedChange={handleOnlyInStockChange}
                className="data-[state=checked]:border-blue-600 data-[state=checked]:bg-blue-600 data-[state=checked]:text-white dark:data-[state=checked]:border-blue-700 dark:data-[state=checked]:bg-blue-700"
              />
              <div className="grid gap-1.5 font-normal">
                <p className="text-sm leading-none font-medium">В наличии</p>
              </div>
            </Label>
          </div>
        </div>
      </div>

      {/* Поиск на мобильных — прилипает к верху вместо убранной панели фильтров */}
      <div className="md:hidden sticky top-0 z-20 -mx-4 px-4 py-2 bg-background border-b">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-primary pointer-events-none" />
          <Input
            ref={searchMobileInputRef}
            placeholder="Поиск по описанию или артикулу"
            defaultValue=""
            onChange={(e) => handleSearchChange(e.target.value)}
            className="w-full pl-9 bg-muted/40 shadow-sm"
          />
        </div>
        {searchLooksLikeVin && (
          <Button
            variant="outline"
            size="sm"
            className="w-full mt-2 bg-green-200"
            onClick={() => {
              prefillVinFromSearch();
              setShowFiltersModal(true);
            }}
          >
            <ScanSearch className="w-4 h-4 mr-2" />
            Похоже на VIN — расшифровать
          </Button>
        )}
      </div>

      {/* Плавающая кнопка фильтров (только мобильные) */}
      <div className="md:hidden fixed bottom-6 right-6 z-30 animate-in fade-in slide-in-from-bottom-4 duration-300">
        <Button
          size="lg"
          onClick={() => setShowFiltersModal(true)}
          className="h-14 w-14 rounded-full shadow-lg hover:shadow-xl transition-all hover:scale-110 active:scale-95"
        >
          <div className="relative">
            <Filter className="w-6 h-6" />
            {getActiveFiltersCount() > 0 && (
              <span className="absolute -top-2 -right-2 text-xs font-bold">
                {getActiveFiltersCount()}
              </span>
            )}
          </div>
        </Button>
      </div>

      {/* Десктопная и планшетная таблица */}
      {isDesktop !== false && (
      <div className="hidden md:block rounded-lg border shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-muted/50">
              <tr className="border-b">
                <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                  <SortHeader label="Артикул" column="article" />
                </th>
                {!onlyView && (
                  <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                    <SortHeader label="Бренд" column="brand" />
                  </th>
                )}
                <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                  <SortHeader label="Описание" column="description" />
                </th>
                {!onlyView && (
                  <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                    <SortHeader label="Группа" column="category" />
                  </th>
                )}
                {!onlyView && (
                  <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                    <SortHeader label="Авто" column="auto" />
                  </th>
                )}
                {!onlyView && (
                  <th className="px-2 py-3.5 text-center text-xs font-semibold tracking-wider border-r w-24">
                    Объем
                  </th>
                )}
                {!onlyView && (
                  <th className="px-2 py-3.5 text-center text-xs font-semibold tracking-wider border-r w-24">
                    Годы
                  </th>
                )}
                <th className="px-2 py-3.5 text-center text-xs font-semibold tracking-wider border-r w-20">
                  <SortHeader
                    label={onlyView ? 'Кол (общ)' : 'Кол-во'}
                    column="totalQuantity"
                  />
                </th>
                {!onlyView && (
                  <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                    Базы
                  </th>
                )}
                <th className="px-3 py-3.5 text-center text-xs font-semibold tracking-wider border-r">
                  Цены
                </th>
                {!onlyView && (
                  <th className="px-2 py-3.5 text-center text-xs font-semibold tracking-wider border-r w-16">
                    Текст
                  </th>
                )}
                {!onlyView && (
                  <th className="px-2 py-3.5 text-center text-xs font-semibold tracking-wider w-[70px]">
                    Действия
                  </th>
                )}
                {onlyView && clientId && (
                  <th className="px-2 py-3.5 text-center text-xs font-semibold tracking-wider w-[90px]">
                    Резерв
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="bg-background">
              {filteredParts.map((p, index) => (
                <tr
                  key={p.id}
                  className={`border-b hover:bg-accent transition-colors ${
                    index % 2 === 0 ? 'bg-background' : 'bg-muted/80'
                  }`}
                >
                  <td className="px-3 py-4 text-sm font-mono font-medium border-r">
                    {p.article}
                  </td>
                  {!onlyView && (
                    <td className="px-3 py-4 text-sm border-r">
                      {p.brand?.name || '-'}
                    </td>
                  )}
                  <td className="px-3 py-4 text-sm border-r">
                    {p.description}
                  </td>
                  {!onlyView && (
                    <td className="px-3 py-4 text-sm border-r">
                      {p.category?.name || '-'}
                    </td>
                  )}
                  {!onlyView && (
                    <td className="px-3 py-4 text-sm border-r">
                      {p.autos.map((a) => a.name).join(', ') || '-'}
                    </td>
                  )}
                  {!onlyView && (
                    <td className="px-2 py-4 text-xs border-r">
                      {(() => {
                        const volumes = p.engineVolumes
                          .map((ev) => ev.name)
                          .join(', ');
                        const fuelType = p.fuelType?.name;
                        if (volumes && fuelType) {
                          return `${volumes} / ${fuelType}`;
                        } else if (volumes) {
                          return volumes;
                        } else if (fuelType) {
                          return `- / ${fuelType}`;
                        }
                        return '-';
                      })()}
                    </td>
                  )}
                  {!onlyView && (
                    <td className="px-2 py-4 text-sm text-center border-r">
                      <div className="text-xs">
                        {p.year_from && p.year_to
                          ? `${p.year_from}-${p.year_to}`
                          : p.year_from
                            ? `от ${p.year_from}`
                            : p.year_to
                              ? `до ${p.year_to}`
                              : '-'}
                      </div>
                    </td>
                  )}
                  <td className="px-2 py-4 text-sm text-center font-semibold whitespace-nowrap border-r">
                    {!onlyView ? (
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                          {p.totalQuantity}
                        </span>
                        {(reservationSummary[p.id]?.reservedCount ?? 0) > 0 && (
                          <span className="text-xs text-amber-600 dark:text-amber-500">
                            {reservationSummary[p.id].reservedCount} рез.
                          </span>
                        )}
                      </div>
                    ) : warehouseAccessId ? (
                      <div className="flex flex-col items-center gap-0.5">
                        <div className="flex items-center gap-1">
                          <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                            {(() => {
                              const avail = getAvailableQty(p);
                              return avail > p.maxNumberShown
                                ? `${p.maxNumberShown}+`
                                : avail;
                            })()}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            (
                            {p.totalQuantity > p.maxNumberShown
                              ? `${p.maxNumberShown}+`
                              : p.totalQuantity}
                            )
                          </span>
                        </div>
                        {getReservationLabel(p.id) && (
                          <span className="text-xs text-amber-600 dark:text-amber-500 leading-tight">
                            {getReservationLabel(p.id)}
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-0.5">
                        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary/10 text-primary">
                          {(() => {
                            const avail = getAvailableQty(p);
                            return avail > p.maxNumberShown
                              ? `${p.maxNumberShown}+`
                              : avail;
                          })()}
                        </span>
                        {getReservationLabel(p.id) && (
                          <span className="text-xs text-amber-600 dark:text-amber-500 leading-tight">
                            {getReservationLabel(p.id)}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                  {!onlyView && (
                    <td className="px-3 py-4 text-sm border-r align-top">
                      <ul className="space-y-0.5">
                        {p.warehouses.map(
                          (w) =>
                            w.quantity > 0 && (
                              <li
                                key={w.warehouseId}
                                className="flex items-center justify-between gap-2 text-xs bg-muted/30 rounded px-2 py-1"
                              >
                                <span className="truncate">
                                  {w.warehouseName}
                                </span>
                                <span className="font-semibold whitespace-nowrap text-primary">
                                  {w.quantity}
                                </span>
                              </li>
                            ),
                        )}
                      </ul>
                    </td>
                  )}
                  <td className="px-3 py-4 text-sm border-r align-top">
                    {!onlyView && !priceAccessId ? (
                      <ul className="space-y-0.5">
                        {p.prices.map((price) => (
                          <li
                            key={price.priceType.id}
                            className="flex items-center justify-between gap-2 text-xs bg-muted/30 rounded px-2 py-1"
                          >
                            <span className="font-medium truncate">
                              {price.priceType.name}:
                            </span>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span className="font-semibold whitespace-nowrap text-green-600 dark:text-green-500 cursor-default">
                                  {price.price.toFixed(2)}
                                </span>
                              </TooltipTrigger>
                              {usdRate !== null && (
                                <TooltipContent side="top">
                                  <p>
                                    {(price.price * usdRate).toFixed(2)} BYN
                                  </p>
                                </TooltipContent>
                              )}
                            </Tooltip>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-full text-xs font-semibold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 cursor-default">
                            {p.prices
                              .find(
                                (price) =>
                                  price.priceType.id === priceAccessId,
                              )
                              ?.price.toFixed(2) ?? '-'}
                          </span>
                        </TooltipTrigger>
                        {usdRate !== null &&
                          (() => {
                            const found = p.prices.find(
                              (price) => price.priceType.id === priceAccessId,
                            );
                            return found ? (
                              <TooltipContent side="top">
                                <p>
                                  {(found.price * usdRate).toFixed(2)} BYN
                                </p>
                              </TooltipContent>
                            ) : null;
                          })()}
                      </Tooltip>
                    )}
                  </td>
                  {!onlyView && (
                    <td className="px-2 py-4 text-center border-r">
                      {p.textForSearch && (
                        <div className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-green-100 dark:bg-green-900/30">
                          <Check className="w-3.5 h-3.5 text-green-600 dark:text-green-500" />
                        </div>
                      )}
                    </td>
                  )}
                  {!onlyView && (
                    <td className="px-2 py-3 text-center">
                      <div className="grid grid-cols-2 gap-0.5">
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setSelected(p)}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom">
                            <p>Редактировать</p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              disabled={duplicatingId === p.id}
                              onClick={() => handleDuplicate(p)}
                            >
                              <Copy className="w-3.5 h-3.5 text-violet-500" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom">
                            <p>Дублировать</p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setMovePart(p)}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5 text-blue-500" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom">
                            <p>Переместить</p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setPricePartId(p.id)}
                            >
                              <Tags className="w-3.5 h-3.5 text-green-600" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom">
                            <p>Редактировать цены</p>
                          </TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7"
                              onClick={() => setDeletingId(p.id)}
                            >
                              <Trash className="w-3.5 h-3.5 text-destructive" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent side="bottom">
                            <p>Удалить</p>
                          </TooltipContent>
                        </Tooltip>
                      </div>
                    </td>
                  )}
                  {onlyView && clientId && (
                    <td className="px-2 py-3 text-center">
                      {getAvailableQty(p) > 0 ? (
                        (() => {
                          const inCart = cart.some((c) => c.part.id === p.id);
                          return (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className={`h-7 w-7 ${inCart ? 'text-amber-600' : ''}`}
                                  onClick={() => {
                                    if (inCart) {
                                      setCart((prev) => prev.filter((c) => c.part.id !== p.id));
                                      logEvent('cart_remove', { article: p.article, description: p.description });
                                    } else {
                                      setAddingToCartPart(p);
                                      setAddingQty('1');
                                    }
                                  }}
                                >
                                  {inCart ? (
                                    <BookmarkCheck className="w-3.5 h-3.5 text-amber-600" />
                                  ) : (
                                    <BookMarked className="w-3.5 h-3.5 text-amber-600" />
                                  )}
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent side="left">
                                <p>
                                  {inCart ? 'Убрать из корзины' : 'В корзину'}
                                </p>
                              </TooltipContent>
                            </Tooltip>
                          );
                        })()
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      )}

      {/* Мобильная версия таблицы */}
      {isDesktop !== true && (
      <div className="md:hidden space-y-3 pt-2">
        {filteredParts.map((p, index) => (
          <div
            key={p.id}
            className={`border rounded-lg hover:shadow-md transition-shadow ${
              index % 2 === 0 ? 'bg-card' : 'bg-muted/50'
            }`}
          >
            <div className="p-4 space-y-3">
              {!onlyView ? (
                <AdminCardExpander
                  article={p.article}
                  description={p.description}
                  quantityBadge={
                    <div className="inline-flex items-center justify-center px-3 py-1.5 rounded-full text-sm font-semibold bg-primary/10 text-primary">
                      {p.totalQuantity}
                      {(reservationSummary[p.id]?.reservedCount ?? 0) > 0 && (
                        <span className="ml-1.5 text-xs font-normal text-amber-600 dark:text-amber-500">
                          ({reservationSummary[p.id].reservedCount} рез.)
                        </span>
                      )}
                    </div>
                  }
                  details={
                    <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                      {p.brand && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium">Бренд</span>
                          <div className="font-semibold truncate" title={p.brand.name}>{p.brand.name}</div>
                        </div>
                      )}
                      {p.category && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium">Группа</span>
                          <div className="font-semibold truncate" title={p.category.name}>{p.category.name}</div>
                        </div>
                      )}
                      {p.autos.length > 0 && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium">Авто</span>
                          <div className="font-semibold truncate" title={p.autos.map((a) => a.name).join(', ')}>{p.autos.map((a) => a.name).join(', ')}</div>
                        </div>
                      )}
                      {(p.engineVolumes.length > 0 || p.fuelType) && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium">Объем</span>
                          <div className="font-semibold truncate" title={(() => { const v = p.engineVolumes.map((ev) => ev.name).join(', '); const f = p.fuelType?.name; return v && f ? `${v} / ${f}` : v || (f ? `- / ${f}` : '-'); })()}>
                            {(() => { const v = p.engineVolumes.map((ev) => ev.name).join(', '); const f = p.fuelType?.name; return v && f ? `${v} / ${f}` : v || (f ? `- / ${f}` : '-'); })()}
                          </div>
                        </div>
                      )}
                      {(p.year_from != null || p.year_to != null) && (
                        <div className="space-y-1">
                          <span className="text-muted-foreground font-medium">Годы</span>
                          <div className="font-semibold">
                            {p.year_from && p.year_to ? `${p.year_from}-${p.year_to}` : p.year_from ? `от ${p.year_from}` : `до ${p.year_to}`}
                          </div>
                        </div>
                      )}
                    </div>
                  }
                />
              ) : (
                <div className="flex justify-between items-start gap-3">
                  <div className="flex-1 min-w-0 space-y-1">
                    <h3 className="font-mono font-semibold text-sm" title={p.article}>{p.article}</h3>
                    <p className="text-sm text-muted-foreground line-clamp-2" title={p.description}>{p.description}</p>
                  </div>
                  <div className="flex-shrink-0 flex flex-col items-center gap-0.5">
                    <div className="inline-flex items-center justify-center px-3 py-1.5 rounded-full text-sm font-semibold bg-primary/10 text-primary">
                      {warehouseAccessId ? (
                        (() => {
                          const avail = getAvailableQty(p);
                          const total = p.totalQuantity > p.maxNumberShown ? `${p.maxNumberShown}+` : p.totalQuantity;
                          const availLabel = avail > p.maxNumberShown ? `${p.maxNumberShown}+` : avail;
                          return (<>{availLabel}<span className="ml-1 text-xs font-normal text-muted-foreground">({total})</span></>);
                        })()
                      ) : (
                        (() => { const avail = getAvailableQty(p); return avail > p.maxNumberShown ? `${p.maxNumberShown}+` : avail; })()
                      )}
                    </div>
                    {getReservationLabel(p.id) && (
                      <div className="text-xs text-center text-amber-600 dark:text-amber-500 leading-tight max-w-[90px]">{getReservationLabel(p.id)}</div>
                    )}
                    {priceAccessId && (() => {
                      const price = p.prices.find((pr) => pr.priceType.id === priceAccessId);
                      if (!price) return null;
                      return (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <div className="inline-flex items-center justify-center px-2.5 py-1 rounded-full text-sm font-semibold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 cursor-default mt-0.5">
                              {price.price.toFixed(2)}
                            </div>
                          </TooltipTrigger>
                          {usdRate !== null && (
                            <TooltipContent side="top"><p>{(price.price * usdRate).toFixed(2)} BYN</p></TooltipContent>
                          )}
                        </Tooltip>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Цены (только для администратора) */}
              {!onlyView && (
                <div className="pt-3 border-t">
                  <div className="text-xs text-muted-foreground font-medium mb-2">
                    Цены
                  </div>
                  {!priceAccessId ? (
                    <div className="flex flex-wrap gap-2">
                      {p.prices.map((price) => (
                        <Tooltip key={price.priceType.id}>
                          <TooltipTrigger asChild>
                            <div className="inline-flex items-center gap-1.5 bg-green-50 dark:bg-green-900/20 rounded-md px-2.5 py-1.5 text-xs cursor-default">
                              <span className="font-medium text-muted-foreground">
                                {price.priceType.name}:
                              </span>
                              <span className="font-semibold text-green-700 dark:text-green-400">
                                {price.price.toFixed(2)}
                              </span>
                            </div>
                          </TooltipTrigger>
                          {usdRate !== null && (
                            <TooltipContent side="top">
                              <p>{(price.price * usdRate).toFixed(2)} BYN</p>
                            </TooltipContent>
                          )}
                        </Tooltip>
                      ))}
                    </div>
                  ) : (
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className="inline-flex items-center justify-center px-3 py-1.5 rounded-full text-sm font-semibold bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 cursor-default">
                          {p.prices
                            .find(
                              (price) => price.priceType.id === priceAccessId,
                            )
                            ?.price.toFixed(2) ?? '-'}
                        </div>
                      </TooltipTrigger>
                      {usdRate !== null &&
                        (() => {
                          const found = p.prices.find(
                            (price) => price.priceType.id === priceAccessId,
                          );
                          return found ? (
                            <TooltipContent side="top">
                              <p>{(found.price * usdRate).toFixed(2)} BYN</p>
                            </TooltipContent>
                          ) : null;
                        })()}
                    </Tooltip>
                  )}
                </div>
              )}

              {/* Склады */}
              {!onlyView && p.warehouses.some((w) => w.quantity > 0) && (
                <div className="pt-3 border-t">
                  <div className="text-xs text-muted-foreground font-medium mb-2">
                    Склады
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {p.warehouses.map(
                      (w) =>
                        w.quantity > 0 && (
                          <div
                            key={w.warehouseId}
                            className="inline-flex items-center gap-1.5 bg-muted/50 rounded-md px-2.5 py-1.5 text-xs"
                          >
                            <span className="truncate">{w.warehouseName}:</span>
                            <span className="font-semibold text-primary">
                              {w.quantity}
                            </span>
                          </div>
                        ),
                    )}
                  </div>
                </div>
              )}
            </div>

            {onlyView &&
              clientId &&
              getAvailableQty(p) > 0 &&
              (() => {
                const inCart = cart.some((c) => c.part.id === p.id);
                return (
                  <div className="px-4 pb-3">
                    <Button
                      variant="outline"
                      size="sm"
                      className={`w-full ${
                        inCart
                          ? 'text-amber-700 border-amber-500 bg-amber-50 dark:bg-amber-900/20 dark:border-amber-600'
                          : 'text-amber-700 border-amber-300 hover:bg-amber-50 dark:text-amber-400 dark:border-amber-700 dark:hover:bg-amber-900/20'
                      }`}
                      onClick={() => {
                        if (inCart) {
                          setCart((prev) => prev.filter((c) => c.part.id !== p.id));
                          logEvent('cart_remove', { article: p.article, description: p.description });
                        } else {
                          setAddingToCartPart(p);
                          setAddingQty('1');
                        }
                      }}
                    >
                      {inCart ? (
                        <>
                          <BookmarkCheck className="w-4 h-4 mr-2" />В корзине
                        </>
                      ) : (
                        <>
                          <BookMarked className="w-4 h-4 mr-2" />В корзину
                        </>
                      )}
                    </Button>
                  </div>
                );
              })()}

            {!onlyView && (
              <div className="flex items-center justify-between px-4 py-3 bg-muted/30 rounded-b-lg border-t">
                <div className="flex items-center gap-2">
                  {p.textForSearch && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-green-600 dark:text-green-500 bg-green-50 dark:bg-green-900/20 px-2.5 py-1 rounded-md">
                      <Check className="h-3.5 w-3.5" />
                      <span>Текст</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setSelected(p)}
                      >
                        <Pencil className="w-4 h-4" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      <p>Редактировать</p>
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        disabled={duplicatingId === p.id}
                        onClick={() => handleDuplicate(p)}
                      >
                        <Copy className="w-4 h-4 text-violet-500" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      <p>Дублировать</p>
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setMovePart(p)}
                      >
                        <ArrowRightLeft className="w-4 h-4 text-blue-500" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      <p>Переместить</p>
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setPricePartId(p.id)}
                      >
                        <Tags className="w-4 h-4 text-green-600" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      <p>Цены</p>
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9"
                        onClick={() => setDeletingId(p.id)}
                      >
                        <Trash className="w-4 h-4 text-destructive" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom">
                      <p>Удалить</p>
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      )}

      {/* Пагинация */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-6 p-4 bg-muted/30 rounded-lg border">
        <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
          <Label
            htmlFor="pageSize"
            className="text-sm font-medium whitespace-nowrap"
          >
            Показать:
          </Label>
          <select
            id="pageSize"
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="border border-border bg-background rounded-md px-3 py-1.5 text-sm font-medium shadow-sm hover:bg-accent transition-colors focus:outline-none focus:ring-2 focus:ring-ring"
          >
            <option value={25}>25</option>
            <option value={50}>50</option>
            <option value={100}>100</option>
            <option value={200}>200</option>
          </select>
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            из{' '}
            <span className="font-semibold text-foreground">{totalItems}</span>{' '}
            записей
          </span>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3">
          <span className="text-sm text-muted-foreground whitespace-nowrap">
            Страница{' '}
            <span className="font-semibold text-foreground">{currentPage}</span>{' '}
            из{' '}
            <span className="font-semibold text-foreground">{totalPages}</span>
          </span>

          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={goToFirstPage}
              disabled={currentPage === 1}
              className="h-9 w-9 p-0 hidden sm:inline-flex"
              title="Первая страница"
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={goToPreviousPage}
              disabled={currentPage === 1}
              className="h-9 w-9 p-0"
              title="Предыдущая страница"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>

            {/* Показываем номера страниц */}
            <div className="hidden sm:flex items-center gap-1">
              {(() => {
                const pages = [];
                const maxVisiblePages = 5;
                let startPage = Math.max(
                  1,
                  currentPage - Math.floor(maxVisiblePages / 2),
                );
                const endPage = Math.min(
                  totalPages,
                  startPage + maxVisiblePages - 1,
                );

                if (endPage - startPage + 1 < maxVisiblePages) {
                  startPage = Math.max(1, endPage - maxVisiblePages + 1);
                }

                for (let i = startPage; i <= endPage; i++) {
                  pages.push(
                    <Button
                      key={i}
                      variant={i === currentPage ? 'default' : 'outline'}
                      size="sm"
                      onClick={() => goToPage(i)}
                      className="h-9 min-w-[36px] px-3 font-medium"
                    >
                      {i}
                    </Button>,
                  );
                }
                return pages;
              })()}
            </div>

            <Button
              variant="outline"
              size="sm"
              onClick={goToNextPage}
              disabled={currentPage === totalPages}
              className="h-9 w-9 p-0"
              title="Следующая страница"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={goToLastPage}
              disabled={currentPage === totalPages}
              className="h-9 w-9 p-0 hidden sm:inline-flex"
              title="Последняя страница"
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
      <Dialog
        open={!!selected || creating}
        onOpenChange={() => {
          setSelected(null);
          setCreating(false);
        }}
      >
        <DialogContent
          className="sm:max-w-2xl max-h-[90vh] p-0 flex flex-col overflow-hidden"
          onKeyDown={handleFormKeyDown}
        >
          <div className="sticky top-0 z-10 bg-background border-b px-6 py-4 flex-shrink-0 flex items-center justify-between">
            <DialogTitle>
              {creating ? 'Добавить деталь' : 'Редактировать деталь'}
            </DialogTitle>
            <Button
              data-form-submit
              title="Ctrl/⌘+Enter"
              onClick={() => autopartModalRef.current?.handleSubmit()}
              disabled={submitting}
              size="sm"
            >
              {submitting
                ? 'Сохранение...'
                : creating
                  ? 'Добавить'
                  : 'Сохранить'}
            </Button>
          </div>
          <div className="overflow-y-auto flex-1 px-6 py-4">
            <AutopartModal
              ref={autopartModalRef}
              part={selected}
              onClose={() => {
                setSelected(null);
                setCreating(false);
              }}
              onSubmit={handleSubmitForm}
              submitting={submitting}
              isNew={creating}
            />
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!movePart} onOpenChange={() => setMovePart(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogTitle>Переместить деталь</DialogTitle>
          {movePart && (
            <MovePartModal
              part={movePart}
              onClose={() => setMovePart(null)}
              onStockUpdated={(newWarehouses) => {
                setLocalParts((prev) =>
                  prev.map((p) =>
                    p.id === movePart.id
                      ? {
                          ...p,
                          warehouses: newWarehouses,
                          totalQuantity: newWarehouses.reduce(
                            (s, w) => s + w.quantity,
                            0,
                          ),
                        }
                      : p,
                  ),
                );
              }}
              onMoved={(fromId, toId, qty) => {
                setLocalParts((prev) =>
                  prev.map((p) => {
                    if (p.id !== movePart.id) return p;
                    let toExists = false;
                    const updated = p.warehouses.map((w) => {
                      if (w.warehouseId === fromId)
                        return { ...w, quantity: w.quantity - qty };
                      if (w.warehouseId === toId) {
                        toExists = true;
                        return { ...w, quantity: w.quantity + qty };
                      }
                      return w;
                    });
                    if (!toExists) {
                      updated.push({
                        warehouseId: toId,
                        warehouseName: `Склад #${toId}`,
                        quantity: qty,
                      });
                    }
                    const filtered = updated.filter((w) => w.quantity > 0);
                    return {
                      ...p,
                      warehouses: filtered,
                      totalQuantity: filtered.reduce(
                        (s, w) => s + w.quantity,
                        0,
                      ),
                    };
                  }),
                );
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!logsPartId} onOpenChange={() => setLogsPartId(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogTitle>История изменений</DialogTitle>
          {logsPartId && <LogsModal autopartId={logsPartId} />}
        </DialogContent>
      </Dialog>

      <Dialog open={!!deletingId} onOpenChange={() => setDeletingId(null)}>
        <DialogContent className="max-w-sm text-center">
          <DialogTitle>Удалить деталь?</DialogTitle>
          <p className="text-sm text-muted-foreground">
            Это действие необратимо. Вы уверены, что хотите удалить деталь?
          </p>

          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setDeletingId(null)}>
              Отмена
            </Button>
            <Button
              variant="destructive"
              onClick={() => deletingId && handleConfirmDelete(deletingId)}
            >
              Удалить
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={!!pricePartId} onOpenChange={() => setPricePartId(null)}>
        <DialogContent className="sm:max-w-xl">
          <DialogTitle>Цены по типам</DialogTitle>
          {pricePartId && (
            <PriceEditModal
              autopartId={pricePartId}
              onClose={() => setPricePartId(null)}
              onSaved={(updatedPrices) => {
                setLocalParts((prev) =>
                  prev.map((p) =>
                    p.id === pricePartId
                      ? {
                          ...p,
                          prices: updatedPrices
                            .filter((pr) => pr.price !== null)
                            .map((pr) => ({
                              priceType: {
                                id: pr.priceTypeId,
                                name: pr.priceTypeName,
                              },
                              price: pr.price as number,
                            })),
                        }
                      : p,
                  ),
                );
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {reservingPart && (
        <ReservationModal
          part={reservingPart}
          warehouseAccessId={warehouseAccessId ?? null}
          reservedCount={
            reservationSummary[reservingPart.id]?.reservedCount ?? 0
          }
          onClose={() => setReservingPart(null)}
          onSuccess={() => setReservingPart(null)}
        />
      )}

      {showBulkReservation && (
        <BulkReservationModal
          cart={cart}
          warehouseAccessId={warehouseAccessId ?? null}
          priceAccessId={priceAccessId ?? null}
          reservationSummary={reservationSummary}
          onClose={() => setShowBulkReservation(false)}
          onSuccess={(succeededIds) => {
            logEvent('cart_checkout', {
              itemCount: cart.length,
              successCount: succeededIds.length,
              items: cart.map((c) => ({ article: c.part.article, quantity: c.quantity })),
            });
            setCart((prev) => prev.filter((c) => !succeededIds.includes(c.part.id)));
            setShowBulkReservation(false);
          }}
          onItemRemoved={(partId) =>
            setCart((prev) => prev.filter((c) => c.part.id !== partId))
          }
          onQuantityChange={(partId, qty) =>
            setCart((prev) => prev.map((c) => c.part.id === partId ? { ...c, quantity: qty } : c))
          }
        />
      )}

      {addingToCartPart && (
        <Dialog open onOpenChange={() => setAddingToCartPart(null)}>
          <DialogContent className="max-w-xs" onKeyDown={handleFormKeyDown}>
            <DialogTitle>Добавить в корзину</DialogTitle>
            <div className="space-y-3 pt-1">
              <p className="text-sm">
                <span className="font-mono font-semibold">{addingToCartPart.article}</span>
                {addingToCartPart.description && (
                  <span className="text-muted-foreground ml-1">— {addingToCartPart.description}</span>
                )}
              </p>
              <p className="text-xs text-muted-foreground">
                Доступно: <span className="font-semibold text-primary">{getAvailableQty(addingToCartPart)} шт.</span>
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 flex-shrink-0"
                  onClick={() => setAddingQty((prev) => String(Math.max(1, (parseInt(prev) || 1) - 1)))}
                >
                  <Minus className="w-3.5 h-3.5" />
                </Button>
                <Input
                  type="text"
                  inputMode="numeric"
                  value={addingQty}
                  className="text-center"
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '' || /^\d*$/.test(val)) setAddingQty(val);
                  }}
                  onBlur={() => {
                    const n = parseInt(addingQty);
                    const avail = getAvailableQty(addingToCartPart);
                    if (!n || n < 1) setAddingQty('1');
                    else if (n > avail) setAddingQty(String(avail));
                  }}
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 flex-shrink-0"
                  onClick={() => {
                    const avail = getAvailableQty(addingToCartPart);
                    setAddingQty((prev) => String(Math.min(avail, (parseInt(prev) || 1) + 1)));
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              </div>
              <div className="flex gap-2 pt-1">
                <Button variant="outline" className="flex-1" onClick={() => setAddingToCartPart(null)}>
                  Отмена
                </Button>
                <Button
                  data-form-submit
                  className="flex-1 bg-amber-600 hover:bg-amber-700 text-white"
                  onClick={() => {
                    const qty = Math.max(1, parseInt(addingQty) || 1);
                    setCart((prev) => [...prev, { part: addingToCartPart!, quantity: qty }]);
                    logEvent('cart_add', { article: addingToCartPart!.article, description: addingToCartPart!.description });
                    setAddingToCartPart(null);
                  }}
                >
                  В корзину
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {showMyOrders && <MyOrdersModal onClose={() => setShowMyOrders(false)} />}

      {showMyReservations && (
        <MyReservationsModal onClose={() => setShowMyReservations(false)} />
      )}

      {/* Модальное окно фильтров (только мобильные) */}
      <Dialog open={showFiltersModal} onOpenChange={setShowFiltersModal}>
        <DialogContent
          key={String(showFiltersModal)}
          className="max-w-[95vw] w-full max-h-[90vh] p-0 flex flex-col rounded-2xl overflow-hidden"
          style={{ height: '90vh', maxHeight: '90vh' }}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
          }}
        >
          <div
            ref={filtersModalTitleRef}
            className="sticky top-0 z-10 bg-background border-b px-6 py-4 flex-shrink-0"
          >
            <div className="flex items-center justify-between">
              <DialogTitle className="flex items-center gap-2 text-lg">
                <Filter className="w-5 h-5 text-primary" />
                Фильтры
                {getActiveFiltersCount() > 0 && (
                  <span className="inline-flex items-center justify-center h-6 min-w-[24px] px-2 text-xs font-bold rounded-full bg-primary text-primary-foreground">
                    {getActiveFiltersCount()}
                  </span>
                )}
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowFiltersModal(false)}
                className="h-8 w-8 rounded-full hover:bg-destructive/10 hover:text-destructive"
                title="Закрыть"
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
          </div>

          <div
            ref={(el) => {
              filtersModalContentRef.current = el;
              if (el) {
                el.scrollTop = 0;
              }
            }}
            className="overflow-y-auto flex-1 min-h-0"
          >
            <div className="px-6 py-4 space-y-4">
              {/* Поиск */}
              <div className="space-y-2">
                <Label htmlFor="modal-search" className="text-sm font-semibold">
                  Поиск
                </Label>
                <Input
                  ref={searchModalInputRef}
                  id="modal-search"
                  placeholder="Поиск по описанию или артикулу"
                  // модалка перемонтируется при открытии — подставляем текущий запрос
                  defaultValue={searchFilter}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  className="w-full"
                  autoFocus={false}
                />
              </div>

              {/* Поиск по VIN */}
              <div className="space-y-2 rounded-lg border p-3">
                <Label className="text-sm font-semibold">Подбор по VIN</Label>
                <VinSearchPanel
                  autos={autos}
                  engineVolumes={engineVolumes}
                  fuelTypes={fuelTypes ?? []}
                  vin={vinValue}
                  onVinChange={setVinValue}
                  onApply={applyVinMatch}
                  countParts={countPartsForVin}
                />
              </div>

              {/* Только в наличии */}
              <Label className="flex items-center gap-3 rounded-lg border px-4 py-3 cursor-pointer hover:bg-accent/50 has-[[aria-checked=true]]:border-blue-600 has-[[aria-checked=true]]:bg-blue-50 dark:has-[[aria-checked=true]]:border-blue-900 dark:has-[[aria-checked=true]]:bg-blue-950">
                <Checkbox
                  id="modal-inStock"
                  checked={onlyInStock}
                  onCheckedChange={handleOnlyInStockChange}
                  className="data-[state=checked]:border-blue-600 data-[state=checked]:bg-blue-600 data-[state=checked]:text-white dark:data-[state=checked]:border-blue-700 dark:data-[state=checked]:bg-blue-700"
                />
                <div className="flex-1">
                  <p className="text-sm font-medium leading-none">В наличии</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Показывать только товары в наличии
                  </p>
                </div>
              </Label>

              {/* Авто */}
              <div className="space-y-2">
                <Label className="text-sm font-semibold">Авто</Label>

                {/* Марки авто */}
                <MobileFilterSection
                  title="Марки авто"
                  count={selectedAutos.length}
                >
                  <Command className="rounded-md">
                    <CommandInput placeholder="Поиск марки..." />
                    <CommandList className="max-h-[150px]">
                      <CommandEmpty>Марка не найдена</CommandEmpty>
                      <CommandGroup>
                        {autos.map((auto) => {
                          const autoName = auto.name;
                          if (!autoName) return null;
                          const isSelected = selectedAutos.includes(autoName);
                          return (
                            <CommandItem
                              key={autoName}
                              onSelect={() => {
                                const newAutos = isSelected
                                  ? selectedAutos.filter(
                                      (name) => name !== autoName,
                                    )
                                  : [...selectedAutos, autoName];
                                handleAutoChange(newAutos);
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <Check
                                  className={`h-4 w-4 ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                                {autoName}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                  {selectedAutos.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedAutos.map((auto) => (
                        <span
                          key={auto}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                          onClick={() =>
                            handleAutoChange(
                              selectedAutos.filter((a) => a !== auto),
                            )
                          }
                        >
                          {auto}
                          <X className="w-3 h-3" />
                        </span>
                      ))}
                    </div>
                  )}
                </MobileFilterSection>

                {/* Объемы двигателя */}
                <MobileFilterSection
                  title="Объемы двигателя"
                  count={selectedEngineVolumes.length}
                >
                  <Command className="rounded-md">
                    <CommandInput placeholder="Поиск объема..." />
                    <CommandList className="max-h-[150px]">
                      <CommandEmpty>Объем не найден</CommandEmpty>
                      <CommandGroup>
                        {engineVolumes.map((ev) => {
                          const volumeName = ev.name;
                          if (!volumeName) return null;
                          const isSelected =
                            selectedEngineVolumes.includes(volumeName);
                          return (
                            <CommandItem
                              key={ev.id}
                              onSelect={() => {
                                const newVolumes = isSelected
                                  ? selectedEngineVolumes.filter(
                                      (name) => name !== volumeName,
                                    )
                                  : [...selectedEngineVolumes, volumeName];
                                setSelectedEngineVolumes(newVolumes);
                                setCurrentPage(1);
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <Check
                                  className={`h-4 w-4 ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                                {volumeName}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                  {selectedEngineVolumes.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedEngineVolumes.map((volume) => (
                        <span
                          key={volume}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                          onClick={() =>
                            setSelectedEngineVolumes(
                              selectedEngineVolumes.filter((v) => v !== volume),
                            )
                          }
                        >
                          {volume}
                          <X className="w-3 h-3" />
                        </span>
                      ))}
                    </div>
                  )}
                </MobileFilterSection>

                {/* Виды топлива */}
                {fuelTypes.length > 0 && (
                  <MobileFilterSection
                    title="Виды топлива"
                    count={selectedFuelTypes.length}
                  >
                    <Command className="rounded-md">
                      <CommandInput placeholder="Поиск вида топлива..." />
                      <CommandList className="max-h-[150px]">
                        <CommandEmpty>Вид топлива не найден</CommandEmpty>
                        <CommandGroup>
                          {fuelTypes.map((ft) => {
                            const fuelTypeName = ft.name;
                            if (!fuelTypeName) return null;
                            const isSelected =
                              selectedFuelTypes.includes(fuelTypeName);
                            return (
                              <CommandItem
                                key={ft.id}
                                onSelect={() => {
                                  const newFuelTypes = isSelected
                                    ? selectedFuelTypes.filter(
                                        (name) => name !== fuelTypeName,
                                      )
                                    : [...selectedFuelTypes, fuelTypeName];
                                  setSelectedFuelTypes(newFuelTypes);
                                  setCurrentPage(1);
                                }}
                              >
                                <div className="flex items-center gap-2">
                                  <Check
                                    className={`h-4 w-4 ${
                                      isSelected ? 'opacity-100' : 'opacity-0'
                                    }`}
                                  />
                                  {fuelTypeName}
                                </div>
                              </CommandItem>
                            );
                          })}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                    {selectedFuelTypes.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {selectedFuelTypes.map((fuelType) => (
                          <span
                            key={fuelType}
                            className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-0.5 rounded-md cursor-pointer hover:bg-primary/20"
                            onClick={() =>
                              setSelectedFuelTypes(
                                selectedFuelTypes.filter(
                                  (ft) => ft !== fuelType,
                                ),
                              )
                            }
                          >
                            {fuelType}
                            <span className="text-xs">×</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </MobileFilterSection>
                )}

                {/* Год */}
                <div className="space-y-2">
                  <Label
                    htmlFor="modal-year"
                    className="text-xs text-muted-foreground"
                  >
                    Год выпуска
                  </Label>
                  <Input
                    id="modal-year"
                    type="number"
                    placeholder="Введите год"
                    value={filterYear}
                    onFocus={(e) => e.target.select()}
                    onChange={(e) => {
                      setFilterYear(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="h-9"
                    min="1900"
                    max="2100"
                  />
                </div>
              </div>

              {/* Группы */}
              <MobileFilterSection
                title="Группы"
                count={selectedCategories.length}
              >
                <Command className="rounded-md">
                  <CommandInput placeholder="Поиск группы..." />
                  <CommandList className="max-h-[150px]">
                    <CommandEmpty>Группа не найдена</CommandEmpty>
                    <CommandGroup>
                      {categories.map((category) => {
                        const categoryName = category.name;
                        const isSelected =
                          selectedCategories.includes(categoryName);
                        return (
                          <CommandItem
                            key={categoryName}
                            onSelect={() => {
                              const newCategories = isSelected
                                ? selectedCategories.filter(
                                    (name) => name !== categoryName,
                                  )
                                : [...selectedCategories, categoryName];
                              handleCategoryChange(newCategories);
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <Check
                                className={`h-4 w-4 ${
                                  isSelected ? 'opacity-100' : 'opacity-0'
                                }`}
                              />
                              {categoryName}
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
                {selectedCategories.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {selectedCategories.map((category) => (
                      <span
                        key={category}
                        className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                        onClick={() =>
                          handleCategoryChange(
                            selectedCategories.filter((c) => c !== category),
                          )
                        }
                      >
                        {category}
                        <X className="w-3 h-3" />
                      </span>
                    ))}
                  </div>
                )}
              </MobileFilterSection>

              {/* Бренды */}
              <MobileFilterSection
                title="Бренды"
                count={selectedBrands.length}
              >
                <Command className="rounded-md">
                  <CommandInput placeholder="Поиск бренда..." />
                  <CommandList className="max-h-[150px]">
                    <CommandEmpty>Бренд не найден</CommandEmpty>
                    <CommandGroup>
                      {brands.map((b) => {
                        const isSelected = selectedBrands.includes(b.name);
                        return (
                          <CommandItem
                            key={b.id}
                            onSelect={() => {
                              const newBrands = isSelected
                                ? selectedBrands.filter(
                                    (name) => name !== b.name,
                                  )
                                : [...selectedBrands, b.name];
                              handleBrandChange(newBrands);
                            }}
                          >
                            <div className="flex items-center gap-2">
                              <Check
                                className={`h-4 w-4 ${
                                  isSelected ? 'opacity-100' : 'opacity-0'
                                }`}
                              />
                              {b.name}
                            </div>
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
                {selectedBrands.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {selectedBrands.map((brand) => (
                      <span
                        key={brand}
                        className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                        onClick={() =>
                          handleBrandChange(
                            selectedBrands.filter((b) => b !== brand),
                          )
                        }
                      >
                        {brand}
                        <X className="w-3 h-3" />
                      </span>
                    ))}
                  </div>
                )}
              </MobileFilterSection>

              {/* Базы */}
              {!onlyView && (
                <MobileFilterSection
                  title="Базы"
                  count={selectedWarehouses.length}
                >
                  <Command className="rounded-md">
                    <CommandInput placeholder="Поиск базы..." />
                    <CommandList className="max-h-[150px]">
                      <CommandEmpty>База не найдена</CommandEmpty>
                      <CommandGroup>
                        {warehouses.map((w) => {
                          const isSelected = selectedWarehouses.includes(
                            w.name,
                          );
                          return (
                            <CommandItem
                              key={w.id}
                              onSelect={() => {
                                const newWarehouses = isSelected
                                  ? selectedWarehouses.filter(
                                      (name) => name !== w.name,
                                    )
                                  : [...selectedWarehouses, w.name];
                                handleWarehouseChange(newWarehouses);
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <Check
                                  className={`h-4 w-4 ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                                {w.name}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                  {selectedWarehouses.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedWarehouses.map((warehouse) => (
                        <span
                          key={warehouse}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                          onClick={() =>
                            handleWarehouseChange(
                              selectedWarehouses.filter((w) => w !== warehouse),
                            )
                          }
                        >
                          {warehouse}
                          <X className="w-3 h-3" />
                        </span>
                      ))}
                    </div>
                  )}
                </MobileFilterSection>
              )}

              {/* Текст для поиска */}
              {!onlyView && (
                <MobileFilterSection
                  title="Текст для поиска"
                  count={selectedTextsForSearch.length}
                >
                  <Command className="rounded-md">
                    <CommandInput placeholder="Поиск текста..." />
                    <CommandList className="max-h-[150px]">
                      <CommandEmpty>Текст не найден</CommandEmpty>
                      <CommandGroup>
                        {textsForSearch.map((textForSearch) => {
                          const text = textForSearch.text;
                          if (!text) return;
                          const isSelected =
                            selectedTextsForSearch.includes(text);
                          return (
                            <CommandItem
                              key={text}
                              onSelect={() => {
                                const newTexts = isSelected
                                  ? selectedTextsForSearch.filter(
                                      (textContent) => textContent !== text,
                                    )
                                  : [...selectedTextsForSearch, text];
                                handleTextsForSearchChange(newTexts);
                              }}
                            >
                              <div className="flex items-center gap-2">
                                <Check
                                  className={`h-4 w-4 ${
                                    isSelected ? 'opacity-100' : 'opacity-0'
                                  }`}
                                />
                                {text}
                              </div>
                            </CommandItem>
                          );
                        })}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                  {selectedTextsForSearch.length > 0 && (
                    <div className="flex flex-wrap gap-1 mt-1">
                      {selectedTextsForSearch.map((text) => (
                        <span
                          key={text}
                          className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                          onClick={() =>
                            handleTextsForSearchChange(
                              selectedTextsForSearch.filter((t) => t !== text),
                            )
                          }
                        >
                          {text}
                          <X className="w-3 h-3" />
                        </span>
                      ))}
                    </div>
                  )}
                </MobileFilterSection>
              )}

            </div>
          </div>

          {/* Кнопки действий */}
          <div className="bg-background border-t px-6 py-4 flex gap-3 flex-shrink-0">
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => {
                resetFilters();
              }}
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Сбросить
            </Button>
            <Button
              className="flex-1"
              onClick={() => setShowFiltersModal(false)}
            >
              Применить
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
