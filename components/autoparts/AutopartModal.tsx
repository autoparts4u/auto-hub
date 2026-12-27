"use client";

import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Check, ChevronsUpDown, X } from "lucide-react";
import { AutopartWithStock, AutopartFormData } from "@/app/types/autoparts";
import {
  Auto,
  Brands,
  Categories,
  EngineVolume,
  FuelType,
  TextForAuthopartsSearch,
  Warehouses,
} from "@prisma/client";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import clsx from "clsx";

interface AutopartModalRef {
  handleSubmit: () => Promise<void>;
}

interface AutopartModalProps {
  part?: AutopartWithStock | null;
  isNew?: boolean;
  onClose: () => void;
  onSubmit?: (formData: AutopartFormData) => Promise<void>;
  submitting?: boolean;
}

export const AutopartModal = forwardRef<AutopartModalRef, AutopartModalProps>(
  ({ part, onSubmit }, ref) => {
  const [article, setArticle] = useState(part?.article ?? "");
  const [description, setDescription] = useState(part?.description ?? "");
  // Короткое описание: включается галочкой, в поле по умолчанию подставляется
  // полное описание — админ удаляет лишнее
  const [useShortDescription, setUseShortDescription] = useState<boolean>(
    Boolean(part?.shortDescription)
  );
  const [shortDescription, setShortDescription] = useState<string>(
    part?.shortDescription ?? ""
  );
  const [maxNumberShown, setMaxNumberShown] = useState<string>(
    part?.maxNumberShown?.toString() ?? "5"
  );
  // Переключатель показывает обратное значение поля invisible: по умолчанию деталь видна
  const [visibleToClients, setVisibleToClients] = useState<boolean>(
    !(part?.invisible ?? false)
  );
  const [yearFrom, setYearFrom] = useState<string>(
    part?.year_from?.toString() ?? ""
  );
  const [yearTo, setYearTo] = useState<string>(
    part?.year_to?.toString() ?? ""
  );
  const [brandId, setBrandId] = useState<string>(
    part?.brand?.id.toString() ?? ""
  );
  const [categoryId, setCategoryId] = useState<string>(
    part?.category?.id.toString() ?? ""
  );
  const [selectedAutos, setSelectedAutos] = useState<Auto[]>(part?.autos ?? []);
  const [selectedEngineVolumes, setSelectedEngineVolumes] = useState<EngineVolume[]>(part?.engineVolumes ?? []);
  const [textForSearchId, setTextForSearchId] = useState<string>(
    part?.textForSearch?.id.toString() ?? ""
  );
  const [fuelTypeId, setFuelTypeId] = useState<string>(
    part?.fuelType?.id.toString() ?? ""
  );
  const [brands, setBrands] = useState<Brands[]>([]);
  const [categories, setCategories] = useState<Categories[]>([]);
  const [autos, setAutos] = useState<Auto[]>([]);
  const [engineVolumes, setEngineVolumes] = useState<EngineVolume[]>([]);
  const [textsForSearch, setTextsForSearch] = useState<
    TextForAuthopartsSearch[]
  >([]);
  const [fuelTypes, setFuelTypes] = useState<FuelType[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouses[]>([]);
  const [stockByWarehouse, setStockByWarehouse] = useState<
    Record<string, number>
  >({});
  const [loading, setLoading] = useState(true);

  const [analogueSearch, setAnalogueSearch] = useState("");
  const [analogueResults, setAnalogueResults] = useState<AutopartWithStock[]>(
    []
  );
  const [analogues, setAnalogues] = useState<AutopartWithStock[]>([]);
  const [isAnalogueDropdownOpen, setIsAnalogueDropdownOpen] = useState(false);
  const [isSearching, setIsSearching] = useState(false);

  const [brandOpen, setBrandOpen] = useState(false);
  const [categoryOpen, setCategoryOpen] = useState(false);
  const [autoOpen, setAutoOpen] = useState(false);
  const [engineVolumeOpen, setEngineVolumeOpen] = useState(false);
  const [textForSearchOpen, setTextForSearchOpen] = useState(false);
  const [fuelTypeOpen, setFuelTypeOpen] = useState(false);

  const [touched, setTouched] = useState({
    article: false,
    description: false,
    brandId: false,
    categoryId: false,
    selectedAutos: false,
    selectedEngineVolumes: false,
    textForSearchId: false,
  });

  const articleRef = useRef<HTMLInputElement>(null);

  useImperativeHandle(ref, () => ({
    handleSubmit,
  }));

  // Загрузка данных при открытии модалки
  useEffect(() => {
    const load = async () => {
      const [
        brandsRes,
        categoriesRes,
        warehousesRes,
        autosRes,
        engineVolumesRes,
        textsForSearchRes,
        fuelTypesRes,
      ] = await Promise.all([
        fetch("/api/brands"),
        fetch("/api/categories"),
        fetch("/api/warehouses"),
        fetch("/api/autos"),
        fetch("/api/engine-volumes"),
        fetch("/api/texts-for-search"),
        fetch("/api/fuel-types"),
      ]);
      const [
        brandsData,
        categoriesData,
        warehousesData,
        autosData,
        engineVolumesData,
        textsForSearchData,
        fuelTypesData,
      ] = await Promise.all([
        brandsRes.json(),
        categoriesRes.json(),
        warehousesRes.json(),
        autosRes.json(),
        engineVolumesRes.json(),
        textsForSearchRes.json(),
        fuelTypesRes.json(),
      ]);
      setBrands(brandsData);
      setCategories(categoriesData);
      setWarehouses(warehousesData);
      setAutos(autosData);
      setEngineVolumes(engineVolumesData);
      setTextsForSearch(textsForSearchData);
      setFuelTypes(fuelTypesData);

      if (part) {
        const initialStock: Record<string, number> = {};
        part.warehouses.forEach((w) => {
          initialStock[w.warehouseId] = w.quantity;
        });
        warehousesData.forEach((w: Warehouses) => {
          if (!initialStock[w.id]) initialStock[w.id] = 0;
        });
        setStockByWarehouse(initialStock);

        // Загрузка аналогов для существующей запчасти
        const analoguesRes = await fetch(`/api/autoparts/${part.id}/analogues`);
        if (analoguesRes.ok) {
          const analoguesData = await analoguesRes.json();
          setAnalogues(analoguesData);
        }
      } else {
        setStockByWarehouse(
          Object.fromEntries(warehousesData.map((w: Warehouses) => [w.id, 0]))
        );
      }

      setLoading(false);
    };
    load();
    articleRef.current?.focus();
  }, [part]);

  // Поиск аналогов по артикулу/описанию
  useEffect(() => {
    if (!analogueSearch.trim()) {
      setAnalogueResults([]);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setIsSearching(true);
      const res = await fetch(`/api/autoparts/search?q=${analogueSearch}`);
      setIsSearching(false);
      if (res.ok) {
        const data = await res.json();
        setAnalogueResults(data);
      }
    }, 300);

    return () => clearTimeout(delayDebounce);
  }, [analogueSearch]);

  const handleAddAnalogue = (analogue: AutopartWithStock) => {
    setAnalogues((prev) => [...prev, analogue]); // не проверяем дубликаты
    setAnalogueResults((prev) => prev.filter((p) => p.id !== analogue.id));
  };

  // Отцепить текст для поиска от текущей позиции (сам текст в справочнике остаётся)
  const clearTextForSearch = () => {
    setTextForSearchId("");
    setTouched((prev) => ({ ...prev, textForSearchId: true }));
    setTextForSearchOpen(false);
  };

  const getFormData = (): AutopartFormData => {
    const stock = Object.entries(stockByWarehouse)
      .filter(([, qty]) => qty > 0)
      .map(([warehouseId, quantity]) => ({
        warehouseId: Number(warehouseId),
        quantity,
      }));

    const analogueIds = analogues.map((a) => a.id);
    const autoIds = selectedAutos.map((a) => a.id);
    const engineVolumeIds = selectedEngineVolumes.map((ev) => ev.id);

    return {
      article,
      description,
      shortDescription:
        useShortDescription && shortDescription.trim()
          ? shortDescription.trim()
          : null,
      maxNumberShown: Number(maxNumberShown),
      invisible: !visibleToClients,
      brandId: Number(brandId),
      categoryId: Number(categoryId),
      autoIds,
      engineVolumeIds,
      yearFrom: yearFrom ? Number(yearFrom) : undefined,
      yearTo: yearTo ? Number(yearTo) : undefined,
      textForSearchId: textForSearchId ? Number(textForSearchId) : undefined,
      fuelTypeId: fuelTypeId ? Number(fuelTypeId) : undefined,
      stock,
      analogueIds,
    };
  };

  const validateForm = () => {
    setTouched({
      article: true,
      description: true,
      brandId: true,
      categoryId: true,
      selectedAutos: true,
      selectedEngineVolumes: true,
      textForSearchId: true,
    });

    if (!article || !description || !brandId || !categoryId) {
      toast.error("Пожалуйста, заполните обязательные поля: артикул, описание, бренд и категория");
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    const formData = getFormData();
    
    if (onSubmit) {
      await onSubmit(formData);
    }
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Артикул
          </label>
          <Input
            ref={articleRef}
            value={article}
            onChange={(e) => setArticle(e.target.value)}
            onBlur={() => setTouched((prev) => ({ ...prev, article: true }))}
            className={clsx({ "border-red-500": touched.article && !article })}
          />
        </div>
        {touched.article && !article && (
          <p className="text-sm text-red-500 ml-[16.66%]">Поле обязательно</p>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Описание
          </label>
          <Input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            onBlur={() =>
              setTouched((prev) => ({ ...prev, description: true }))
            }
            className={clsx({
              "border-red-500": touched.description && !description,
            })}
          />
        </div>
        {touched.description && !description && (
          <p className="text-sm text-red-500 ml-[16.66%]">Поле обязательно</p>
        )}
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="w-1/6" />
          <div className="flex items-center gap-2">
            <Checkbox
              id="autopart-use-short-description"
              checked={useShortDescription}
              onCheckedChange={(checked) => {
                const next = checked === true;
                setUseShortDescription(next);
                // При включении подставляем полное описание как заготовку
                if (next && !shortDescription.trim()) {
                  setShortDescription(description);
                }
              }}
            />
            <label
              htmlFor="autopart-use-short-description"
              className="text-sm font-medium cursor-pointer"
            >
              Добавить короткое описание
            </label>
          </div>
        </div>
        {useShortDescription && (
          <>
            <div className="flex items-start gap-2">
              <label
                htmlFor="autopart-short-description"
                className="w-1/6 text-sm font-medium text-right pt-2"
              >
                Короткое описание
              </label>
              <Textarea
                id="autopart-short-description"
                rows={2}
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <div className="w-1/6" />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs text-muted-foreground"
                onClick={() => setShortDescription(description)}
              >
                Подставить полное описание
              </Button>
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Максимум на складе
          </label>
          <Input
            type="number"
            min={1}
            value={maxNumberShown}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setMaxNumberShown(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label
            htmlFor="autopart-visibility"
            className="w-1/6 text-sm font-medium text-right"
          >
            Видимость
          </label>
          <div className="flex items-center gap-2">
            <Switch
              id="autopart-visibility"
              checked={visibleToClients}
              onCheckedChange={setVisibleToClients}
            />
            <span className="text-sm text-muted-foreground">
              {visibleToClients
                ? "Показывать клиентам"
                : "Скрыта — видна только администратору"}
            </span>
          </div>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Год с
          </label>
          <Input
            type="number"
            min={1900}
            max={2100}
            placeholder="Например: 2010"
            value={yearFrom}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setYearFrom(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-2">
          <label className="w-1/6 text-sm font-medium text-right">
            Год до
          </label>
          <Input
            type="number"
            min={1900}
            max={2100}
            placeholder="Например: 2020"
            value={yearTo}
            onFocus={(e) => e.target.select()}
            onChange={(e) => setYearTo(e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Бренд</label>
        <Popover open={brandOpen} onOpenChange={setBrandOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={clsx(
                "w-full justify-between",
                touched.brandId && !brandId && "border-red-500"
              )}
            >
              {brandId
                ? brands.find((b) => b.id.toString() === brandId)?.name
                : "Выберите бренд"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[300px] p-0">
            <Command>
              <CommandInput placeholder="Поиск бренда..." />
              <CommandList>
                <CommandEmpty>Бренд не найден</CommandEmpty>
                <CommandGroup>
                  {brands.map((b) => (
                    <CommandItem
                      key={b.id}
                      onSelect={() => {
                        setBrandId(b.id.toString());
                        setTouched((prev) => ({ ...prev, brandId: true }));
                        setBrandOpen(false);
                      }}
                    >
                      {b.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {touched.brandId && !brandId && (
          <p className="text-sm text-red-500">Поле обязательно</p>
        )}
      </div>

      <div className="space-y-1">
        <label className="text-sm font-medium">Категория</label>
        <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className={clsx(
                "w-full justify-between",
                touched.categoryId && !categoryId && "border-red-500"
              )}
            >
              {categoryId
                ? categories.find((c) => c.id.toString() === categoryId)?.name
                : "Выберите категорию"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[300px] p-0">
            <Command>
              <CommandInput placeholder="Поиск категории..." />
              <CommandList>
                <CommandEmpty>Категория не найдена</CommandEmpty>
                <CommandGroup>
                  {categories.map((c) => (
                    <CommandItem
                      key={c.id}
                      onSelect={() => {
                        setCategoryId(c.id.toString());
                        setTouched((prev) => ({ ...prev, categoryId: true }));
                        setCategoryOpen(false);
                      }}
                    >
                      {c.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
        {touched.categoryId && !categoryId && (
          <p className="text-sm text-red-500">Поле обязательно</p>
        )}
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Авто</label>
        {loading ? (
          <Skeleton className="h-9 w-full rounded-md" />
        ) : (
          <>
            <Popover open={autoOpen} onOpenChange={setAutoOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-between font-normal">
                  <span className={selectedAutos.length ? "" : "text-muted-foreground"}>
                    {selectedAutos.length
                      ? `Выбрано: ${selectedAutos.length}`
                      : "Выберите авто"}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command>
                  <CommandInput placeholder="Поиск авто..." />
                  <CommandList>
                    <CommandEmpty>Авто не найдено</CommandEmpty>
                    <CommandGroup>
                      {autos.map((a) => {
                        const isSelected = selectedAutos.some((sa) => sa.id === a.id);
                        return (
                          <CommandItem
                            key={a.id}
                            onSelect={() => {
                              setSelectedAutos((prev) =>
                                isSelected
                                  ? prev.filter((x) => x.id !== a.id)
                                  : [...prev, a]
                              );
                              setTouched((prev) => ({ ...prev, selectedAutos: true }));
                            }}
                          >
                            <Check
                              className={`mr-2 h-4 w-4 ${isSelected ? "opacity-100" : "opacity-0"}`}
                            />
                            {a.name}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {selectedAutos.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedAutos.map((auto) => (
                  <span
                    key={auto.id}
                    className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                    onClick={() =>
                      setSelectedAutos((prev) => prev.filter((a) => a.id !== auto.id))
                    }
                  >
                    {auto.name}
                    <X className="w-3 h-3" />
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Объем двигателя</label>
        {loading ? (
          <Skeleton className="h-9 w-full rounded-md" />
        ) : (
          <>
            <Popover open={engineVolumeOpen} onOpenChange={setEngineVolumeOpen}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-between font-normal">
                  <span className={selectedEngineVolumes.length ? "" : "text-muted-foreground"}>
                    {selectedEngineVolumes.length
                      ? `Выбрано: ${selectedEngineVolumes.length}`
                      : "Выберите объем"}
                  </span>
                  <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
                <Command>
                  <CommandInput placeholder="Поиск объема двигателя..." />
                  <CommandList>
                    <CommandEmpty>Объем двигателя не найден</CommandEmpty>
                    <CommandGroup>
                      {engineVolumes.map((ev) => {
                        const isSelected = selectedEngineVolumes.some((sev) => sev.id === ev.id);
                        return (
                          <CommandItem
                            key={ev.id}
                            onSelect={() => {
                              setSelectedEngineVolumes((prev) =>
                                isSelected
                                  ? prev.filter((x) => x.id !== ev.id)
                                  : [...prev, ev]
                              );
                              setTouched((prev) => ({ ...prev, selectedEngineVolumes: true }));
                            }}
                          >
                            <Check
                              className={`mr-2 h-4 w-4 ${isSelected ? "opacity-100" : "opacity-0"}`}
                            />
                            {ev.name}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
            {selectedEngineVolumes.length > 0 && (
              <div className="flex flex-wrap gap-1 mt-1">
                {selectedEngineVolumes.map((ev) => (
                  <span
                    key={ev.id}
                    className="inline-flex items-center gap-1 bg-primary/10 text-primary text-xs px-2 py-1 rounded-md cursor-pointer hover:bg-primary/20"
                    onClick={() =>
                      setSelectedEngineVolumes((prev) => prev.filter((e) => e.id !== ev.id))
                    }
                  >
                    {ev.name}
                    <X className="w-3 h-3" />
                  </span>
                ))}
              </div>
            )}
          </>
        )}
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Текст для поиска</label>
        <Popover open={textForSearchOpen} onOpenChange={setTextForSearchOpen}>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              className="w-full justify-between min-h-20 whitespace-normal"
            >
              <span className="flex-1 text-left">
                {textForSearchId
                  ? textsForSearch.find((t) => t.id.toString() === textForSearchId)?.text
                  : "Выберите текст"}
              </span>
              {textForSearchId && (
                <span
                  role="button"
                  aria-label="Отцепить текст для поиска"
                  title="Отцепить текст для поиска"
                  className="shrink-0 rounded-sm p-1 hover:bg-muted"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    clearTextForSearch();
                  }}
                >
                  <X className="w-4 h-4" />
                </span>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[400px] max-h-[300px] overflow-auto p-0">
            <Command>
              <CommandInput placeholder="Поиск текста..." />
              <CommandList>
                <CommandEmpty>Ничего не найдено</CommandEmpty>
                <CommandGroup>
                  <CommandItem onSelect={clearTextForSearch}>
                    Не выбрано
                  </CommandItem>
                  {textsForSearch.map((t) => (
                    <CommandItem
                      key={t.id}
                      onSelect={() => {
                        setTextForSearchId(t.id.toString());
                        setTouched((prev) => ({ ...prev, textForSearchId: true }));
                        setTextForSearchOpen(false);
                      }}
                    >
                      {t.text}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      <div className="space-y-1">
        <label className="text-sm font-medium">Вид топлива</label>
        <Popover open={fuelTypeOpen} onOpenChange={setFuelTypeOpen}>
          <PopoverTrigger asChild>
            <Button variant="outline" className="w-full justify-between">
              {fuelTypeId
                ? fuelTypes.find((ft) => ft.id.toString() === fuelTypeId)?.name
                : "Выберите вид топлива"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-[300px] p-0">
            <Command>
              <CommandInput placeholder="Поиск вида топлива..." />
              <CommandList>
                <CommandEmpty>Вид топлива не найден</CommandEmpty>
                <CommandGroup>
                  <CommandItem onSelect={() => { setFuelTypeId(""); setFuelTypeOpen(false); }}>
                    Не выбрано
                  </CommandItem>
                  {fuelTypes.map((ft) => (
                    <CommandItem
                      key={ft.id}
                      onSelect={() => { setFuelTypeId(ft.id.toString()); setFuelTypeOpen(false); }}
                    >
                      {ft.name}
                    </CommandItem>
                  ))}
                </CommandGroup>
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>

      {loading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-full rounded-md" />
          ))}
        </div>
      ) : (
        <div className="grid gap-4 mt-4">
          <h4 className="text-sm font-medium">Наличие на базах</h4>
          {warehouses.map((wh) => (
            <div key={wh.id} className="flex items-center gap-2">
              <label className="w-1/6 text-sm text-right">{wh.name}</label>
              <Input
                type="number"
                min={0}
                value={
                  stockByWarehouse[wh.id] === undefined
                    ? ""
                    : stockByWarehouse[wh.id] === 0
                    ? ""
                    : stockByWarehouse[wh.id]
                }
                onFocus={(e) => e.target.select()}
                onChange={(e) => {
                  const value = e.target.value;
                  setStockByWarehouse((prev) => ({
                    ...prev,
                    [wh.id]: value === "" ? "" : Number(value),
                  }));
                }}
              />
            </div>
          ))}
        </div>
      )}
      <div className="mt-6">
        <h4 className="text-sm font-medium mb-2">Аналоги</h4>

        {loading ? (
          <div className="space-y-2 mb-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-md" />
            ))}
          </div>
        ) : analogues.length > 0 ? (
          <ul className="space-y-1 mb-3">
            {analogues.map((a) => (
              <li
                key={a.id}
                className="flex justify-between items-center border p-2 rounded"
              >
                <span>
                  {a.article} - {a.description}
                </span>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() =>
                    setAnalogues((prev) => prev.filter((p) => p.id !== a.id))
                  }
                >
                  Удалить
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground mb-3">
            Аналогов пока нет
          </p>
        )}

        <Input
          placeholder="Поиск аналога"
          value={analogueSearch}
          onChange={(e) => setAnalogueSearch(e.target.value)}
          onFocus={() => setIsAnalogueDropdownOpen(true)}
          onBlur={() => {
            setTimeout(() => setIsAnalogueDropdownOpen(false), 200);
          }}
        />

        {isAnalogueDropdownOpen && (
          <div className="border rounded mt-2 max-h-40 overflow-auto bg-white shadow">
            {isSearching ? (
              <div className="p-2 text-sm text-muted-foreground">Поиск...</div>
            ) : analogueResults.length > 0 ? (
              analogueResults.map((result) => (
                <div
                  key={result.id}
                  className="p-2 hover:bg-accent cursor-pointer"
                  onMouseDown={() => handleAddAnalogue(result)}
                >
                  {result.article} - {result.description}
                </div>
              ))
            ) : analogueSearch.trim() ? (
              <div className="p-2 text-sm text-muted-foreground">
                Аналоги не найдены
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
});

AutopartModal.displayName = "AutopartModal";
